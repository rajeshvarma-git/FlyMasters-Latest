// Reports from students: who may read one, and who is told.
// The rule that matters most: the person a report is about never sees it, and is never told.
import { UserFacingError } from "./UserFacingError.mjs";
import { pool } from "./db.mjs";
import { raiseAlert } from "./alerts.mjs";
import { scopeFor } from "./accessScope.mjs";
import { reportReason, REPORT_ABOUT } from "../../src/shared/reportReasons.mjs";
import { reasonProblem } from "../../src/shared/reasonRule.mjs";

const fail = (status, message) => { throw Object.assign(new UserFacingError(message), { status }); };
const MANAGERS = ["admin", "branch_head", "super_admin"];
export const REPORTS_A_DAY = 5;

/** SQL for the reports this person may read. `params` is added to. */
export function readableReports(user, scope, params) {
  if (user.role === "super_admin") return "true";
  params.push(String(user.id));
  const where = [`NOT restricted`, `about_user_id IS DISTINCT FROM $${params.length}`, `counselor_id IS DISTINCT FROM $${params.length}`];
  if (!scope?.allBranches) {
    params.push(scope?.branchIds || []);
    where.push(`branch_id = ANY($${params.length}::uuid[])`);
  }
  return where.join(" AND ");
}

export async function createStudentReport(user, body, db = pool) {
  const reason = reportReason(body?.category);
  const about = REPORT_ABOUT.find((a) => a.code === body?.about);
  if (!reason) fail(400, "Choose what the problem is.");
  if (!about) fail(400, "Choose who it is about.");
  const text = String(body?.reason || "").trim().slice(0, 1000);
  // A picked reason already says enough for most. "Something else" says nothing by itself.
  if (reason.code === "other" || text) {
    const problem = reasonProblem(text, "note");
    if (problem) fail(400, problem);
  }
  const today = await db.query("SELECT count(*)::int AS n FROM chat_escalations WHERE student_id=$1 AND created_at>now()-interval '1 day'", [String(user.id)]);
  if (today.rows[0].n >= REPORTS_A_DAY) fail(429, "You sent several reports today. We are reading them. You can also call us.");

  const lead = (await db.query(`SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND (data->>'user_id'=$1 OR id=$1)
    ORDER BY (data->>'user_id'=$1) DESC, created_at DESC LIMIT 1`, [String(user.id)])).rows[0];
  const data = lead?.data || {};
  const person = about.code === "counselor" ? data.assigned_counselor_id : about.code === "telecaller" ? data.assigned_telecaller_id : null;
  const role = person ? (await db.query("SELECT role FROM user_roles WHERE user_id::text=$1 AND is_active LIMIT 1", [String(person)])).rows[0]?.role : null;
  // About the office means about its manager, so the manager must not be the one who reads it.
  const restricted = Boolean(reason.private) || about.code === "branch" || MANAGERS.includes(role);
  const row = (await db.query(`INSERT INTO chat_escalations
      (conversation_type, student_id, counselor_id, branch_id, reason, category, about, about_user_id, restricted)
    VALUES ('student',$1,$2,$3::uuid,$4,$5,$6,$7,$8) RETURNING *`,
  [String(user.id), about.code === "counselor" && person ? String(person) : null, lead?.branch_id || null,
    text || reason.label, reason.code, about.code, person ? String(person) : null, restricted])).rows[0];
  return { row, level: reason.level, label: reason.label };
}

/** Everyone who may read this report gets an alert. The text never says who it is about. */
export async function announceReport({ row, level, label }, db = pool) {
  const { rows } = await db.query(`SELECT r.user_id::text AS id, r.role, r.branch_id::text AS branch_id,
      ARRAY(SELECT b.branch_id::text FROM user_branches b WHERE b.user_id::text=r.user_id::text) AS branch_ids
    FROM user_roles r WHERE r.is_active AND r.role=ANY($1)`, [MANAGERS]);
  for (const person of rows) {
    if (person.id === row.about_user_id || (row.restricted && person.role !== "super_admin")) continue;
    if (person.role !== "super_admin") {
      const scope = scopeFor(person);
      if (!scope.allBranches && !scope.branchIds.map(String).includes(String(row.branch_id))) continue;
    }
    await raiseAlert({
      userId: person.id, role: person.role, branchId: row.branch_id, alertType: "escalation_raised",
      title: level === "now" ? "A student needs help now" : "A student sent a report",
      body: label, link: "/escalations", entityType: "chat_escalation", entityId: row.id,
    }).catch(() => undefined);
  }
}

/** What the student sees. The internal note and the name of the reader stay inside. */
export const studentView = (r) => ({ id: r.id, category: r.category, about: r.about, reason: r.reason, status: r.status, reply: r.student_reply, created_at: r.created_at });
