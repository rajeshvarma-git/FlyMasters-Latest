// Student reports, own staff profile, chat entries by a Branch Head, and the 20-letter reason.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { pickArticles } from "../server/lib/knowledgePick.mjs";
import { reasonProblem } from "../src/shared/reasonRule.mjs";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `tstep1_${randomBytes(4).toString("hex")}`;
let pool, createAccount, hashPassword, comms, contact, knowledge, B1, B2;
if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  await (await import("../server/lib/migrate.mjs")).migrate();
  ({ createAccount } = await import("../server/lib/accountWrites.mjs"));
  ({ hashPassword } = await import("../server/lib/password.mjs"));
  comms = (await import("../server/routes/comms.mjs")).default;
  contact = (await import("../server/routes/contactDetails.mjs")).default;
  knowledge = (await import("../server/routes/knowledge.mjs")).default;
  B1 = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
  B2 = (await pool.query("INSERT INTO branches (name, code) VALUES ('Vizag', 'VZG') RETURNING id")).rows[0].id;
}
test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

let seq = 9100000000;
async function person(role, branch) {
  const id = role === "counselor" ? randomUUID() : `user-${randomUUID()}`;
  await createAccount(pool, { id, email: `${id}@x.test`, passwordHash: hashPassword("right-password"), metadata: { first_name: "QA", last_name: role, phone: `+91${++seq}` }, role, branchIds: branch ? [branch] : [] });
  return { id, role, branch_id: branch || null, branch_ids: branch ? [branch] : [], scope: role === "super_admin" ? { allBranches: true, branchIds: [] } : { allBranches: false, branchIds: branch ? [branch] : [] } };
}
/** Runs the real middleware after the session check, so the role and branch rules are tested too. */
async function call(router, method, path, who, { body = {}, params = {}, query = {} } = {}) {
  const stack = router.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.map((l) => l.handle);
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  const req = { body, params, query, headers: {}, ip: "t", user: who, get: () => undefined };
  const from = stack.findIndex((fn) => fn.name !== "session" && fn.name !== "anySession");
  for (const fn of stack.slice(Math.max(from, 1))) {
    let next = false;
    await fn(req, res, () => { next = true; });
    if (!next) break;
  }
  return res;
}
const ESC = "/api/comms/escalations";
const list = async (who) => (await call(comms, "get", ESC, who)).body.escalations?.map((r) => r.category) ?? "refused";
const alerted = async (who) => (await pool.query("SELECT title, body FROM alert_queue WHERE user_id=$1 AND entity_type='chat_escalation'", [who.id])).rows;

test("a report reaches the right managers and never the person it is about", { skip }, async () => {
  const [boss, head, otherHead, admin, counselor, caller] = [await person("super_admin"), await person("branch_head", B1), await person("branch_head", B2), await person("admin", B1), await person("counselor", B1), await person("telecaller", B1)];
  const student = { id: randomUUID(), role: "student" };
  const lead = (data) => pool.query("INSERT INTO app_records (id,table_name,data,branch_id) VALUES ($1,'student_leads',$2,$3) ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data",
    ["lead-" + student.id, JSON.stringify({ id: "lead-" + student.id, user_id: student.id, first_name: "QA", last_name: "Student", ...data }), B1]);
  await lead({ assigned_counselor_id: counselor.id, assigned_telecaller_id: caller.id });
  const send = (body, who = student) => call(comms, "post", ESC, who, { body });

  assert.equal((await send({ about: "counselor" })).code, 400, "a reason is needed");
  assert.equal((await send({ category: "behaviour" })).code, 400, "who it is about is needed");
  assert.equal((await send({ about: "counselor", category: "other", reason: "too short" })).code, 400);
  assert.equal((await send({ about: "counselor", category: "behaviour" }, counselor)).code, 403, "staff cannot report as a student");

  // The browser cannot name another person or branch.
  const made = await send({ about: "counselor", category: "behaviour", counselor_id: boss.id, branch_id: B2, student_id: "x" });
  assert.equal(made.code, 200, JSON.stringify(made.body));
  assert.equal("about_user_id" in made.body, false);
  const row = (await pool.query("SELECT * FROM chat_escalations")).rows[0];
  assert.deepEqual([row.about_user_id, row.branch_id, row.student_id, row.restricted], [counselor.id, B1, student.id, false]);
  for (const who of [boss, head, admin]) { assert.deepEqual(await list(who), ["behaviour"]); assert.equal((await alerted(who)).length, 1); }
  assert.deepEqual(await list(otherHead), []);
  assert.equal((await alerted(otherHead)).length, 0);
  for (const who of [counselor, caller]) { assert.equal(await list(who), "refused"); assert.equal((await alerted(who)).length, 0); }
  assert.ok(!JSON.stringify(await alerted(head)).toLowerCase().includes("counselor"), "the alert does not say who");

  // Money, personal details and the office go to the Super Admin only.
  await send({ about: "telecaller", category: "money" });
  await send({ about: "branch", category: "no_answer" });
  assert.deepEqual(await list(head), ["behaviour"]);
  assert.equal((await list(boss)).length, 3);

  // A Branch Head who is also the counselor does not see it, and cannot open it by its address.
  await pool.query("UPDATE chat_escalations SET about_user_id=$1, counselor_id=$1 WHERE id=$2", [head.id, row.id]);
  assert.deepEqual(await list(head), []);
  const patch = (who, body) => call(comms, "patch", ESC + "/:id", who, { params: { id: row.id }, body });
  assert.equal((await patch(head, { status: "dismissed" })).code, 404);
  assert.equal((await patch(otherHead, { status: "dismissed" })).code, 403);
  assert.equal((await patch(admin, { status: "nonsense" })).code, 400);
  assert.equal((await patch(admin, { status: "resolved", student_reply: "We will call you today.", resolution_note: "secret" })).code, 200);
  const mine = (await call(comms, "get", ESC + "/mine", student)).body.reports;
  assert.equal(mine.length, 3);
  assert.ok(mine.some((r) => r.reply === "We will call you today." && r.status === "resolved"));
  assert.ok(!JSON.stringify(mine).includes("secret") && !JSON.stringify(mine).includes(counselor.id));
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'title'='Answer to your report'", [student.id])).rowCount, 1);

  await send({ about: "company", category: "app" });
  await send({ about: "company", category: "app" });
  assert.equal((await send({ about: "company", category: "app" })).code, 429);
  assert.deepEqual((await call(comms, "get", ESC + "/mine", { id: randomUUID(), role: "student" })).body.reports, []);
});

test("staff change their own details, and a new phone needs the password", { skip }, async () => {
  const caller = await person("telecaller", B1);
  const put = (body, who = caller) => call(contact, "put", "/api/me/staff-profile", who, { body });
  assert.equal((await put({ firstName: "Asha", lastName: "K", bio: "I call in the evening", languages: ["Telugu", "Telugu"] })).code, 200);
  const own = (await call(contact, "get", "/api/me/staff-profile", caller)).body;
  assert.deepEqual(own, { bio: "I call in the evening", languages: ["Telugu"] });
  const phone = async () => (await pool.query("SELECT normalized_phone FROM auth_users WHERE id=$1", [caller.id])).rows[0].normalized_phone;
  const before = await phone();
  assert.equal((await put({ phone: "9200000001" })).code, 403);
  assert.equal((await put({ phone: "9200000001", password: "wrong" })).code, 403);
  assert.equal(await phone(), before);
  assert.equal((await put({ phone: "9200000001", password: "right-password" })).code, 200);
  assert.equal(await phone(), "+919200000001");
  for (const bad of [{ role: "super_admin" }, { email: "a@b.c" }, { branchIds: [B2] }, { specializations: ["UK"] }]) assert.equal((await put(bad)).code, 400, JSON.stringify(bad));
  const audit = JSON.stringify((await pool.query("SELECT detail FROM audit_log WHERE entity_id=$1", [caller.id])).rows);
  assert.ok(!audit.includes("right-password") && !audit.includes("9200000001"));
});

test("a Branch Head adds chat entries and changes only their own", { skip }, async () => {
  const [head, admin, caller] = [await person("branch_head", B1), await person("admin", B1), await person("telecaller", B1)];
  const add = (who) => call(knowledge, "post", "/api/knowledge", who, { body: { title: "UK costs", content: "About the UK", source_file: "uk.pdf" } });
  const [own, theirs] = [await add(head), await add(admin)];
  assert.deepEqual([own.code, theirs.code, (await add(caller)).code], [200, 200, 403]);
  assert.equal(own.body.article.source_file, "uk.pdf");
  const off = (who, made) => call(knowledge, "put", "/api/knowledge/:id", who, { params: { id: made.body.article.id }, body: { is_active: false } });
  assert.deepEqual([(await off(head, own)).code, (await off(head, theirs)).code, (await off(admin, own)).code, (await off(head, own)).code], [200, 403, 200, 200]);
});

test("a long file does not push the right answer out of the chat", () => {
  const long = Array.from({ length: 8 }, (_, i) => ({ title: `A guide (part ${i})`, content: "general words ".repeat(560) }));
  const visa = { title: "Refund policy", category: "policy", content: "Refunds take 10 days." };
  const { text, used } = pickArticles([...long, visa], "When do I get my refund?");
  assert.equal(used[0], visa);
  assert.ok(text.length <= 40000);
  const few = [{ title: "B", content: "b" }, { title: "A", content: "a" }];
  assert.deepEqual(pickArticles(few, "hello there").used, few, "everything goes when it fits, in the same order");
});

test("a reason needs 20 letters, and spaces do not count twice", () => {
  assert.ok(reasonProblem("late") && reasonProblem("a                         b") && reasonProblem(null));
  assert.equal(reasonProblem("The photo is not clear."), "");
});
