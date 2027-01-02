// A request to move a lead or a student: its steps, who may read what, and who is told.
import { randomUUID } from "node:crypto";
import { jsonUpsert } from "./db.mjs";
import { UserFacingError } from "./UserFacingError.mjs";
import { ASK_REASONS, NO_REASONS, PRIVATE_REASON, YES_REASONS, reasonMissing, reasonText } from "../../src/shared/transferReasons.mjs";

export const fail = (status, message) => { throw Object.assign(new UserFacingError(message), { status }); };

/** The one rule for a reason, for asking and for answering. */
export function readReason(body, list = ASK_REASONS) {
  const code = String(body?.reason_code || ""), note = String(body?.note || "").trim();
  const wrong = reasonMissing(code, note, list);
  if (wrong) fail(400, wrong);
  return { reason_code: code, note, reason: reasonText(code, note) };
}
export const readAnswer = (body, accept) => readReason(body, accept ? YES_REASONS : NO_REASONS);

export const step = (name, req, actor, why = {}) => ({ step: name, by: String(req.user.id), name: actor, role: req.user.role, at: new Date().toISOString(),
  ...(why.reason_code && { reason_code: why.reason_code, note: why.note }) });
export const STEP_WORDS = { asked: "Asked", sent_on: "Sent on", accepted: "Accepted", declined: "Declined", cancelled: "Taken back", reversed: "Undone" };

/** The note of a complaint is for managers only. Everybody else reads "Private reason". */
export function forReader(row, user) {
  const manager = ["super_admin", "branch_head"].includes(user.role);
  const clean = (item) => item?.reason_code === PRIVATE_REASON && !manager ? { ...item, note: "" } : item;
  return { ...clean(row), steps: (row.steps || []).map(clean) };
}

/** The same step in the history of every record it is about. */
export async function historyLine(db, row, req, text) {
  for (const id of row.lead_ids) await db.query("SELECT activity_add($1,$2,'transfer request',$3,$4,clock_timestamp(),$5::jsonb,NULL,false)",
    [id, row.source, String(req.user.id), req.user.role, JSON.stringify({ text })]);
}

/** Branch Head and Admin of these branches. Super Admin reads a daily list and is told at once only when a branch has nobody. */
export async function managersOf(db, branches, roles = ["branch_head", "admin"]) {
  const { rows } = await db.query(`SELECT DISTINCT u.user_id::text AS id, u.role FROM user_roles u LEFT JOIN user_branches b ON b.user_id=u.user_id
    WHERE u.is_active AND u.role=ANY($1) AND coalesce(b.branch_id,u.branch_id)=ANY($2::uuid[])`, [roles, branches.filter(Boolean)]);
  return rows;
}
export async function tell(db, row, ids, { title, message, link }) {
  for (const user_id of new Set(ids.map(String).filter(Boolean))) await jsonUpsert("notifications", { id: randomUUID(), user_id, transfer_id: row.id, is_read: false,
    title, message, type: "info", ...(link && { action_url: link }) }, { client: db, branchId: row.source || row.destination });
}
/** A finished request asks nobody any more. */
export const closeAsks = (db, id) => db.query(`UPDATE app_records SET data=data||'{"is_read":true}'::jsonb WHERE table_name='notifications'
  AND data->>'transfer_id'=$1 AND data->>'asks'='true' AND data->>'is_read'='false'`, [id]);

/** Once a day, after 9 in the morning: what moved yesterday. For Super Admin, as one quiet message. */
export async function dailyTransferList(db, now = new Date()) {
  const india = new Date(now.getTime() + 330 * 60000);
  if (india.getUTCHours() < 9) return 0;
  const today = india.toISOString().slice(0, 10);
  const { rows: [n] } = await db.query(`SELECT count(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date=$1::date-1)::int AS asked,
      count(*) FILTER (WHERE data->>'status'='accepted' AND ((data->>'decided_at')::timestamptz AT TIME ZONE 'Asia/Kolkata')::date=$1::date-1)::int AS accepted,
      count(*) FILTER (WHERE data->>'status'='declined' AND ((data->>'decided_at')::timestamptz AT TIME ZONE 'Asia/Kolkata')::date=$1::date-1)::int AS declined,
      count(*) FILTER (WHERE data->>'status'='pending')::int AS waiting
    FROM app_records WHERE table_name='transfer_requests'`, [today]);
  if (!n.asked && !n.accepted && !n.declined) return 0;
  const { rowCount } = await db.query(`INSERT INTO app_records(id,table_name,data)
    SELECT 'transfers:'||$1||':'||user_id,'notifications',jsonb_build_object('id','transfers:'||$1||':'||user_id,'user_id',user_id::text,'title','Transfers yesterday','message',$2::text,
      'type','info','is_read',false,'action_url','/controls?tab=approvals','created_at',now()) FROM user_roles WHERE role='super_admin' AND is_active ON CONFLICT DO NOTHING`,
    [today, `${n.asked} asked, ${n.accepted} accepted, ${n.declined} declined. ${n.waiting} waiting now.`]);
  return rowCount;
}
export const actorName = async (db, id) => (await db.query("SELECT activity_name($1) AS name", [String(id)])).rows[0]?.name || "A staff member";
export const leadName = (lead) => [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() || lead.name || "No name";
export const isStudent = (lead) => lead.entity_type === "student" || lead.lead_status === "converted";

/** Only one open request for a record at a time. Call it inside the transaction that saves the request. */
export async function lockRecord(db, leadId) {
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["transfer:" + leadId]);
  const open = await db.query("SELECT 1 FROM app_records WHERE table_name='transfer_requests' AND data->>'status'='pending' AND data->'lead_ids' ? $1 LIMIT 1", [String(leadId)]);
  if (open.rowCount) fail(409, "A request for this person is already waiting.");
}
/** The request, locked, as long as it still waits. */
export async function openRequest(db, id) {
  const row = (await db.query("SELECT data FROM app_records WHERE table_name='transfer_requests' AND id=$1 FOR UPDATE", [String(id)])).rows[0]?.data;
  if (!row) fail(404, "This request was not found.");
  if (row.status !== "pending") fail(409, "This request is already answered.");
  return row;
}
export async function finish(db, row, status, line, extra = {}) {
  const next = { ...row, ...extra, status, decided_by: line.by, decided_at: line.at, decision_note: line.note || "", steps: [...(row.steps || []), line] };
  await jsonUpsert("transfer_requests", next, { client: db });
  await closeAsks(db, row.id);
  return next;
}
/** The approver of a move between branches: the receiving Branch Head. Without one, Super Admin. */
export async function askApproval(db, row) {
  const heads = (await managersOf(db, [row.destination], ["branch_head"])).map((person) => person.id).filter((id) => id !== String(row.requested_by));
  const ids = heads.length ? heads : (await db.query("SELECT user_id::text AS id FROM user_roles WHERE role='super_admin' AND is_active")).rows.map((person) => person.id);
  const what = `${row.lead_name || `${row.count} ${row.kind === "counseling" ? "student(s)" : "lead(s)"}`}: ${row.source_name} to ${row.destination_name}. ${row.reason}`;
  for (const user_id of ids) await jsonUpsert("notifications", { id: randomUUID(), user_id, transfer_id: row.id, asks: true, is_read: false, title: "Transfer needs your approval",
    message: what, type: "info", action_url: heads.length ? "/#approvals" : "/controls?tab=approvals" }, { client: db, branchId: row.destination });
  const others = (await managersOf(db, [row.source, row.destination])).map((person) => person.id).filter((id) => !ids.includes(id) && id !== String(row.requested_by));
  await tell(db, row, others, { title: "Transfer asked", message: what, link: "/#approvals" });
}
/** Everybody who was part of it, and the managers of both branches. */
export async function tellResult(db, row, title, message) {
  const managers = (await managersOf(db, [row.source, row.destination])).map((person) => person.id);
  await tell(db, row, managers, { title, message, link: "/#approvals" });
  await tell(db, row, [row.requested_by, row.from_id, row.to_id].filter((id) => id && !managers.includes(String(id))), { title, message });
}
