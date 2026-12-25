import crypto from 'node:crypto';
import {auditOn} from './auth.mjs';
import {jsonUpsert} from './db.mjs';
import {staffAuthId} from './scopeGuards.mjs';
import {activeBranches} from './branchRouting.mjs';

export function canReview(req,office){
  return req.user.role==='super_admin' || (req.user.role==='admin' && !!office &&
    (req.scope.allBranches || req.scope.branchIds.includes(office.id)));
}

export async function appendEnquiry(client,record,enquiry){
  const {country,level,message,created_at:now}=enquiry;
  const {data}=record;
  const history=data.enquiries || [];
  if(!enquiry.review_id && history.some(e=>e.message===message && e.country===country && e.level===level &&
      Date.now()-Date.parse(e.created_at)<60000)) return null;
  const note=[now,"Website enquiry",country,level,message].filter(Boolean).join(" · ");
  await client.query(`UPDATE app_records SET data=data||$2::jsonb,updated_at=now()
    WHERE table_name='student_leads' AND id=$1`,[record.id,{
      repeat_enquiry_at:now,enquiries:[...history,enquiry],notes:[data.notes,note].filter(Boolean).join("\n")
    }]);
  const owner=data.assigned_counselor_id || data.assigned_telecaller_id;
  if(owner){
    const login=await staffAuthId(client,owner) || owner;
    await jsonUpsert("notifications",{id:crypto.randomUUID(),user_id:login,lead_id:record.id,
      title:"New website enquiry",message:note,is_read:false,created_at:now},{client,branchId:record.branch_id});
  }
}

// Use the same predicates for display and for the locked decision.
const visible = `r.table_name='contact_reviews' AND ($1 OR r.branch_id=ANY($2::uuid[]))`;
const matches = `l.table_name='student_leads' AND coalesce(l.data->>'merged_into','')=''
  AND ($1 OR l.branch_id=ANY($2::uuid[]))
  AND (lower(trim(l.data->>'email'))=nullif(lower(trim(r.data->>'email')),'')
    OR fm_mobile(r.data->>'phone') IN (fm_mobile(l.data->>'phone'),fm_mobile(l.data->>'whatsapp_number')))`;
const scope=req=>[req.user.role==='super_admin'||req.scope.allBranches,req.scope.branchIds];

export async function openReviews(db,req){
  const result=await db.query(`SELECT r.id,r.created_at,r.data->>'name' name,'Website · check possible matches' source,
    r.data->>'phone' phone,r.data->>'email' email,true review_only,jsonb_build_array(r.data) enquiries,
    ARRAY(SELECT jsonb_build_object('id',l.id,'name',coalesce(nullif(trim(concat_ws(' ',l.data->>'first_name',
      l.data->>'last_name')),''),l.data->>'full_name',l.data->>'name'),'email',l.data->>'email','phone',l.data->>'phone')
      FROM app_records l WHERE ${matches} ORDER BY l.id) matches
    FROM app_records r WHERE ${visible} AND r.data->>'closed_at' IS NULL ORDER BY r.created_at`,scope(req));
  return result.rows;
}

export async function closeReview(db,req){
  const denied={status:403,error:"This enquiry or match is unavailable."};
  if(!canReview(req,(await activeBranches(db)).find(b=>b.is_head_office))) return denied;
  const args=[...scope(req),req.params.id];
  const {rows:[review]}=await db.query(`SELECT r.data,r.created_at FROM app_records r
    WHERE ${visible} AND r.id=$3 FOR UPDATE`,args);
  if(!review)return denied;
  if(review.data.closed_at)return {status:409,error:"This enquiry has already been closed."};
  const {action,leadId,reason}=req.body||{};
  const decision={action,closed_by:req.user.id,closed_at:new Date().toISOString()};
  if(action==='dismiss'){
    if(typeof reason!=='string'||!reason.trim()||reason.length>500)
      return {status:400,error:"Enter a reason (up to 500 characters)."};
    decision.reason=reason.trim();
  }else if(action==='link' && typeof leadId==='string'){
    const {rows:[target]}=await db.query(`SELECT l.id,l.data,l.branch_id FROM app_records r JOIN app_records l
      ON ${matches} WHERE ${visible} AND r.id=$3 AND l.id=$4 FOR UPDATE OF l`,[...args,leadId]);
    if(!target)return denied;
    const {country,level,message}=review.data;
    await appendEnquiry(db,target,{country,level,message,created_at:review.created_at.toISOString(),review_id:req.params.id});
    decision.linked_id=target.id;
  }else return {status:400,error:"Choose a match or dismiss with a reason."};
  await db.query("UPDATE app_records SET data=data||$2::jsonb,updated_at=now() WHERE table_name='contact_reviews' AND id=$1",[req.params.id,decision]);
  await auditOn(db,req,'contact_review.'+action,'contact_reviews',req.params.id,{linked_id:decision.linked_id});
  return {ok:true};
}
