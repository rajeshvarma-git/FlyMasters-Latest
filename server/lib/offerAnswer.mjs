import { UserFacingError } from "./UserFacingError.mjs";
import { jsonUpsert, withTransaction } from "./db.mjs";
import { buildApplicationEvent } from "./applicationWorkflow.mjs";

const refuse = (status, message) => { throw Object.assign(new UserFacingError(message), { httpStatus: status }); };

/**
 * The student's own answer to an offer: "accept", "decline", or null to take it back.
 * It never moves the application. The counselor replies to the university and then records the outcome.
 */
export function answerOffer({ userId, id, answer }) {
  if (!["accept", "decline", null].includes(answer)) refuse(400, "Choose accept or decline.");
  return withTransaction(async client => {
    const { rows: [row] } = await client.query(
      "SELECT id,data,branch_id FROM app_records WHERE table_name='applications' AND id=$1 AND data->>'user_id'=$2 FOR UPDATE", [String(id), String(userId)]);
    if (!row) refuse(404, "Application not found.");
    const before = { ...row.data, id: row.id };
    if (before.status !== "offer_received") refuse(409, "This offer is no longer waiting for your answer. Refresh the page.");
    if ((before.student_offer_answer ?? null) === answer) return { application: before, already: true };
    const now = new Date().toISOString();
    const application = { ...before, student_offer_answer: answer, student_offer_answered_at: answer ? now : null, updated_at: now };
    const event = buildApplicationEvent({ application, fromStatus: before.status, status: before.status, type: "offer_answer", at: now,
      actor: { id: userId, role: "student" }, note: answer || "undo" });
    await jsonUpsert("applications", application, { client, preserveBranch: true });
    await jsonUpsert("application_status_updates", event, { client, branchId: row.branch_id });
    return { application, already: false };
  });
}
