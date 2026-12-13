import { conversionDetails } from "../../src/shared/conversion.mjs";

// Lock the authorized lead again inside the transaction. Recheck both
// ownership and branch before using the latest persisted qualification.
export async function convertOwnedLead(client, snapshot) {
  const id = String(snapshot.id);
  const { rows: [row] } = await client.query(
    "SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE", [id]);
  const lead = row?.data;
  if (!lead?.assigned_telecaller_id || String(lead.assigned_telecaller_id) !== String(snapshot.assigned_telecaller_id)
      || (row.branch_id ?? null) !== (snapshot.branch_id ?? null)) {
    return { status: 403, error: "The assignment changed. Refresh your leads." };
  }
  const before = { ...lead, id, branch_id: row.branch_id };
  if (lead.entity_type === "student" || lead.lead_status === "converted") return { updated: before, already: true };
  const { phone, missing } = conversionDetails(lead);
  if (missing.length) return { status: 400, error: `Capture ${missing.join(", ")} before converting.` };
  const stamp = new Date().toISOString();
  const patch = {
    lead_status: "converted", lead_stage: "converted", entity_type: "student",
    conversion_date: stamp, last_contact_date: stamp, updated_at: stamp, phone,
    assigned_counselor_id: null, assigned_counselor_at: null, status: "unassigned",
    converted_by_telecaller_id: String(lead.assigned_telecaller_id),
  };
  // JSON-only leads have no relational mirror. Never update multiple leads
  // merely because they share a user ID.
  if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
    const result = await client.query(`
      UPDATE student_leads SET lead_status='converted', lead_stage='converted', entity_type='student',
        conversion_date=$2, last_contact_date=$2, phone=$3, assigned_counselor_id=NULL,
        assigned_counselor_at=NULL, status='unassigned'
      WHERE id=$1 OR (user_id=$1 AND NOT EXISTS (SELECT 1 FROM student_leads WHERE id=$1))`,
      [id, stamp, phone]);
    if (result.rowCount > 1) throw new Error("Multiple lead records need review before conversion.");
  }
  await client.query("UPDATE app_records SET data=data || $2::jsonb, updated_at=now() WHERE table_name='student_leads' AND id=$1", [id, JSON.stringify(patch)]);
  // Close only the old calling tasks, including snoozed ones. Counselor
  // assignment notifications are created after this transaction commits.
  await client.query(`UPDATE alert_queue SET read_at = now()
    WHERE entity_type = 'student_leads' AND entity_id = $1 AND read_at IS NULL
      AND alert_type IN ('lead_assigned', 'lead_transferred', 'hot_lead_update')`, [id]);
  return { before, updated: { ...before, ...patch } };
}
