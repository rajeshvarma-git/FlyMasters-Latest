import {fail} from "./operations.mjs";
import {pool} from "./db.mjs";
import {staffAuthId} from "./scopeGuards.mjs";

// Join through the case's lead ID. Fall back to a unique linked login only on older threads.
const threadRows = ` FROM app_records l JOIN app_records c ON c.table_name='case_conversations' AND c.data->>'merged_into' IS NULL
  AND (c.data->>'lead_id'=l.id OR (nullif(c.data->>'lead_id','') IS NULL
   AND c.data->>'student_user_id'=l.data->>'user_id' AND NOT EXISTS(
     SELECT 1 FROM app_records other WHERE other.table_name='student_leads' AND other.id<>l.id
     AND other.data->>'user_id'=l.data->>'user_id' AND other.data->>'merged_into' IS NULL)))
 JOIN app_records m ON m.table_name='case_messages' AND m.data->>'conversation_id'=c.id
 WHERE l.table_name='student_leads' AND l.id=ANY($1::text[])
 AND m.data->>'sender_role' IN ('student','counselor','telecaller','admin','super_admin','ai','system')
 AND m.data->>'callback_status' IS DISTINCT FROM 'merged'
 AND coalesce(m.data->>'kind','text') NOT IN ('otp','internal','staff_note')
`;
const threads = `SELECT l.id lead_id,m.id,m.data->>'sender_id' sender_id,
  m.data->>'sender_role' sender_role,m.data->>'body' message,
  activity_time(m.data->>'sent_at',m.created_at) created_at,m.data->>'source_id' source_id
 ${threadRows}
 ORDER BY created_at,m.id`;

// Aggregate within the same scoped case set as the timeline. Never send message bodies with the tile.
export async function caseCounts(ids) {
  if (!ids.length) return new Map();
  const {rows} = await pool.query(`SELECT l.id, count(*)::int AS total,
    array_agg(m.data->>'source_id') FILTER (WHERE m.data->>'source_id' LIKE 'private_messages:%') AS imports
    ${threadRows} GROUP BY l.id`, [ids]);
  return new Map(rows.map(row => [row.id, {total:row.total, imports:new Set(row.imports || [])}]));
}

export async function enrichAdminActivity(state){
  // Never mutate the shared state cache used by other roles.
  const ids=state.leads.map(l=>String(l.id));
  const [events,messages]=await Promise.all([
    pool.query(`SELECT lead_id,actor_id,actor_name,occurred_at,kind,detail,calling
      FROM lead_activity WHERE lead_id=ANY($1::text[]) AND
        (kind IN ('call','conversion') OR (calling AND kind NOT IN ('outcome','note') )
         OR (calling AND kind='note' AND source_key IS NULL)) ORDER BY occurred_at DESC,id DESC`,[ids]),
    pool.query(threads,[ids])
  ]);
  const leads=new Map(state.leads.map(l=>[String(l.id),{...l,activity:[],caseMessages:[]}]));
  for(const row of events.rows){
    const lead=leads.get(row.lead_id);
    lead.activity.push(row);
    if(row.kind==="conversion")lead.convertedByName=row.actor_name;
  }
  for(const row of messages.rows)leads.get(row.lead_id).caseMessages.push(row);
  state.leads=[...leads.values()];
}

/** Branch moves are stored by id. Show people the branch names. */
async function nameBranches(events){
  const moves=events.filter(e=>e.detail?.field==="branch");
  if(!moves.length)return;
  const names=new Map((await pool.query("SELECT id::text,name FROM branches")).rows.map(b=>[b.id,b.name]));
  for(const e of moves)e.detail={...e.detail,
    fromName:e.detail.from?names.get(e.detail.from)||"Former branch":"No branch",
    toName:e.detail.to?names.get(e.detail.to)||"Former branch":"No branch"};
}

export async function timeline(req,res){
  try{
    const {id,role}=req.user;
    const manager=["admin","super_admin","branch_head"].includes(role);
    if(!manager&&!["counselor","telecaller"].includes(role))return res.status(403).json({error:"Staff only."});
    const {rows}=await pool.query(`SELECT id,data,branch_id FROM app_records
      WHERE table_name='student_leads' AND id=$1 AND data->>'merged_into' IS NULL
      AND ($2 OR branch_id=ANY($3::uuid[]))
      UNION ALL SELECT s.id::text,to_jsonb(s),s.branch_id FROM student_leads s
      WHERE s.id::text=$1 AND ($2 OR s.branch_id=ANY($3::uuid[]))
      AND NOT EXISTS(SELECT 1 FROM app_records a WHERE a.id=$1 AND a.table_name='student_leads')`,[req.params.id,role==="super_admin"||Boolean(req.scope?.allBranches),req.scope?.branchIds||[]]);
    const row=rows[0],deny=()=>res.status(404).json({error:"Timeline unavailable."});
    if(!row)return deny();
    const lead=row.data;
    const student=lead.entity_type==="student"||lead.lead_status==="converted";
    const owner=role==="counselor"&&student?lead.assigned_counselor_id:!student?lead.assigned_telecaller_id:null;
    const live=manager||Boolean(owner&&(owner===id||await staffAuthId(pool,owner)===id));
    if(!live&&!student)return deny();
    const events=(await pool.query(`SELECT id,kind,actor_id,actor_name,actor_role,occurred_at,detail,calling,
      CASE WHEN source_key LIKE ANY(ARRAY['call:%','call-note:%','outcome:%']) THEN source_key END AS source_key
      FROM lead_activity WHERE lead_id=$1 AND ($2 OR (actor_id=$3 AND calling))
      ORDER BY occurred_at DESC,id DESC`,[row.id,live,id])).rows;
    await nameBranches(events);
    if(!live&&!events.length)return deny();
    // After handover the student belongs to the counselor. A former owner keeps only their own activity.
    const chat=!live?[]:(await pool.query(threads,[[row.id]])).rows.map(({id,sender_role,message,created_at})=>({id,sender_role,message,created_at}));
    res.set?.("Cache-Control","private, no-store");
    return res.json({events,chat,former:!live,profile:{
      name:[lead.first_name,lead.last_name].filter(Boolean).join(" ")||"Student",
      stage:lead.lead_status,...(live&&{degree:lead.preferences?.target_degree,field:lead.field_of_interest,
      countries:Array.isArray(lead.preferred_countries)?lead.preferred_countries:[]})
    }});
  }catch(error){return fail(res,500,"load",error);}
}
