// BUG-57: a student says yes or no to an offer. It is saved with the application, the counselor is told,
// and the application itself moves only when the counselor records the outcome.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { buildTimeline, offerAnswerText } from "../src/shared/applicationJourney.ts";
import { applyApplicationStatus } from "../server/lib/applicationWorkflow.mjs";

const url = process.env.TEST_DATABASE_URL;

test("an answer belongs to one offer", () => {
  const app = { status: "offer_received", submitted_at: "2026-12-01", student_offer_answer: "accept", student_offer_answered_at: "2026-12-02" };
  assert.equal(offerAnswerText(app), "Student says yes");
  assert.equal(offerAnswerText({ status: "offer_received" }), "Student has not answered");
  assert.equal(offerAnswerText({ ...app, status: "offer_accepted" }), "");
  const at = "2026-12-03T00:00:00Z";
  assert.equal(applyApplicationStatus(app, "offer_accepted", { at }).next.student_offer_answer, "accept");
  const waiting = { ...app, status: "waitlisted" };
  assert.equal(applyApplicationStatus(waiting, "offer_received", { at }).next.student_offer_answer, null);
});

test("students of two branches answer their own offer only", { skip: !url }, async () => {
  const schema = "offer_answer_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { createAccount } = await import("../server/lib/accountWrites.mjs");
    const { hashPassword } = await import("../server/lib/password.mjs");
    const router = (await import("../server/routes/cases.mjs")).default;
    const handler = router.stack.find(l => l.route?.path === "/api/case/me/applications/:id/answer").route.stack.at(-1).handle;
    const call = async (userId, id, answer) => {
      const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
      await handler({ user: { id: userId, role: "student" }, params: { id }, body: { answer }, headers: {} }, res);
      return res;
    };
    const hash = hashPassword(randomUUID());
    const add = (table, id, data, branch) => pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,$2,$3,$4)", [id, table, { id, ...data }, branch]);
    const read = async id => (await pool.query("SELECT data,branch_id FROM app_records WHERE id=$1", [id])).rows[0];
    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VZG') RETURNING id")).rows;
    const teams = [];
    for (const { id: branch } of branches) {
      const counselor = randomUUID(), student = randomUUID(), lead = randomUUID(), app = "app-" + randomUUID();
      await createAccount(pool, { id: counselor, email: counselor + "@example.test", passwordHash: hash, role: "counselor", branchIds: [branch] });
      await createAccount(pool, { id: student, email: student + "@example.test", passwordHash: hash, role: "student" });
      await add("student_leads", lead, { first_name: "QA", last_name: "Offer", user_id: student, entity_type: "student", assigned_counselor_id: counselor }, branch);
      await add("applications", app, { user_id: student, university_name: "QA College", course_name: "MSc", status: "offer_received", notes: "staff only", counselor_comments: "staff only" }, branch);
      teams.push({ branch, counselor, student, app });
    }
    for (const [i, t] of teams.entries()) {
      const other = teams[1 - i];
      assert.equal((await call(other.student, t.app, "accept")).code, 404, "another student's offer");
      assert.equal((await call(t.student, t.app, "maybe")).code, 400);
      const yes = await call(t.student, t.app, "accept");
      assert.equal(yes.code, 200, JSON.stringify(yes.body));
      assert.equal(yes.body.application.student_offer_answer, "accept");
      assert.equal("notes" in yes.body.application || "counselor_comments" in yes.body.application, false);
      assert.equal((await call(t.student, t.app, "accept")).code, 200, "a second tap changes nothing");
      const row = await read(t.app);
      assert.equal(row.data.status, "offer_received", "only the counselor moves the application");
      assert.equal(row.branch_id, t.branch);
      const events = async () => (await pool.query("SELECT data,branch_id FROM app_records WHERE table_name='application_status_updates' AND data->>'application_id'=$1 ORDER BY created_at", [t.app])).rows;
      assert.deepEqual((await events()).map(e => [e.data.event_type, e.data.notes, e.branch_id]), [["offer_answer", "accept", t.branch]]);
      const told = (await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1", [t.counselor])).rows;
      assert.deepEqual(told.map(n => n.data.title), ["Student wants to accept an offer"]);
      assert.equal((await call(t.student, t.app, null)).body.application.student_offer_answer, null);
      assert.equal((await call(t.student, t.app, "decline")).body.application.student_offer_answer, "decline");
      const all = (await events()).map(e => e.data);
      assert.deepEqual(buildTimeline(row.data, all, { forStudent: true }).filter(x => !x.derived).map(x => x.title), ["You said yes to the offer", "You took back your answer", "You said no to the offer"]);
      assert.deepEqual(buildTimeline(row.data, all).filter(x => !x.derived).map(x => [x.title, x.detail])[0], ["Student said yes to the offer", ""]);
      await pool.query("UPDATE app_records SET data=data||'{\"status\":\"offer_accepted\"}' WHERE id=$1", [t.app]);
      assert.equal((await call(t.student, t.app, "accept")).code, 409, "the counselor has already recorded it");
    }
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
