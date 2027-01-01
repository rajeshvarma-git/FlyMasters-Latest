// RULE (owner, Dec 2026): a counselor can be given an open (unconverted) lead, and then acts as its
// telecaller: logs calls and converts it. An open lead has ONE owner, stored in assigned_telecaller_id,
// whether that person is a telecaller or a counselor. assigned_counselor_id is only for converted students.
//
//   TEST_DATABASE_URL="postgresql://user:pass@localhost:5432/anydb" npm test

import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `col_${randomBytes(4).toString("hex")}`;

let pool;
let jsonUpsert;
let core;
let fixCounselorHeldOpenLeads;
let A;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  process.env.JWT_SECRET = process.env.JWT_SECRET || `col-test-${randomBytes(8).toString("hex")}`;
  ({ pool, jsonUpsert } = await import("../server/lib/db.mjs"));
  await (await import("../server/lib/migrate.mjs")).migrate();
  const mod = await import("../server/routes/core.mjs");
  core = mod.default;
  fixCounselorHeldOpenLeads = mod.fixCounselorHeldOpenLeads;
  A = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
}

test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

/** The route's stack without `session` and `branchScope` (the scope is the test's fixture). */
function stackFor(path, method) {
  const layer = core.stack.find((l) => l.route?.path === path && l.route.methods[method]);
  assert.ok(layer, `route not found: ${method.toUpperCase()} ${path}`);
  const named = new Set(["session", "branchScope"]);
  return layer.route.stack.map((s) => s.handle).filter((fn) => !named.has(fn.name));
}
/** Only the handler: for portal routes whose auth middleware reads a real token. */
const handlerOnly = (path, method) => [stackFor(path, method).at(-1)];

async function call(handlers, { body = {}, params = {}, actor }) {
  // A change of person needs a reason since step 4 (tested in step4Transfers). Here it is always given.
  if ((body?.assigned_telecaller_id || body?.assigned_counselor_id) && !body.reason_code) body = { ...body, reason_code: /^Leave/.test(body.transferReason || "") ? "leave" : "other", note: "QA confidential details, long enough" };
  if (body?.branchId && !body.reason_code) body = { ...body, reason_code: "other", note: "QA confidential details, long enough" };
  const res = {
    code: 200, body: null, headersSent: false,
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; this.headersSent = true; return this; },
  };
  const req = { body, params, query: {}, headers: {}, ip: `c-${Math.random()}`, user: { id: actor.id, role: actor.role, email: actor.email }, scope: actor.scope };
  for (const handle of handlers) {
    if (res.headersSent) break;
    let goOn = false;
    await new Promise((resolve, reject) => {
      const next = (err) => { if (err) return reject(err); goOn = true; resolve(); };
      Promise.resolve(handle(req, res, next)).then(() => { if (!goOn) resolve(); }, reject);
    });
    if (!goOn) break;
  }
  return res;
}

const SUPER = { id: "boss", role: "super_admin", email: "boss@x.test", scope: { allBranches: true, branchIds: [] } };
const adminOfA = () => ({ id: "admin-a", role: "admin", email: "admin@x.test", scope: { allBranches: false, branchIds: [String(A)] } });

let seq = 0;
/** Makes a staff account and returns { login, rowId, actor }: rowId is the counselor record id, if any. */
async function staff(role) {
  seq += 1;
  const email = `col.${role}.${seq}@x.test`;
  const made = await call([stackFor("/api/users", "post").at(-1)], {
    actor: SUPER,
    body: { email, password: "col-test-pass", firstName: "C", lastName: `${role}${seq}`, role, branchId: A },
  });
  assert.equal(made.code, 200, JSON.stringify(made.body));
  const login = String(made.body.id);
  let rowId = null;
  if (role === "counselor") {
    const state = await call([stackFor("/api/state", "get").at(-1)], { actor: SUPER });
    const c = state.body.counselors.find((row) => row.email === email);
    assert.ok(c, "the new counselor is not listed");
    rowId = String(c.id);
  }
  return { login, rowId, email, actor: { id: login, role, email, scope: { allBranches: false, branchIds: [String(A)] } } };
}

async function jsonLead({ telecallerId = null, counselorId = null, converted = false, extra = {} } = {}) {
  const id = randomUUID();
  await jsonUpsert("student_leads", {
    id, user_id: randomUUID(), first_name: "Test", last_name: `Lead${seq}`, email: `col.lead.${id.slice(0, 8)}@x.test`,
    phone: "9000000000", preferences:{target_degree:"Masters"}, preferred_countries: ["UK"], field_of_interest: "Computer Science", branch_id: A,
    entity_type: converted ? "student" : "lead", lead_status: converted ? "converted" : "hot",
    assigned_telecaller_id: telecallerId, assigned_counselor_id: counselorId, created_at: new Date().toISOString(),
    ...extra,
  }, { branchId: A });
  return id;
}

/** A portal sign-up that exists only in SQL (no JSON record). */
async function sqlOnlyLead({ telecallerId = null, counselorId = null } = {}) {
  const id = randomUUID();
  const userId = randomUUID();
  await pool.query(
    `INSERT INTO student_leads (id, user_id, email, phone, first_name, last_name, preferred_countries, field_of_interest,
       lead_status, lead_stage, entity_type, status, assigned_telecaller_id, assigned_counselor_id, branch_id)
     VALUES ($1, $2, $3, '9000000001', 'Sql', 'Only', ARRAY['Canada'], 'Business', 'hot', 'hot', 'lead', 'new', $4, $5, $6)`,
    [id, userId, `col.sql.${id.slice(0, 8)}@x.test`, telecallerId, counselorId, A],
  );
  return { id, userId };
}

const jsonOf = async (id) => (await pool.query(
  "SELECT data FROM app_records WHERE table_name = 'student_leads' AND id::text = $1", [String(id)],
)).rows[0]?.data || null;
const sqlOf = async (id) => (await pool.query(
  "SELECT assigned_telecaller_id::text AS tc, assigned_counselor_id::text AS c, lead_status FROM student_leads WHERE id = $1", [id],
)).rows[0] || null;

const patch = () => stackFor("/api/leads/:id", "patch");
const contact = () => handlerOnly("/api/counselor/leads/:id/contact", "post");
const convert = () => handlerOnly("/api/counselor/leads/:id/convert", "post");

// a) and d)
test("a counselor given an open lead is stored as its telecaller (login id), with no counselor and no converted-by", { skip }, async () => {
  const caller = await staff("telecaller");
  const counselor = await staff("counselor");
  const id = await jsonLead({ telecallerId: caller.login });

  // Sent as the counselor RECORD id, as the Lead alerts "Assign counselor" picker does.
  const r = await call(patch(), { actor: SUPER, params: { id }, body: { assigned_counselor_id: counselor.rowId } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const row = await jsonOf(id);
  assert.equal(String(row.assigned_telecaller_id), counselor.login, "the counselor was not stored as the lead's telecaller, by login id");
  assert.equal(row.assigned_counselor_id ?? null, null, "an open lead got an assigned_counselor_id");
  assert.equal(row.converted_by_telecaller_id ?? null, null, "converted_by_telecaller_id was set on an open lead");
  assert.equal(row.lead_status, "hot", "the lead was converted by being assigned");
});

test("a branch Admin can give an open lead to a counselor too; it is no longer refused", { skip }, async () => {
  const counselor = await staff("counselor");
  const id = await jsonLead();
  const r = await call(patch(), { actor: adminOfA(), params: { id }, body: { counselorId: counselor.login } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const row = await jsonOf(id);
  assert.equal(String(row.assigned_telecaller_id), counselor.login);
  assert.equal(row.assigned_counselor_id ?? null, null);
});

// b)
test("that counselor logs a call on the lead and converts it", { skip }, async () => {
  const counselor = await staff("counselor");
  const id = await jsonLead();
  const r = await call(patch(), { actor: SUPER, params: { id }, body: { assigned_counselor_id: counselor.rowId } });
  assert.equal(r.code, 200, JSON.stringify(r.body));

  const logged = await call(contact(), { actor: counselor.actor, params: { id }, body: { outcome: "connected", note: "wants UK", lead_status: "hot" } });
  assert.equal(logged.code, 200, JSON.stringify(logged.body));
  assert.match(logged.body.lead.notes, /connected — wants UK/);

  const stranger = await staff("counselor");
  const refused = await call(contact(), { actor: stranger.actor, params: { id }, body: { outcome: "connected" } });
  assert.equal(refused.code, 403, "a counselor who does not hold the lead logged a call on it");

  const done = await call(convert(), { actor: counselor.actor, params: { id }, body:{target_degree:"Masters"} });
  assert.equal(done.code, 200, JSON.stringify(done.body));
  const row = await jsonOf(id);
  assert.equal(row.lead_status, "converted");
  assert.equal(row.entity_type, "student");
});

// c)
test("a counselor given a converted student is its counselor; the telecaller comes off and is remembered", { skip }, async () => {
  const caller = await staff("telecaller");
  const counselor = await staff("counselor");
  const id = await jsonLead({ telecallerId: caller.login, converted: true });

  const r = await call(patch(), { actor: SUPER, params: { id }, body: { assigned_counselor_id: counselor.rowId } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const row = await jsonOf(id);
  assert.ok(row.assigned_counselor_id, "the counselor was not saved on the student");
  assert.ok([counselor.login, counselor.rowId].includes(String(row.assigned_counselor_id)));
  assert.equal(row.assigned_telecaller_id, null, "the student kept its telecaller");
  assert.equal(String(row.converted_by_telecaller_id), caller.login, "who converted the student was lost");
});

// d) on the other paths
test("converted_by_telecaller_id is never set on an open lead, whichever way a counselor gets it", { skip }, async () => {
  const caller = await staff("telecaller");
  const counselor = await staff("counselor");

  // POST /api/leads with a counselor: a new lead is open, so they hold it as its telecaller.
  const created = await call(stackFor("/api/leads", "post"), { actor: SUPER, body: { email: `col.new.${seq}@x.test`, firstName: "New", phone:"9000000821", counselorId: counselor.rowId } });
  assert.equal(created.code, 200, JSON.stringify(created.body));
  assert.equal(String(created.body.assigned_telecaller_id), counselor.login);
  assert.equal(created.body.assigned_counselor_id, null);
  const createdRow = await jsonOf(created.body.id);
  assert.equal(String(createdRow.assigned_telecaller_id), counselor.login);
  assert.equal(createdRow.converted_by_telecaller_id ?? null, null);

  // Transfer work: a telecaller's open leads moved to a counselor.
  const id = await jsonLead({ telecallerId: caller.login });
  const moved = await call(stackFor("/api/transfer-work/:id", "post").slice(-1), {
    actor: SUPER, params: { id: caller.login }, body: { kind: "telecalling", toUserId: counselor.login, reason_code: "leave", note: "QA on leave for two full weeks", leadIds: [id] },
  });
  assert.equal(moved.code, 200, JSON.stringify(moved.body));
  assert.equal(moved.body.moved, 1, JSON.stringify(moved.body));
  const row = await jsonOf(id);
  assert.equal(String(row.assigned_telecaller_id), counselor.login);
  assert.equal(row.assigned_counselor_id ?? null, null);
  assert.equal(row.converted_by_telecaller_id ?? null, null, "converted_by_telecaller_id was set on an open lead by a transfer");
});

// e)
test("it works for a SQL-only portal sign-up: assignment, call and conversion", { skip }, async () => {
  const counselor = await staff("counselor");
  const { id, userId } = await sqlOnlyLead();
  assert.equal(await jsonOf(id), null, "the fixture is not SQL-only");

  const r = await call(patch(), { actor: SUPER, params: { id }, body: { assigned_counselor_id: counselor.rowId } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const row = await jsonOf(id);
  assert.equal(String(row.assigned_telecaller_id), counselor.login);
  assert.equal(row.assigned_counselor_id ?? null, null);
  assert.equal((await sqlOf(id)).c, null, "SQL still has a counselor on the open lead");

  // Found by the portal user id too, not only by the exact record id.
  const logged = await call(contact(), { actor: counselor.actor, params: { id: userId }, body: { outcome: "connected" } });
  assert.equal(logged.code, 200, JSON.stringify(logged.body));
  const done = await call(convert(), { actor: counselor.actor, params: { id }, body:{target_degree:"Masters"} });
  assert.equal(done.code, 200, JSON.stringify(done.body));
  assert.equal((await jsonOf(id)).lead_status, "converted");
});

test("a SQL-only lead the counselor already holds in SQL is theirs to call, with no JSON record at all", { skip }, async () => {
  const counselor = await staff("counselor");
  const telecallerId = counselor.login;
  assert.match(telecallerId, /^[0-9a-f-]{36}$/i, "staff login ids are UUIDs, so they fit the SQL column");
  const { id, userId } = await sqlOnlyLead({ telecallerId });
  const logged = await call(contact(), { actor: counselor.actor, params: { id: userId }, body: { outcome: "no_answer" } });
  assert.equal(logged.code, 200, JSON.stringify(logged.body));
});

// Part A step 5
test("the one-time data fix moves a counselor off every open lead, in both stores, and is idempotent", { skip }, async () => {
  const counselor = await staff("counselor");
  const caller = await staff("telecaller");
  // Two "Test" hot leads in the broken state: open, with assigned_counselor_id.
  const j1 = await jsonLead({ counselorId: counselor.rowId });
  const j2 = await jsonLead({ counselorId: counselor.login, extra: { converted_by_telecaller_id: caller.login } });
  const s1 = await sqlOnlyLead({ counselorId: counselor.rowId });
  // Left alone: a converted student with a counselor, and an open lead with a telecaller.
  const keepStudent = await jsonLead({ counselorId: counselor.rowId, converted: true });
  const keepLead = await jsonLead({ telecallerId: caller.login });

  const dry = await fixCounselorHeldOpenLeads({ apply: false });
  const dryIds = new Set(dry.map((c) => c.id));
  for (const id of [j1, j2, s1.id]) assert.ok(dryIds.has(id), `${id} was not listed`);
  for (const id of [keepStudent, keepLead]) assert.ok(!dryIds.has(id), `${id} should be left alone`);
  assert.ok((await jsonOf(j1)).assigned_counselor_id, "the dry run wrote");

  await fixCounselorHeldOpenLeads({ apply: true });
  for (const id of [j1, j2]) {
    const row = await jsonOf(id);
    assert.equal(String(row.assigned_telecaller_id), counselor.login, `${id}: telecaller`);
    assert.equal(row.assigned_counselor_id ?? null, null, `${id}: counselor`);
    assert.equal(row.converted_by_telecaller_id ?? null, null, `${id}: converted_by`);
  }
  const sql = await sqlOf(s1.id);
  assert.equal(sql.c, null, "SQL counselor not cleared");
  const studentRow = await jsonOf(keepStudent);
  assert.ok(studentRow.assigned_counselor_id, "a converted student lost its counselor");
  assert.equal(String((await jsonOf(keepLead)).assigned_telecaller_id), caller.login);

  const again = await fixCounselorHeldOpenLeads({ apply: true });
  assert.deepEqual(again.filter((c) => [j1, j2, s1.id].includes(c.id)), [], "a second run changed something again");
});
