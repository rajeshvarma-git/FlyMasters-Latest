// Faults from the staff test reports of 27 December 2026.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `sqa_${randomBytes(4).toString("hex")}`;

let pool;
let jsonUpsert;
let core;
let counselorRoutes;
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
  counselorRoutes = (await import("../server/routes/counselor.mjs")).default;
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


const counselorHandler = (path, method) => [counselorRoutes.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle];
async function studentOf(counselor) {
  const id = await jsonLead({ converted: true, counselorId: counselor.login });
  return { id, userId: (await pool.query("SELECT data->>'user_id' u FROM app_records WHERE id=$1", [id])).rows[0].u };
}

test("the same course is on a student's list once, also after a double click; a declined one can come back", { skip }, async () => {
  const counselor = await staff("counselor");
  const student = await studentOf(counselor);
  const add = (course = "Business Analytics MSc") => call(counselorHandler("/api/counselor/shortlists", "post"), { actor: counselor.actor,
    body: { student_id: student.userId, university_name: "Aston University", course_name: course, location: "Birmingham" } });
  const rows = async () => (await pool.query("SELECT id,data FROM app_records WHERE table_name='university_shortlists' AND data->>'student_id'=$1", [student.userId])).rows;

  await Promise.all([add(), add(), add()]);
  assert.equal((await rows()).length, 1, "a double click added the course twice");
  const again = await add();
  assert.equal(again.code, 409);
  assert.match(again.body.error, /already on this student's list/);
  assert.equal((await add("Finance MSc")).code, 200, "another course was refused");

  const first = (await rows()).find((row) => row.data.course_name.startsWith("Business"));
  await pool.query("UPDATE app_records SET data=data||'{\"student_decision\":\"declined\",\"status\":\"declined\"}' WHERE id=$1", [first.id]);
  assert.equal((await add()).code, 200, "a declined course could not be suggested again");
  assert.equal((await rows()).length, 3);
});

test("a Branch Head sees a file that was saved without a branch, but not another branch's file", { skip }, async () => {
  const counselor = await staff("counselor");
  const student = await studentOf(counselor);
  const other = (await pool.query("INSERT INTO branches (name, code) VALUES ('Guntur','GNT') RETURNING id")).rows[0].id;
  const mine = randomUUID(), theirs = randomUUID();
  await jsonUpsert("documents", { id: mine, user_id: student.userId, document_type: "Resume", file_name: "qa.pdf", file_path: "qa/1", status: "approved" });
  await jsonUpsert("documents", { id: theirs, user_id: randomUUID(), document_type: "Resume", file_name: "x.pdf", file_path: "qa/2", status: "approved" }, { branchId: other });
  const orphan = randomUUID();
  await jsonUpsert("documents", { id: orphan, user_id: randomUUID(), document_type: "Resume", file_name: "y.pdf", file_path: "qa/3", status: "approved" });
  // As stored before the rule: no branch on the file.
  await pool.query("ALTER TABLE app_records DISABLE TRIGGER fm_assign_work");
  await pool.query("UPDATE app_records SET branch_id=NULL WHERE id=$1", [mine]);
  await pool.query("ALTER TABLE app_records ENABLE TRIGGER fm_assign_work");
  const state = await call([stackFor("/api/state", "get").at(-1)], { actor: { ...adminOfA(), role: "branch_head" } });
  const seen = state.body.documents.map((row) => row.id);
  assert.ok(seen.includes(mine), "the student's own file is missing");
  assert.ok(!seen.includes(theirs) && !seen.includes(orphan), "a file from outside the branch is shown");
});

test("a second request for the same document reaches the chat as a reminder, once a day", { skip }, async () => {
  const counselor = await staff("counselor");
  const student = await studentOf(counselor);
  const ask = () => call(counselorHandler("/api/counselor/students/:id/document-requests", "post"), {
    actor: counselor.actor, params: { id: student.id }, body: { document_types: ["Resume"] } });
  assert.equal((await ask()).code, 200);
  await ask(); await ask();
  const { rows } = await pool.query("SELECT data->>'body' body FROM app_records WHERE table_name='case_messages' AND data->>'body' LIKE '%Resume%' ORDER BY created_at");
  assert.equal(rows.length, 2, JSON.stringify(rows));
  assert.match(rows[1].body, /reminder/i);
});
