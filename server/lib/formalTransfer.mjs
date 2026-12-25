import {UserFacingError} from "./UserFacingError.mjs";
import { closeLeadNotices } from "./studentConversion.mjs";
import {activityActor} from "./db.mjs";
import { randomUUID } from "node:crypto";
import { jsonUpsert } from "./db.mjs";
import { auditOn } from "./auth.mjs";
import { recordCallingEvent } from "./callingHistory.mjs";
import { staffSqlKey } from "./staffSqlKey.mjs";

export function requireTransfer(condition, message="The case changed. Review the request again.") {
  if (!condition) throw Object.assign(new UserFacingError(message),{status:409});
}

export async function checkedStaff(db,id,roles,branch) {
  const {rows:[r]} = await db.query(`SELECT role FROM user_roles u WHERE user_id=$1 AND is_active
    AND role=ANY($2) AND (EXISTS(SELECT 1 FROM user_branches WHERE user_id=$1 AND branch_id=$3)
    OR (branch_id=$3 AND NOT EXISTS(SELECT 1 FROM user_branches WHERE user_id=$1)))
    AND NOT EXISTS(SELECT 1 FROM app_records WHERE table_name='profiles' AND data->>'user_id'=$1 AND data->>'is_active'='false')
    FOR SHARE`,[id,roles,branch]);
  requireTransfer(r,"A participant no longer has the required branch or role.");
  return r.role;
}

export async function recordDecision(db,req,row,accept,note="") {
  const status=accept?"accepted":"declined";
  const outcome={status,decided_by:req.user.id,decided_at:new Date().toISOString(),decision_note:note,moved:accept?row.count:0};
  await jsonUpsert("transfer_requests",{id:row.id,...outcome},{client:db});
  await auditOn(db,req,"transfer.decision","transfer_requests",row.id,{...outcome,decision:status,from:row.from_id,to:row.to_id,source:row.source,destination:row.destination});
  await transferNotice(db,row,status);
  return outcome.moved;
}

export async function transferNotice(db,row,status) {
  const pending=status==="pending", approved=status==="accepted" || status==="reversed";
  if (!pending) await db.query(`UPDATE app_records SET data=data || '{"is_read":true}'::jsonb
    WHERE table_name='notifications' AND data->>'transfer_id'=$1 AND data->>'title'='Transfer needs your approval' AND data->>'is_read'='false'`,[row.id]);
  const {rows}=await db.query(`SELECT DISTINCT u.user_id,u.role FROM user_roles u
    LEFT JOIN user_branches b ON b.user_id=u.user_id WHERE u.is_active AND
    (u.role='super_admin' OR (u.role='branch_head' AND coalesce(b.branch_id,u.branch_id)=$4)
    OR u.user_id=ANY($1) OR ($2 AND u.role IN ('admin','branch_head')
    AND (b.branch_id=ANY($3::uuid[]) OR u.branch_id=ANY($3::uuid[]))))`,
    [pending?[]:approved?[row.requested_by,row.from_id,row.to_id]:[row.requested_by],approved,[row.source,row.destination],row.destination]);
  for (const {user_id,role} of rows) {
    await jsonUpsert("notifications",{id:randomUUID(),user_id,transfer_id:row.id,is_read:false,
      title:pending?"Transfer needs your approval":"Transfer "+status,
      message:row.source_name+" → "+row.destination_name+" · "+row.count+(row.kind==="counseling"?" student(s)":" lead(s)")+" · "+row.from_name+" → "+row.to_name,
      ...(pending && {action_url:role==="branch_head"?"/admin":"/controls?tab=approvals"})},{client:db,branchId:user_id===row.to_id || role==="branch_head"?row.destination:row.source});
  }
}

export async function notifyMovedStudent(db,lead,row) {
  if(!lead.user_id) return;
  await jsonUpsert("notifications",{
    id:"handover:"+row.id+":"+lead.id,user_id:lead.user_id,lead_id:lead.id,transfer_id:row.id,
    title:"Your branch has changed",message:"Your case is now with "+row.destination_name+".",
    type:"info",action_url:"/student/profile",is_read:false
  },{client:db,branchId:row.destination});
}

export async function linked(db,lead,row,student) {
  const keys=[lead.id,lead.user_id].filter(Boolean);
  const dest=row.destination, owner=row.to_id, sqlOwner=staffSqlKey(owner);
  // User-keyed threads and documents cannot be safely split across sibling cases.
  if (lead.user_id) {
    const sibling=await db.query(`SELECT 1 FROM student_leads WHERE user_id::text=$1 AND id::text<>$2
      UNION ALL SELECT 1 FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1 AND id<>$2 LIMIT 1`,[lead.user_id,lead.id]);
    requireTransfer(!sibling.rowCount,"Multiple cases share this student. Resolve them before moving work.");
  }
  const {rows}=await db.query(`UPDATE app_records SET branch_id=$2,updated_at=now(),
    data=(data-'branch_id') || CASE
      WHEN table_name='whatsapp_conversations' THEN $3::jsonb
      WHEN table_name='telecaller_conversations' THEN jsonb_build_object('telecaller_id',CASE WHEN $4 THEN NULL ELSE $5::text END)
      WHEN table_name IN ('private_conversations','applications','university_shortlists') AND $4
        THEN jsonb_build_object('counselor_id',$5::text)
      ELSE '{}'::jsonb END
    WHERE table_name IN ('profiles','applications','documents','university_shortlists','private_conversations',
      'telecaller_conversations','whatsapp_conversations') AND
      (data->>'lead_id'=$6 OR data->>'student_id'=ANY($1::text[]) OR data->>'user_id'=ANY($1::text[]))
    RETURNING id,table_name`,[keys,dest,{assigned_staff_id:owner,assigned_counselor_id:student?owner:null,
      assigned_telecaller_id:student?null:owner,active_handler_role:student?"counselor":"telecaller"},student,owner,lead.id]);
  const threads=rows.filter(r=>r.table_name.endsWith("_conversations")).map(r=>r.id);
  await db.query(`UPDATE app_records SET branch_id=$2,data=data-'branch_id',updated_at=now()
    WHERE table_name IN ('private_messages','telecaller_messages','whatsapp_messages')
    AND data->>'conversation_id'=ANY($1)`,[threads,dest]);
  await db.query("UPDATE documents SET branch_id=$2 WHERE user_id::text=ANY($1)",[keys,dest]);
  await db.query("UPDATE university_shortlists SET branch_id=$2,counselor_id=$3 WHERE student_id::text=ANY($1)",[keys,dest,student?sqlOwner:null]);
  if(student) await db.query("UPDATE private_conversations SET counselor_id=$2 WHERE student_id::text=ANY($1)",[keys,sqlOwner]);
  await db.query("UPDATE student_payments SET branch_id=$2 WHERE student_id=ANY($1) OR lead_id=$3",[keys,dest,lead.id]);
  await db.query("UPDATE student_checklists SET branch_id=$2 WHERE student_id=ANY($1) AND is_active",[keys,dest]);
  if(lead.user_id) {
    const account=await db.query("UPDATE user_roles SET branch_id=$2 WHERE user_id=$1 AND role='student'",[lead.user_id,dest]);
    if(account.rowCount) {
      await db.query("DELETE FROM user_branches WHERE user_id=$1",[lead.user_id]);
      await db.query("INSERT INTO user_branches(user_id,branch_id) VALUES($1,$2)",[lead.user_id,dest]);
    }
  }
}

export async function moveFormal(db,req,row,from) {
  const student=row.kind==="counseling";
  const field=student?"assigned_counselor_id":"assigned_telecaller_id";
  const branches=await db.query("SELECT id FROM branches WHERE is_active AND id=ANY($1) FOR SHARE",[[row.source,row.destination]]);
  requireTransfer(branches.rowCount===2,"Review the source and destination branches.");
  await checkedStaff(db,row.to_id,student?["counselor"]:["telecaller","counselor"],row.destination);
  const batch=randomUUID();
  for (const id of [...row.lead_ids].sort()) {
    const {rows:[sql]}=await db.query("SELECT * FROM student_leads WHERE id::text=$1 FOR UPDATE",[id]);
    const {rows:[json]}=await db.query("SELECT * FROM app_records WHERE id=$1 FOR UPDATE",[id]);
    requireTransfer((sql || json) && (!json || json.table_name==="student_leads"));
    const lead={...sql,...json?.data,id,branch_id:json?json.branch_id:sql.branch_id};
    requireTransfer((!row.reverse || lead.last_branch_transfer===row.id) && lead.branch_id===row.source && (!sql || sql.branch_id===row.source) && !lead.pending_counselor
      && !lead.merged_into && student===(lead.entity_type==="student" || lead.lead_status==="converted")
      && (from.id===lead[field] || from.keys.includes(lead[field])) && (!sql?.user_id || sql.user_id===lead.user_id));
    const now=new Date().toISOString();
    const patch={branch_confirmed_by:req.user.id,branch_confirmed_at:now,last_branch_transfer:row.reverse?null:row.id,assigned_counselor_id:student?row.to_id:null,assigned_telecaller_id:student?null:row.to_id,
      assigned_counselor_at:student?now:null,assigned_telecaller_at:student?null:now,status:"assigned",updated_at:now};
    if(sql) await db.query(`UPDATE student_leads SET branch_id=$2,assigned_counselor_id=$3,assigned_telecaller_id=$4,
      assigned_counselor_at=$5,assigned_telecaller_at=$6,status='assigned' WHERE id=$1`,
      [id,row.destination,staffSqlKey(patch.assigned_counselor_id),staffSqlKey(patch.assigned_telecaller_id),patch.assigned_counselor_at,patch.assigned_telecaller_at]);
    await activityActor(db,req);
    await jsonUpsert("student_leads",{...lead,...patch},{client:db,branchId:row.destination});
    if(sql?.referred_by_partner_id) await db.query("UPDATE app_records SET referred_by_partner_id=COALESCE(referred_by_partner_id,$2) WHERE id=$1",[id,sql.referred_by_partner_id]);
    await linked(db,lead,row,student);
    if(student) await notifyMovedStudent(db,lead,row);
    if(!student) await recordCallingEvent(db,lead,row.from_id,"Transferred",{reason:"Branch transfer",receiver:row.to_name});
    await closeLeadNotices(db,id,row.from_id);
    await db.query("UPDATE alert_queue SET read_at=now() WHERE entity_type='student_leads' AND entity_id=$1 AND read_at IS NULL AND user_id=$2",[id,row.from_id]);
    const closed=await db.query(`UPDATE case_access SET state=CASE WHEN state='approved' THEN 'revoked' ELSE 'denied' END
      WHERE lead=$1 AND state IN ('approved','pending') RETURNING id,state`,[id]);
    for(const grant of closed.rows) await auditOn(db,req,"case."+grant.state,"case_access",grant.id,{transfer:row.id});
    await auditOn(db,req,"lead.transfer","student_leads",id,{kind:row.kind,from:row.from_id,to:row.to_id,
      branchId:row.source,movedToBranchId:row.destination,reason:row.reason,request:row.id,batch,field,prev:row.from_id,now:row.to_id});
  }
  await auditOn(db,req,"staff.transfer_work","auth_users",row.from_id,{batch,request:row.id,moved:row.count,
    from:row.from_id,to:row.to_id,reason:row.reason+" (approved by the owner)",...(!row.reverse && {undo:{kind:"batch",batch,formal:row.id}})});
}
