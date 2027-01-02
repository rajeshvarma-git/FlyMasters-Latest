import { randomUUID } from "node:crypto";
import { ASK_REASONS, reasonLabel } from "../../src/shared/transferReasons.mjs";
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
  // The reason that was picked. Its note stays in the request.
  const picked = ASK_REASONS.map((row) => reasonLabel(row.key)).find((label) => String(text || "").startsWith(label));
  if (picked) return picked;
  const reason = String(text || "").toLowerCase();
  if (/resign|left company/.test(reason)) return "Resignation";
  if (/leave|vacation/.test(reason)) return "Leave";
  if (/absen|unavailable/.test(reason)) return "Absence";
  if (/workload|rebalance|capacity/.test(reason)) return "Workload";
  return "Assignment changed";
}

export async function callingHistory(req) {
  const { rows } = await pool.query(
    `WITH mine AS (
       SELECT h.id,h.data,h.created_at FROM app_records h
       WHERE h.table_name='calling_history' AND h.data->>'login'=$1 AND ($2 OR h.branch_id=ANY($3::uuid[]))
     ), worked AS (
       SELECT l.id,l.data,max(a.occurred_at) at_time
       FROM lead_activity a JOIN app_records l ON l.table_name='student_leads' AND l.id=a.lead_id
       WHERE a.actor_id=$1 AND a.calling AND ($2 OR l.branch_id=ANY($3::uuid[]))
        AND (l.data->>'entity_type'='student' OR l.data->>'lead_status'='converted')
        AND NOT EXISTS(SELECT 1 FROM mine WHERE mine.data->>'leadId'=l.id)
       GROUP BY l.id,l.data
     )
     SELECT h.id,h.data FROM (
       SELECT * FROM mine UNION ALL
       SELECT 'activity-'||id,jsonb_build_object('leadId',id,'label',data->>'first_name','kind','Student history','at',at_time),at_time FROM worked
     ) h JOIN user_roles r ON r.user_id=$1 AND r.is_active AND r.role IN ('telecaller','counselor')
     ORDER BY h.created_at DESC,h.id`,
    [req.user.id, Boolean(req.scope?.allBranches), req.scope?.branchIds || []]);
  return rows.map(({ id, data: e }) => ({
    id, leadId:e.leadId, label: e.label, at: e.at, kind: e.kind, outcome: e.outcome,
    note: e.note, reason: e.reason, receiver: e.receiver,
  }));
}

// A conversion receipt grants no writable student record. Apply the same current
// branch and merge restrictions as the read-only timeline.
export async function convertedByMe(req) {
  const { rows } = await pool.query(`
    SELECT DISTINCT ON (a.lead_id) a.lead_id AS id, a.occurred_at AS at,
      coalesce(nullif(trim(concat_ws(' ',l.data->>'first_name',l.data->>'last_name')),''),'Student') AS name
    FROM lead_activity a JOIN app_records l ON l.table_name='student_leads' AND l.id=a.lead_id
    WHERE a.actor_id=$1 AND a.kind='conversion' AND a.calling
      AND ($2 OR l.branch_id=ANY($3::uuid[])) AND l.data->>'merged_into' IS NULL
      AND (l.data->>'entity_type'='student' OR l.data->>'lead_status'='converted')
    ORDER BY a.lead_id,a.occurred_at DESC`,
    [req.user.id, Boolean(req.scope?.allBranches), req.scope?.branchIds || []]);
  return rows.sort((a,b) => b.at - a.at);
}
