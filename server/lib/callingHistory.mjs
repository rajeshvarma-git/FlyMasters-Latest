import { randomUUID } from "node:crypto";
import { pool, jsonUpsert } from "./db.mjs";

// Capture facts at the time of the work. Never reconstruct authorship from shared notes.
export async function recordCallingEvent(client, lead, login, kind, details = {}) {
  if (!login || !lead.branch_id) return;
  await jsonUpsert("calling_history", {
    id: randomUUID(), login, leadId: lead.id, kind, at: new Date().toISOString(),
    label: lead.first_name || "Lead", ...details,
  }, { client, branchId: lead.branch_id });
}

export function transferCategory(text) {
  const reason = String(text || "").toLowerCase();
  if (/resign|left company/.test(reason)) return "Resignation";
  if (/leave|vacation/.test(reason)) return "Leave";
  if (/absen|unavailable/.test(reason)) return "Absence";
  if (/workload|rebalance|capacity/.test(reason)) return "Workload";
  return "Assignment changed";
}

export async function callingHistory(req) {
  const { rows } = await pool.query(
    `SELECT h.id, h.data FROM app_records h
     JOIN user_roles r ON r.user_id=$1 AND r.is_active AND r.role IN ('telecaller','counselor')
     WHERE h.table_name='calling_history' AND h.data->>'login'=$1
       AND ($2 OR h.branch_id=ANY($3::uuid[]))
     ORDER BY h.created_at DESC, h.id`,
    [req.user.id, Boolean(req.scope?.allBranches), req.scope?.branchIds || []]);
  return rows.map(({ id, data: e }) => ({
    id, label: e.label, at: e.at, kind: e.kind, outcome: e.outcome,
    note: e.note, reason: e.reason, receiver: e.receiver,
  }));
}
