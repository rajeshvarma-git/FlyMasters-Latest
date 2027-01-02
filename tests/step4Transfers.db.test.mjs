import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "../scripts/k6/fixture.mjs";
import { reasonMissing, reasonText, reasonsFor } from "../src/shared/transferReasons.mjs";

const ask = { reason_code: "language", note: "QA speaks Telugu much better than me" };
const yes = { accept: true, reason_code: "have_time", note: "QA I will call this person today" };
const no = { accept: false, reason_code: "no_time", note: "QA my list is full until next week" };

test("a reason is picked and explained, and a complaint stays private", () => {
  assert.equal(reasonMissing("", "x".repeat(30)), "Choose a reason.");
  assert.match(reasonMissing("language", "short"), /20 letters/);
  assert.match(reasonMissing("language", "x                          y"), /20 letters/, "spaces do not count");
  assert.equal(reasonMissing("language", ask.note), "");
  assert.equal(reasonText("complaint", "He shouted at the student"), "Private reason");
  assert.equal(reasonsFor("telecalling").some((row) => ["knows_better", "left_company", "lives_near"].includes(row.key)), false);
});

test("step 4: transfers on the real routes", () => fixture(async ({ teams, call, pool }) => {
  const [team, other] = teams;
  const { createAccount } = await import("../server/lib/accountWrites.mjs");
  const { signUser } = await import("../server/lib/auth.mjs");
  const hire = async (role, branch, first) => {
    const id = randomUUID(), email = `${id}@example.test`;
    await createAccount(pool, { id, email, passwordHash: "x", role, branchIds: [branch], metadata: { first_name: first, last_name: "QA" } });
    return { id, token: signUser({ id, email, role, branch_id: branch }, { expiresIn: "30m" }) };
  };
  const ravi = await hire("telecaller", team.branch, "Ravi"), meena = await hire("counselor", team.branch, "Meena"), far = await hire("telecaller", other.branch, "Far");
  const send = async (token, path, body) => { const r = await call(token, path, body === undefined ? "GET" : "POST", body); return { status: r.status, ...JSON.parse(r.text || "{}") }; };
  const as = (role, t = team) => t.tokens[role];
  const lead = async (id) => (await pool.query("SELECT data, branch_id FROM app_records WHERE id=$1", [id])).rows[0];
  const make = async (data = {}) => { const id = randomUUID(); await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'student_leads',$2,$3)",
    [id, { id, first_name: "QA", last_name: id.slice(0, 4), entity_type: "lead", lead_status: "warm", assigned_telecaller_id: team.telecaller, ...data }, team.branch]); return id; };
  const told = async (request, title) => (await pool.query("SELECT DISTINCT data->>'user_id' AS id FROM app_records WHERE table_name='notifications' AND data->>'transfer_id'=$1 AND data->>'title' LIKE $2", [request, title])).rows.map((row) => row.id).sort();

  // Telecaller to telecaller.
  const id = await make();
  const people = await send(as("telecaller"), `/api/transfers/people?lead=${id}`);
  assert.deepEqual(people.people.map((row) => row.name), ["Ravi QA"], "same role, same branch, not me");
  assert.equal((await send(as("telecaller"), "/api/transfers", { leadId: id, toId: ravi.id })).status, 400, "no reason, no next step");
  assert.equal((await send(as("telecaller"), "/api/transfers", { leadId: id, toId: ravi.id, ...ask, note: "please" })).status, 400);
  assert.equal((await send(as("telecaller"), "/api/transfers", { leadId: id, toId: far.id, ...ask })).status, 400, "another branch is not for them");
  assert.equal((await send(ravi.token, "/api/transfers", { leadId: id, toId: team.telecaller, ...ask })).status, 403, "only the owner asks");
  assert.equal((await send(as("admin"), "/api/transfers", { leadId: id, toId: ravi.id, ...ask })).status, 403);
  const asked = await send(as("telecaller"), "/api/transfers", { leadId: id, toId: ravi.id, ...ask });
  assert.equal(asked.status, 200);
  const rid = asked.request.id;
  assert.equal((await send(as("telecaller"), "/api/transfers", { leadId: id, toId: ravi.id, ...ask })).status, 409, "one open request at a time");
  assert.equal((await lead(id)).data.assigned_telecaller_id, team.telecaller, "nothing moves before the answer");
  assert.deepEqual(await told(rid, "%asks you to take%"), [ravi.id]);
  assert.deepEqual(await told(rid, "Transfer asked"), [team.admin, team.branch_head].sort(), "managers of this branch at once, not Super Admin");
  assert.equal((await send(ravi.token, "/api/transfers")).waiting.length, 1);
  assert.equal((await send(as("telecaller"), "/api/transfers")).asked.length, 1);
  for (const token of [as("telecaller"), as("branch_head"), as("admin"), far.token]) assert.equal((await send(token, `/api/transfers/${rid}/answer`, yes)).status, 403);
  assert.equal((await send(as("branch_head"), `/api/super/transfer-requests/${encodeURIComponent(rid)}/decide`, yes)).status, 403, "the colleague answers, not the manager");
  assert.equal((await send(ravi.token, `/api/transfers/${rid}/answer`, { accept: true })).status, 400, "a yes needs a reason too");
  const both = await Promise.all([1, 2].map(() => send(ravi.token, `/api/transfers/${rid}/answer`, yes)));
  assert.deepEqual(both.map((row) => row.status).sort(), [200, 409], "two taps move it once");
  assert.equal((await lead(id)).data.assigned_telecaller_id, ravi.id);
  const line = await send(ravi.token, `/api/transfers/record/${id}`);
  assert.deepEqual(line.items[0].steps.map((row) => [row.step, row.name]), [["asked", line.items[0].from_name], ["accepted", "Ravi QA"]]);
  assert.ok(line.items[0].steps.every((row) => row.at && row.note));
  assert.equal((await send(as("telecaller"), `/api/transfers/record/${id}`)).status, 403, "not theirs any more");
  const history = (await pool.query("SELECT detail->>'text' AS text FROM lead_activity WHERE lead_id=$1 AND kind='transfer request' ORDER BY id", [id])).rows.map((row) => row.text);
  assert.match(history[0], /Asked Ravi QA to take over\. Language: QA speaks/);
  assert.match(history[1], /Took over from/);

  // No, take back, and a complaint.
  const second = await make();
  const refused = (await send(as("telecaller"), "/api/transfers", { leadId: second, toId: ravi.id, reason_code: "complaint", note: "QA secret words about a colleague" })).request.id;
  const seen = (await send(ravi.token, "/api/transfers")).waiting[0];
  assert.deepEqual([seen.note, seen.reason, seen.steps[0].note], ["", "Private reason", ""]);
  const boss = (await send(as("branch_head"), "/api/super/transfer-requests")).items.find((row) => row.id === refused);
  assert.match(boss.note, /secret words/);
  assert.equal((await send(as("admin"), "/api/super/transfer-requests")).items.find((row) => row.id === refused).note, "");
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='notifications' AND data::text LIKE '%secret words%' UNION ALL SELECT 1 FROM lead_activity WHERE detail::text LIKE '%secret words%'")).rowCount, 0, "never in an alert or a history");
  assert.equal((await send(ravi.token, `/api/transfers/${refused}/answer`, no)).status, 200);
  assert.equal((await lead(second)).data.assigned_telecaller_id, team.telecaller);
  const third = (await send(as("telecaller"), "/api/transfers", { leadId: second, toId: ravi.id, ...ask })).request.id;
  assert.equal((await send(ravi.token, `/api/transfers/${third}/cancel`, {})).status, 403);
  assert.equal((await send(as("telecaller"), `/api/transfers/${third}/cancel`, {})).status, 200);
  assert.equal((await send(ravi.token, `/api/transfers/${third}/answer`, yes)).status, 409);

  // The record moved in another way before the answer.
  const fourth = (await send(as("telecaller"), "/api/transfers", { leadId: second, toId: ravi.id, ...ask })).request.id;
  await pool.query("UPDATE app_records SET data=data||'{\"assigned_telecaller_id\":null}' WHERE id=$1", [second]);
  assert.equal((await send(ravi.token, `/api/transfers/${fourth}/answer`, yes)).status, 409);
  assert.equal((await send(ravi.token, "/api/transfers")).waiting.length, 0);

  // Counselor to counselor.
  const student = team.studentLead;
  assert.deepEqual((await send(as("counselor"), `/api/transfers/people?lead=${student}`)).people.map((row) => row.name), ["Meena QA"]);
  const study = (await send(as("counselor"), "/api/transfers", { leadId: student, toId: meena.id, reason_code: "knows_better", note: "QA she knows Germany very well" })).request.id;
  assert.equal((await send(meena.token, `/api/transfers/${study}/answer`, yes)).status, 200);
  assert.equal((await lead(student)).data.assigned_counselor_id, meena.id);

  // The student asks for another branch.
  const choice = await send(as("student"), "/api/case/me/branch-request");
  assert.equal(choice.request, null);
  const body = { branchId: other.branch, note: "QA we moved to Vizag last month" };
  assert.equal((await send(as("student"), "/api/case/me/branch-request", { ...body, note: "moved" })).status, 400);
  assert.equal((await send(as("student"), "/api/case/me/branch-request", { ...body, branchId: team.branch })).status, 400);
  assert.equal((await send(as("telecaller"), "/api/case/me/branch-request", body)).status, 403);
  assert.equal((await send(as("student"), "/api/case/me/branch-request", body)).request.stage, "review");
  assert.equal((await send(as("student"), "/api/case/me/branch-request", body)).status, 409);
  const mine = (await send(meena.token, "/api/transfers")).waiting;
  assert.deepEqual(mine.map((row) => [row.flow, row.can]), [["student", "send_on"]]);
  const sid = mine[0].id, decide = `/api/super/transfer-requests/${encodeURIComponent(sid)}/decide`;
  assert.equal((await send(as("branch_head", other), decide, yes)).status, 403, "not before the counselor sends it on");
  assert.equal((await send(as("counselor"), `/api/transfers/${sid}/answer`, yes)).status, 403, "the former counselor cannot");
  assert.equal((await send(meena.token, `/api/transfers/${sid}/answer`, yes)).status, 200);
  assert.equal((await lead(student)).branch_id, team.branch, "still nothing moved");
  assert.deepEqual(await told(sid, "Transfer needs your approval"), [other.branch_head], "the receiving Branch Head, not Super Admin");
  for (const [token, code] of [[as("admin", other), 403], [as("branch_head"), 403], [meena.token, 403]]) assert.equal((await send(token, decide, yes)).status, code);
  assert.equal((await send(as("admin", other), "/api/super/transfer-requests")).items.find((row) => row.id === sid).can, null, "Admin sees it and cannot decide");
  assert.equal((await send(as("branch_head", other), decide, { accept: true })).status, 400);
  assert.equal((await send(as("branch_head", other), decide, yes)).status, 200);
  assert.deepEqual([(await lead(student)).branch_id, (await lead(student)).data.assigned_counselor_id], [other.branch, null]);
  const shown = (await send(as("student"), "/api/case/me/branch-request")).request;
  assert.deepEqual(shown.steps.map((row) => row.step), ["asked", "sent_on", "accepted"]);
  assert.equal(JSON.stringify(shown).includes("Meena"), false, "no staff names for the student");

  // Branch Head to Branch Head.
  const fifth = await make({ branch_confirmed_at: "2027-01-01" });
  const move = (token, extra = {}) => send(token, `/api/leads/${fifth}/branch`, { branchId: other.branch, reason_code: "lives_near", note: "QA lives in Vizag with the family", ...extra });
  assert.equal((await move(as("branch_head"), { note: "x" })).status, 400);
  assert.equal((await move(as("branch_head", other))).status, 403, "only for their own people");
  const headed = await move(as("branch_head"));
  assert.deepEqual([headed.status, headed.pending], [200, true]);
  assert.equal((await lead(fifth)).branch_id, team.branch);
  assert.equal((await send(as("branch_head", other), `/api/super/transfer-requests/${encodeURIComponent(headed.requestId)}/decide`, yes)).status, 200);
  assert.equal((await lead(fifth)).branch_id, other.branch);

  // A new owner needs a reason; a first owner does not.
  const sixth = await make();
  assert.equal((await call(as("admin"), `/api/leads/${sixth}`, "PATCH", { assigned_telecaller_id: ravi.id })).status, 400);
  assert.equal((await call(as("admin"), `/api/leads/${sixth}`, "PATCH", { assigned_telecaller_id: ravi.id, ...ask })).status, 200);
  for (const path of ["telecallers", "counselors"]) assert.equal((await call(as("admin"), `/api/${path}/${team.telecaller}/transfer`, "POST", { targetTelecallerId: ravi.id })).status, 404, "the route without a reason is gone");

  // Super Admin: one quiet list a day.
  const { dailyTransferList } = await import("../server/lib/transferFlow.mjs");
  const tomorrow = new Date(Date.now() + 86400000), at = (hour) => new Date(`${new Date(tomorrow.getTime() + 330 * 60000).toISOString().slice(0, 10)}T${hour}:30:00+05:30`);
  assert.equal(await dailyTransferList(pool, at("08")), 0, "not before nine");
  assert.ok(await dailyTransferList(pool, at("09")) >= 1);
  assert.equal(await dailyTransferList(pool, at("10")), 0, "once a day");
}));
