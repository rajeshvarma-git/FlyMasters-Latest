import {environment} from './opsSafety.mjs';
import {readFileSync} from "node:fs";
import {randomUUID,randomInt,createHash} from "node:crypto";
import {studentCaseEvents} from "./stateCache.mjs";
const policy=JSON.parse(readFileSync(new URL("../retention.json",import.meta.url),"utf8"));
export function publicPolicy(){
  const {contact,notice,receipt}=policy;
  return {contact:process.env.PRIVACY_CONTACT||contact,notice,receipt};
}
async function transaction(db,work) {
  const c=await db.connect();
  try {
    await c.query("BEGIN");
    const result=await work(c);
    await c.query("COMMIT");
    return result;
  }catch(e){await c.query("ROLLBACK");throw e;}
  finally{c.release();}
}

// Match only one independently verified WhatsApp profile. Never use a lead's raw phone.
async function owner(db,phone){
  const {rows}=await db.query(`SELECT DISTINCT u.id FROM auth_users u
    JOIN user_roles r ON r.user_id=u.id AND r.role='student' AND r.is_active
    JOIN app_records p ON p.table_name='profiles' AND p.data->>'user_id'=u.id
    WHERE p.data->>'whatsapp_verified'='true' AND coalesce(p.data->>'whatsapp_check_skipped','')<>'true' AND fm_mobile(p.data->>'whatsapp_number')=fm_mobile($1)
    AND (u.normalized_phone IS NULL OR u.normalized_phone=fm_mobile($1))`,[phone]);
  return rows.length===1?rows[0].id:null;
}
const digest=(id,code)=>createHash("sha256").update("delete:"+id+":"+code).digest("hex");
export async function sendDeletionCode(db,phone,send){
  const id=randomUUID(), uid=await owner(db,phone);
  if(!uid) return id;
  const code=String(randomInt(100000,1000000));
  await db.query("DELETE FROM erasure_codes WHERE issued_at<now()-interval '5 minutes'");
  const result=await db.query(`INSERT INTO erasure_codes(id,user_id,phone,digest) VALUES($1,$2,$3,$4)
    ON CONFLICT(user_id) DO UPDATE SET id=excluded.id,phone=excluded.phone,digest=excluded.digest,tries=0,issued_at=now()
    WHERE erasure_codes.issued_at<now()-interval '30 seconds'`,[id,uid,phone,digest(id,code)]);
  if(result.rowCount) {
    try {await send(phone,code);}
    catch {await db.query("DELETE FROM erasure_codes WHERE id=$1",[id]);}
  }
  return id;
}
async function enqueue(c,uid){
  const {rows}=await c.query("SELECT role FROM user_roles WHERE user_id=$1 FOR UPDATE",[uid]);
  if(rows[0]?.role!=="student") return false;
  await c.query("INSERT INTO student_erasure(user_id) VALUES ($1) ON CONFLICT(user_id) DO NOTHING",[uid]);
  await c.query("UPDATE user_roles SET is_active=false WHERE user_id=$1",[uid]);
  await c.query(`UPDATE communication_log SET status='skipped',skip_reason='pending_deletion'
    WHERE status='queued' AND (recipient_id=$1 OR student_id=$1 OR recipient_id IN
      (SELECT id FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1)
      OR student_id IN (SELECT id FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1))`,[uid]);
  for(const table of ["auth_sessions","auth_refresh_tokens","erasure_codes"])
    await c.query("DELETE FROM "+table+" WHERE user_id=$1",[uid]);
  await c.query("DELETE FROM app_records WHERE table_name='login_challenges' AND data->>'user_id'=$1",[uid]);
  return true;
}
export const requestErasure=(db,uid)=>transaction(db,c=>enqueue(c,uid));
export async function confirmDeletion(db,id,code,phone){
  if(!/^[0-9a-f-]{36}$/.test(id)||!/^\d{6}$/.test(code)) return false;
  return transaction(db,async c=>{
    const {rows}=await c.query(`UPDATE erasure_codes SET tries=tries+1
      WHERE id::text=$1 AND tries<5 AND issued_at>now()-interval '5 minutes' RETURNING *`,[id]);
    const challenge=rows[0];
    if(!challenge || challenge.phone!==phone || challenge.digest!==digest(id,code) || await owner(c,challenge.phone)!==challenge.user_id) return false;
    return enqueue(c,challenge.user_id);
  });
}
export async function checkDelivery(to,db){
  if (environment(process.env) === "staging") {
    const allowed = process.env.STAGING_WHATSAPP_TEST_NUMBER;
    if (!allowed || !/^\+?\d{8,15}$/.test(allowed) || String(to).replace(/^\+/,"") !== allowed.replace(/^\+/,""))
      throw new Error("Staging delivery restricted to the test recipient");
  }
  if(!to) return;
  // The demo never writes to anybody, and made-up contacts are never written to.
  const {inDemo,isDemoContact}=await import("./demoAccess.mjs");
  if(inDemo() || isDemoContact(to)) throw Error("Demo contact. Delivery suppressed.");
  if(!db) db=(await import("./db.mjs")).pool;
  const result=await db.query(`SELECT 1 FROM student_erasure e JOIN auth_users u ON e.user_id=u.id
    LEFT JOIN app_records p ON p.table_name IN ('profiles','student_leads') AND p.data->>'user_id'=u.id
    WHERE lower(u.email)=lower($1) OR fm_mobile($1) IN
      (u.normalized_phone,fm_mobile(p.data->>'whatsapp_number'),fm_mobile(p.data->>'phone')) LIMIT 1`,[String(to)]);
  if(result.rowCount) throw Error("Account pending deletion. Delivery suppressed.");
}

export async function pendingRequests(db){
  return (await db.query(`SELECT e.id,e.requested_at,e.due_at,e.due_at<now() overdue,u.email,
      coalesce(nullif(trim(p.data->>'full_name'),''),nullif(trim(concat_ws(' ',p.data->>'first_name',p.data->>'last_name')),''),
        nullif(trim(concat_ws(' ',u.user_metadata->>'first_name',u.user_metadata->>'last_name')),'')) AS name
    FROM student_erasure e LEFT JOIN auth_users u ON u.id=e.user_id
    LEFT JOIN LATERAL (SELECT data FROM app_records WHERE table_name='profiles'
      AND data->>'user_id'=e.user_id ORDER BY updated_at DESC,id LIMIT 1) p ON true
    WHERE e.user_id IS NOT NULL ORDER BY e.due_at`)).rows;
}

// Explicit ownership edges only. Never follow a university, counselor or shared catalogue ID.
async function erase(c,id,actor){
  const {rows:[target]}=await c.query(`SELECT e.user_id,u.email,r.role,r.is_active
    FROM student_erasure e JOIN auth_users u ON u.id=e.user_id JOIN user_roles r ON r.user_id=e.user_id
    WHERE e.id::text=$1 FOR UPDATE OF e,u,r`,[id]);
  if(!target || target.role!=="student" || target.is_active) return null;
  const {user_id:uid,email}=target;
  // The student's own verified WhatsApp number, read before the profile is removed. Held in memory only.
  const phone=(await c.query(`SELECT trim(data->>'whatsapp_number') AS phone FROM app_records
    WHERE table_name='profiles' AND data->>'user_id'=$1 AND data->>'whatsapp_verified'='true'
      AND coalesce(trim(data->>'whatsapp_number'),'')<>'' ORDER BY updated_at DESC,id LIMIT 1`,[uid])).rows[0]?.phone||null;
  const leadIds=(await c.query(`SELECT id FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1
    UNION SELECT id::text FROM student_leads WHERE user_id::text=$1`,[uid])).rows.map(r=>r.id);
  // Resolve all contact keys before the account, lead and profile are removed.
  await c.query(`WITH contacts AS (
    SELECT email,normalized_phone AS phone FROM auth_users WHERE id=$1
    UNION ALL SELECT data->>'email',number FROM app_records
      CROSS JOIN LATERAL unnest(ARRAY[data->>'phone',data->>'whatsapp_number']) number
      WHERE table_name IN ('profiles','student_leads') AND data->>'user_id'=$1
  ) DELETE FROM app_records r WHERE r.table_name='contact_reviews' AND EXISTS (
    SELECT 1 FROM contacts WHERE nullif(lower(trim(email)),'')=lower(trim(r.data->>'email'))
      OR fm_mobile(phone)=fm_mobile(r.data->>'phone'))`,[uid]);
  const keys=[uid,...leadIds];
  // A draft merged during OTP verification no longer has a user_id.
  const drafts=await c.query(`SELECT id FROM app_records WHERE table_name='student_leads'
    AND data->>'merged_into'=ANY($1::text[]) AND coalesce(data->>'user_id','')='' FOR UPDATE`,[leadIds]);
  keys.push(...drafts.rows.map(row=>row.id));
  // Retire an emptied named audience. An empty list must never broaden access.
  await c.query(`UPDATE app_records SET data=jsonb_set(data,'{student_ids}',(data->'student_ids')-$1::text[])
    || CASE WHEN jsonb_array_length((data->'student_ids')-$1::text[])=0 THEN '{"is_active":false}'::jsonb ELSE '{}'::jsonb END
    WHERE table_name='document_checklists' AND jsonb_typeof(data->'student_ids')='array'
    AND (data->'student_ids') ?| $1::text[]`,[keys]);
  const label="Deleted student #"+id;
  const owned=(await c.query(`SELECT id,table_name,data FROM app_records
    WHERE table_name NOT IN ('universities','university_programs','system_settings','knowledge_articles','document_checklists','user_roles','status_vocabulary')
    AND (id=ANY($1) OR data->>'user_id'=$2 OR data->>'student_user_id'=$2 OR data->>'student_id'=ANY($1)
      OR data->>'lead_id'=ANY($1) OR data->>'leadId'=ANY($1) OR data->>'studentId'=ANY($1)
      OR data->>'receiver_id'=$2 OR data->>'sender_id'=$2 OR data->>'recipient_id'=$2
      OR data->'additional_data'->>'student_id'=ANY($1) OR data->'additional_data'->>'lead_id'=ANY($1))
    FOR UPDATE`,[keys,uid])).rows;
  const refs=owned.filter(r=>["case_conversations","private_conversations","whatsapp_conversations","conversations","applications","documents","university_shortlists"].includes(r.table_name)).flatMap(r=>[r.id,r.data.id]).filter(Boolean);
  const linked=(await c.query(`SELECT id,table_name,data FROM app_records WHERE
    data->>'conversation_id'=ANY($1::text[]) OR data->>'application_id'=ANY($1)
    OR data->>'document_id'=ANY($1) OR data->>'shortlist_id'=ANY($1) FOR UPDATE`,[refs])).rows;
  const records=[...new Map([...owned,...linked].map(r=>[r.id,r])).values()];
  const remove=[], files=[];
  for(const {id:key,table_name:table,data:d} of records){
    if(table==="applications" && policy.keepSubmittedApplications &&
      (d.submitted_at || ["submitted_to_university","offer_received","offer_accepted"].includes(d.status))){
      const date=String(d.submitted_at||d.status_changed_at||d.created_at||"").slice(0,10);
      await c.query("INSERT INTO retained_applications VALUES ($1,$2,$3,$4)",
        [d.university_name||null,d.intake_term||null,d.status||"submitted_to_university",/^\d{4}-\d\d-\d\d$/.test(date)?date:null]);
    }
    if(policy.keepFinancialRecords && ["student_payments","invoices","payments"].includes(table)){
      const minimal=Object.fromEntries(["amount","currency","status","receipt_ref","paid_at","invoice_number","due_date","created_at","payment_type"].map(k=>[k,d[k]]));
      await c.query("UPDATE app_records SET data=$2 WHERE id=$1",[key,{...minimal,student_name:label}]);
      continue;
    }
    if(["documents","document_versions","profiles"].includes(table)) files.push(d.file_path,d.storage_path,d.avatar_path);
    remove.push(key);
  }
  await c.query("DELETE FROM app_records WHERE id=ANY($1::text[])",[remove]);
  await c.query(`DELETE FROM app_storage s WHERE (split_part(path,'/',1)=ANY($1::text[]) OR path=ANY($2::text[]))
    AND NOT EXISTS (SELECT 1 FROM app_records WHERE table_name IN ('documents','document_versions','profiles')
      AND s.path IN (data->>'file_path',data->>'storage_path',data->>'avatar_path'))`,[keys,files.filter(Boolean)]);
  const related=[...new Set([...keys,...refs,...remove])];
  for(const [table,where] of [
    ["case_access","lead=ANY($1)"],["config_change_log","entity_id=ANY($1)"],
    ["private_messages","sender_id::text=ANY($1) OR receiver_id::text=ANY($1) OR conversation_id IN (SELECT id FROM private_conversations WHERE student_id::text=ANY($1))"],
    ["private_conversations","student_id::text=ANY($1)"],["university_shortlists","student_id::text=ANY($1)"],
    ["student_checklists","student_id=ANY($1)"],["lead_activity","lead_id=ANY($1) OR actor_id=ANY($1)"],
    ["chat_supervision_events","conversation_id=ANY($1)"],["chat_escalations","student_id=ANY($1) OR conversation_id=ANY($1)"],
    ["communication_log","student_id=ANY($1) OR recipient_id=ANY($1)"],["communication_consent","subject_id=ANY($1)"],
    ["alert_queue","user_id=ANY($1) OR entity_id=ANY($1)"],["referral_events","lead_id::text=ANY($1)"],
    ["audit_log","actor_id=ANY($1) OR entity_id=ANY($1) OR detail->>'lead_id'=ANY($1) OR detail->>'user_id'=ANY($1)"],
  ]) await c.query("DELETE FROM "+table+" WHERE "+where,[related]);
  await c.query("DELETE FROM communication_log WHERE lower(recipient_addr)=lower($1)",[email]);
  await c.query("DELETE FROM audit_log WHERE lower(detail->>'email')=lower($1)",[email]);
  await c.query("UPDATE partner_commissions SET lead_id=NULL,notes=NULL WHERE lead_id::text=ANY($1)",[leadIds]);
  if(policy.keepFinancialRecords)
    await c.query("UPDATE student_payments SET student_id=NULL,lead_id=NULL,notes=$2 WHERE student_id=ANY($1) OR lead_id=ANY($1)",[keys,label]);
  else await c.query("DELETE FROM student_payments WHERE student_id=ANY($1) OR lead_id=ANY($1)",[keys]);
  await c.query("DELETE FROM student_leads WHERE user_id::text=$1 OR (user_id IS NULL AND id::text=ANY($2::text[]))",[uid,keys]);
  for(const table of ["auth_sessions","auth_refresh_tokens","user_branches","notifications","documents","erasure_codes","account_identity_conflicts","user_roles"])
    await c.query("DELETE FROM "+table+" WHERE user_id::text=$1",[uid]);
  if((await c.query("SELECT to_regclass('auth_password_resets') AS t")).rows[0].t)
    await c.query("DELETE FROM auth_password_resets WHERE user_id::text=$1",[uid]);
  for(const table of ["email_verifications","auth_signup_verifications"])
    await c.query("DELETE FROM "+table+" WHERE lower(email)=lower($1)",[email]);
  await c.query("DELETE FROM auth_users WHERE id=$1",[uid]);
  if(policy.keepDeletionAudit)
    await c.query("UPDATE student_erasure SET user_id=NULL,approved_at=now(),approved_by=$2 WHERE id=$1",[id,actor]);
  else await c.query("DELETE FROM student_erasure WHERE id=$1",[id]);
  return {email,phone};
}

/** What the running server can send with: whether email is set up, and the existing WhatsApp text sender. */
async function liveChannels(){
  const [{isEmailConfigured},{isWhatsAppConfigured,sendWhatsAppText}]=await Promise.all([
    import("../student/emailVerification.ts"),import("./whatsappUtil.mjs")]);
  return {emailOn:isEmailConfigured(),whatsapp:isWhatsAppConfigured()?(phone,text)=>sendWhatsAppText(phone,text):null};
}

/**
 * Deletes the account, then sends the student one confirmation: by email when email is on, otherwise by
 * WhatsApp to their verified number. `options.whatsapp(phone,text)` is the caller's existing WhatsApp sender.
 */
export async function approveErasure(db,id,actor,send,options){
  const contact=await transaction(db,c=>erase(c,id,actor));
  if(!contact) return null;
  options??=await liveChannels();
  studentCaseEvents.emit("changed");
  // No external send before commit. One attempt on one channel. Never retain contact details for a retry.
  if(options.emailOn!==false){
    try {
      await send({to:contact.email,subject:"Fly Masters account deletion",text:policy.confirmation,html:"<p>"+policy.confirmation+"</p>"});
      return {deleted:true,confirmed:true,channel:"email"};
    }catch{return {deleted:true,confirmed:false,channel:"email"};}
  }
  if(!contact.phone || typeof options.whatsapp!=="function") return {deleted:true,confirmed:false,channel:null};
  try {
    const sent=await options.whatsapp(contact.phone,policy.confirmation);
    // A test-mode send reaches nobody, so it does not count as a confirmation.
    return {deleted:true,confirmed:Boolean(sent?.ok)&&!sent.dev,channel:"whatsapp"};
  }catch{return {deleted:true,confirmed:false,channel:"whatsapp"};}
}
