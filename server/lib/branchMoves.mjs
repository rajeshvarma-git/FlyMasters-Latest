import {activeBranches,canMove,placement} from './branchRouting.mjs';
import {staffAuthId} from './scopeGuards.mjs';
import {staffBranches} from './studentConversion.mjs';
import {auditOn} from './auth.mjs';
import {activityActor,jsonUpsert} from './db.mjs';
import {randomUUID} from 'node:crypto';
import {linked,recordDecision,notifyMovedStudent,transferNotice,requireTransfer} from './formalTransfer.mjs';
import {switchOn} from './switches.mjs';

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
    data->>'lead_source' source, data->'enquiries' enquiries FROM app_records WHERE table_name='student_leads'
    AND ((data->>'branch_source'='default' AND data->>'branch_confirmed_at' IS NULL)
      OR (data->>'repeat_enquiry_at' IS NOT NULL AND data->>'assigned_counselor_id' IS NULL
        AND data->>'assigned_telecaller_id' IS NULL AND data->>'merged_into' IS NULL))
    AND ($1 OR branch_id=ANY($2::uuid[])) ORDER BY created_at`,[superUser||req.scope.allBranches,req.scope.branchIds]);
  const reviews=await db.query(`SELECT id,created_at,data->>'name' name, 'Website · check possible matches' source,
    data->>'phone' phone,data->>'email' email,true AS review_only,jsonb_build_array(data) enquiries
    FROM app_records WHERE table_name='contact_reviews' AND ($1 OR branch_id=ANY($2::uuid[]))`,
    [superUser||req.scope.allBranches,req.scope.branchIds]);
  return {branches,review:true,records:rows.concat(reviews.rows).map(row=>{
    const match=placement(all,{home_city:row.home_city});
    return {...row,suggested:match.branch_source==='city_match'?branches.find(b=>b.id===match.branch_id)?.name:null};
  })};
}

export async function moveRecord(db,req,approved=null){
  const {id}=req.params;
  const {role,id:actor}=req.user;
  const keep=req.body.keep===true;
  const reason=keep?'Keep in Head Office':typeof req.body.reason==='string'?req.body.reason.trim():'';
  const denied={status:403,error:'You cannot move this record between these branches.'};
  if(!['super_admin','admin','branch_head'].includes(role)) return denied;
  if(!approved) await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",["transfer:"+id]);
  await db.query("LOCK TABLE branches IN SHARE MODE");
  const branches=await activeBranches(db);
  const target=branches.find(b=>keep?b.is_head_office:b.id===req.body.branchId);
  if(!target) return {status:400,error:'Choose an active branch.'};
  // Use the same lock order as conversion and assignment.
  await db.query("SELECT id FROM student_leads WHERE id::text=$1 FOR UPDATE",[id]);
  const {rows:[row]}=await db.query("SELECT branch_id,data FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE",[id]);
  if(!row) return {status:404,error:'Record not found.'};
  const from=row.branch_id, to=target.id;
  if(approved){
    requireTransfer(approved.source===from && approved.destination===to && !row.data.merged_into);
    const {rows:[requester]}=await db.query("SELECT role FROM user_roles WHERE user_id=$1 AND is_active FOR SHARE",[approved.requested_by]);
    requireTransfer(requester?.role===approved.requester_role);
    const branchIds=await staffBranches(db,approved.requested_by);
    requireTransfer(canMove(requester.role,{branchIds,allBranches:approved.globalAdmin},from,target));
  }else if(!canMove(role,req.scope,from,target)) return denied;
  if(keep && (role==='branch_head'||row.data.branch_source!=='default'||row.data.branch_confirmed_at)) return denied;
  if(!reason || (!keep && from===to)) return {status:400,error:'Choose another branch and provide a reason.'};
  const placementOnly=!from || (row.data.branch_source==='default' && !row.data.branch_confirmed_at);
  let immediate=null;
  if(!approved && !placementOnly){
    if(!await switchOn(db,'transfer_needs_approval')) return {status:403,error:'Branch transfers are switched off.'};
    const pending=await db.query("SELECT 1 FROM app_records WHERE table_name='transfer_requests' AND data->>'status'='pending' AND data->'lead_ids' ? $1",[id]);
    if(pending.rowCount) return {status:409,error:'A request is already pending.'};
    const requestId='treq:'+randomUUID();
    const transfer={id:requestId,status:'pending',branch_only:true,source:from,destination:to,
      source_name:branches.find(b=>b.id===from)?.name || 'Unplaced',destination_name:target.name,
      from_name:'Current team',to_name:target.name,kind:row.data.entity_type==='student'?'counseling':'telecalling',
      lead_ids:[id],count:1,reason,requested_by:actor,requester_role:role,requested_by_name:role};
    await jsonUpsert('transfer_requests',transfer,{client:db});
    await auditOn(db,req,'transfer.request','transfer_requests',requestId,transfer);
    if(role!=='super_admin'){
      await transferNotice(db,transfer,'pending');
      return {ok:true,pending:true,requestId};
    }
    immediate=transfer;
  }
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
  const handover=approved || immediate;
  if(handover || from!==to){
    const lead={...row.data,...patch,id};
    const student=lead.entity_type==='student'||lead.lead_status==='converted';
    const owner=(student?lead.assigned_counselor_id:lead.assigned_telecaller_id)||null;
    await linked(db,lead,{...handover,destination:to,to_id:owner},student);
    await db.query("UPDATE case_access SET state=CASE WHEN state='approved' THEN 'revoked' ELSE 'denied' END WHERE lead=$1 AND state IN ('pending','approved')",[id]);
    if(student && handover) await notifyMovedStudent(db,lead,handover);
  }
  if(immediate) await recordDecision(db,req,immediate,true);
  if(placementOnly && !approved){
    const {rows}=await db.query(`SELECT DISTINCT u.user_id FROM user_roles u
      LEFT JOIN user_branches b ON b.user_id=u.user_id
      WHERE u.is_active AND u.role='branch_head' AND coalesce(b.branch_id,u.branch_id)=$1`,[to]);
    for(const {user_id} of rows) await jsonUpsert('notifications',{
      id:randomUUID(),user_id,lead_id:id,title:'Branch placement',message:'A case was routed to '+target.name+'.',
      is_read:false,type:'info',action_url:'/admin'
    },{client:db,branchId:to});
  }
  await auditOn(db,req,'lead.branch','student_leads',id,{from,to,reason,wasUnplaced:!from,keep});
  await db.query("UPDATE alert_queue SET read_at=now() WHERE alert_type='routing_overdue' AND entity_id=$1 AND read_at IS NULL",[id]);
  return {ok:true,from,to,pending:false,...(immediate && {requestId:immediate.id})};
}
