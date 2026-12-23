import {activeBranches,canMove,placement} from './branchRouting.mjs';
import {staffAuthId} from './scopeGuards.mjs';
import {staffBranches} from './studentConversion.mjs';
import {auditOn} from './auth.mjs';
import {activityActor} from './db.mjs';

export async function markOffice(db,req){
  await db.query('LOCK TABLE branches IN SHARE ROW EXCLUSIVE MODE');
  const branches=await activeBranches(db);
  const id=req.params.id;
  if(!branches.some(b=>b.id===id)) return {status:400,error:'Choose an active branch.'};
  const from=branches.find(b=>b.is_head_office)?.id ?? null;
  await db.query('UPDATE branches SET is_head_office=false WHERE is_head_office');
  await db.query('UPDATE branches SET is_head_office=true WHERE id=$1',[id]);
  await auditOn(db,req,'branch.head_office','branches',id,{from,to:id});
  return {ok:true};
}

export async function routingInfo(db,req){
  const all=await activeBranches(db);
  const office=all.find(b=>b.is_head_office);
  const role=req.user.role;
  const superUser=role==='super_admin';
  const review=superUser || (role==='admin' && office && (req.scope.allBranches || req.scope.branchIds.includes(office.id)));
  const branches=all.filter(b=>superUser || req.scope.allBranches || req.scope.branchIds.includes(b.id)
    || (role==='branch_head' && b.is_head_office));
  if(review && req.query?.summary==="1") return {branches,review:true,records:[]};
  if(!review) return {branches,review:false,records:[]};
  const {rows}=await db.query(`SELECT id,branch_id,created_at, data->>'home_city' home_city,
    coalesce(nullif(trim(concat_ws(' ',data->>'first_name',data->>'last_name')),''),data->>'full_name',data->>'name') name,
    data->>'lead_source' source FROM app_records WHERE table_name='student_leads'
    AND data->>'branch_source'='default' AND data->>'branch_confirmed_at' IS NULL
    AND ($1 OR branch_id=ANY($2::uuid[])) ORDER BY created_at`,[superUser||req.scope.allBranches,req.scope.branchIds]);
  return {branches,review:true,records:rows.map(row=>{
    const match=placement(all,{home_city:row.home_city});
    return {...row,suggested:match.branch_source==='city_match'?branches.find(b=>b.id===match.branch_id)?.name:null};
  })};
}

export async function moveRecord(db,req){
  const {id}=req.params;
  const {role,id:actor}=req.user;
  const keep=req.body.keep===true;
  const reason=keep?'Keep in Head Office':typeof req.body.reason==='string'?req.body.reason.trim():'';
  const denied={status:403,error:'You cannot move this record between these branches.'};
  if(!['super_admin','admin','branch_head'].includes(role)) return denied;
  await db.query("LOCK TABLE branches IN SHARE MODE");
  const branches=await activeBranches(db);
  const target=branches.find(b=>keep?b.is_head_office:b.id===req.body.branchId);
  if(!target) return {status:400,error:'Choose an active branch.'};
  // Use the same lock order as conversion and assignment.
  await db.query("SELECT id FROM student_leads WHERE id::text=$1 FOR UPDATE",[id]);
  const {rows:[row]}=await db.query("SELECT branch_id,data FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE",[id]);
  if(!row) return {status:404,error:'Record not found.'};
  const from=row.branch_id, to=target.id;
  if(!canMove(role,req.scope,from,target)) return denied;
  if(keep && (role==='branch_head'||row.data.branch_source!=='default'||row.data.branch_confirmed_at)) return denied;
  if(!reason || (!keep && from===to)) return {status:400,error:'Choose another branch and provide a reason.'};
  await activityActor(db,req);
  const patch={branch_id:to,branch_source:keep?'default':'staff',branch_confirmed_by:actor,branch_confirmed_at:new Date().toISOString()};
  if(from!==to){
    patch.pending_counselor=null;
    for(const type of ['telecaller','counselor']){
      const key='assigned_'+type;
      const owner=row.data[key+'_id'];
      if(!owner) continue;
      const login=await staffAuthId(db,owner);
      if(!login || !(await staffBranches(db,login)).includes(to)){
        patch[key+'_id']=null;
        patch[key+'_at']=null;
      }
    }
  }
  await db.query("UPDATE app_records SET branch_id=$2,data=data||$3::jsonb,updated_at=now() WHERE table_name='student_leads' AND id=$1",[id,to,JSON.stringify(patch)]);
  await db.query(`UPDATE student_leads SET branch_id=$2,
    assigned_counselor_id=CASE WHEN $3 THEN NULL ELSE assigned_counselor_id END,
    assigned_counselor_at=CASE WHEN $3 THEN NULL ELSE assigned_counselor_at END,
    assigned_telecaller_id=CASE WHEN $4 THEN NULL ELSE assigned_telecaller_id END,
    assigned_telecaller_at=CASE WHEN $4 THEN NULL ELSE assigned_telecaller_at END WHERE id::text=$1`,
    [id,to,patch.assigned_counselor_id===null,patch.assigned_telecaller_id===null]);
  await auditOn(db,req,'lead.branch','student_leads',id,{from,to,reason,wasUnplaced:!from,keep});
  await db.query("UPDATE alert_queue SET read_at=now() WHERE alert_type='routing_overdue' AND entity_id=$1 AND read_at IS NULL",[id]);
  if(from!==to) await db.query(`INSERT INTO alert_queue(user_id,branch_id,alert_type,title,link,entity_type,entity_id)
    SELECT DISTINCT r.user_id,$1::uuid,'branch_received','Record moved to your branch',$2,'student_leads',$3
    FROM user_roles r WHERE role='branch_head' AND is_active AND
    (EXISTS(SELECT FROM user_branches b WHERE b.user_id=r.user_id AND b.branch_id=$1)
     OR (branch_id=$1 AND NOT EXISTS(SELECT FROM user_branches b WHERE b.user_id=r.user_id)))`,
    [to,(row.data.entity_type==='student'?'/students/':'/leads/')+id,id]);
  return {ok:true,from,to};
}
