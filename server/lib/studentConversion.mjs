import { conversionDetails } from "../../src/shared/conversion.mjs";
import { eligiblePreselection } from "./leadOverride.mjs";
import { staffSqlKey } from "./staffSqlKey.mjs";

export async function staffBranches(db, login) {
  const {rows}=await db.query(`SELECT DISTINCT branch_id FROM (
    SELECT branch_id FROM user_branches WHERE user_id=$1
    UNION SELECT branch_id FROM user_roles WHERE user_id=$1 AND is_active AND branch_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM user_branches WHERE user_id=$1)
  ) memberships`,[login]);
  return rows.map(row=>row.branch_id);
}

// Lock the authorized lead again inside the transaction. Recheck both
// ownership and branch before using the latest persisted qualification.
export async function convertOwnedLead(client, snapshot, { directActor = null, targetDegree = "", actorId, mirrorBranch, allowed = () => true } = {}) {
  const id = String(snapshot.id);
  const { rows: [row] } = await client.query(
    "SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE", [id]);
  const lead = row?.data;
  if (!lead || (!directActor && !lead.assigned_telecaller_id) || String(lead.assigned_telecaller_id) !== String(snapshot.assigned_telecaller_id)
      || (row.branch_id ?? null) !== (snapshot.branch_id ?? null)) {
    return { status: 403, error: "The assignment changed. Refresh your leads." };
  }
  const before = { ...lead, id, branch_id: row.branch_id };
  if (lead.entity_type === "student" || lead.lead_status === "converted") return { updated: before, already: true };
  const degree = String(lead.preferences?.target_degree || "").trim();
  const target = ["Bachelors","Masters","Diploma","PhD","Certificate","Other"]
    .find(d=>d.toLowerCase()===degree.toLowerCase()) || targetDegree;
  if (!["Bachelors","Masters","Diploma","PhD","Certificate","Other"].includes(target))
    return {status:400,error:"Next degree is required before conversion."};
  const { phone, missing } = conversionDetails(lead);
  if (missing.length && !directActor) return { status: 400, error: `Capture ${missing.join(", ")} before converting.` };
  let branch=row.branch_id || mirrorBranch || lead.branch_id;
  if (!branch) {
    const branches=await staffBranches(client,actorId || directActor || lead.assigned_telecaller_id);
    if (branches.length===1) branch=branches[0];
  }
  if (!branch) return {status:409,error:"Assign a branch before conversion."};
  if (!allowed(branch) || (mirrorBranch && branch!==mirrorBranch)) return {status:403,error:"Check the lead branch before conversion."};
  before.branch_id=branch;
  const stamp = new Date().toISOString();
  const chosen = await eligiblePreselection(client, before);
  const releaseCaller = Boolean(chosen || directActor);
  const patch = {
    branch_id:branch,
    preferences: {...lead.preferences,target_degree:target,degree_level:target},
    lead_status: "converted", lead_stage: "converted", entity_type: "student",
    conversion_date: stamp, updated_at: stamp,
    last_contact_date: directActor ? lead.last_contact_date || null : stamp,
    phone: directActor ? lead.phone || null : phone,
    assigned_counselor_id: chosen, assigned_counselor_at: chosen ? stamp : null,
    status: chosen ? "assigned" : "unassigned",
    converted_by_telecaller_id: directActor ? null : String(lead.assigned_telecaller_id),
    ...(directActor && { converted_by_super_admin_id: directActor }),
    ...(releaseCaller && { assigned_telecaller_id: null, assigned_telecaller_at: null }),
    ...(lead.pending_counselor && { pending_counselor: null,
      counselor_override: { ...lead.pending_counselor, outcome: chosen ? "activated" : "needs_assignment" } }),
  };
  // JSON-only leads have no relational mirror. Never update multiple leads
  // merely because they share a user ID.
  if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
    const result = await client.query(`
      UPDATE student_leads SET branch_id=$9, lead_status='converted', lead_stage='converted', entity_type='student',
        conversion_date=$2, last_contact_date=$4, phone=$3, assigned_counselor_id=$5,
        assigned_counselor_at=$6, status=$7,
        assigned_telecaller_id=CASE WHEN $8 THEN NULL ELSE assigned_telecaller_id END,
        assigned_telecaller_at=CASE WHEN $8 THEN NULL ELSE assigned_telecaller_at END
      WHERE id=$1 OR (user_id=$1 AND NOT EXISTS (SELECT 1 FROM student_leads WHERE id=$1))`,
      [id, stamp, patch.phone, patch.last_contact_date, staffSqlKey(chosen), patch.assigned_counselor_at, patch.status, releaseCaller,branch]);
    if (result.rowCount > 1) throw new Error("Multiple lead records need review before conversion.");
  }
  await client.query("UPDATE app_records SET branch_id=$3, data=data || $2::jsonb, updated_at=now() WHERE table_name='student_leads' AND id=$1", [id, JSON.stringify(patch),branch]);
  // Close only the old calling tasks, including snoozed ones. Counselor
  // assignment notifications are created after this transaction commits.
  await client.query(`UPDATE alert_queue SET read_at = now()
    WHERE read_at IS NULL AND (
      (entity_type = 'student_leads' AND entity_id = $1
        AND alert_type IN ('lead_assigned', 'lead_transferred', 'hot_lead_update'))
      OR (entity_type='staff_reminder' AND alert_type='call_due' AND starts_with(entity_id,$1||':'))
    )`, [id]);
  await closeLeadNotices(client,id);
  return { before, updated: { ...before, ...patch } };
}

export async function closeLeadNotices(client,id,recipient=null) {
  // Match the exact lead, never the generic /leads link or a student's display name.
  // Close both copies before new counselor assignment notices are written.
  await client.query(`WITH closed AS (
    UPDATE app_records n SET data=n.data || '{"is_read":true}'::jsonb
    WHERE n.table_name='notifications'
      AND (n.data->>'lead_id'=$1 OR n.data->'additional_data'->>'lead_id'=$1 OR split_part(n.data->>'action_url','?',1)
        IN ('/leads/'||$1,'/telecaller/leads/'||$1,'/students/'||$1,'/counselor/students/'||$1))
      AND ($2::text IS NULL OR n.data->>'user_id'=$2)
      AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id=n.data->>'user_id'
        AND r.role IN ('telecaller','counselor'))
    RETURNING n.id,n.data->>'user_id' AS recipient
  ) UPDATE notifications n SET is_read=true FROM closed c
    WHERE n.id::text=c.id AND n.user_id::text=c.recipient AND n.is_read IS DISTINCT FROM true`,[id,recipient]);
}
