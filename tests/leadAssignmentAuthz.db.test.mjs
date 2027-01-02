// Who may move a record between branches, and who may take a lead off a colleague.
//
// Both controls were missing from the product entirely until 14 Nov 2026 - the routes existed, no
// screen called them - so these rules have never been exercised by anything but the API. The screens
// added alongside this file hide what a person may not do; the rules below are what actually stops
// them, because a hidden control is not a permission.
//
//   branch assignment     A different authorized reviewer must approve a change.
//   telecaller reassign   Super Admin anywhere; a branch Admin only between their own telecallers;
//                         nobody may put a telecaller on a lead from a branch they do not work in.
//
// Opt-in, so a plain `npm test` needs no database:
//   $env:TEST_DATABASE_URL = "postgresql://user:pass@localhost:5432/anydb"     (PowerShell)
//   npm test

import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { staffSqlKey } from "../server/lib/staffSqlKey.mjs";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `authz_${randomBytes(4).toString("hex")}`;

let pool;
let jsonUpsert;
let core;
let h;
let A;
let B;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  process.env.JWT_SECRET = process.env.JWT_SECRET || `authz-test-${randomBytes(8).toString("hex")}`;
  delete process.env.ADMIN_SIGNUP_CODE;
  delete process.env.ADMIN_SIGNUP_OPEN;
  ({ pool, jsonUpsert } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  core = (await import("../server/routes/core.mjs")).default;
  A = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
  B = (await pool.query("INSERT INTO branches (name, code) VALUES ('Vizag', 'VIZ') RETURNING id")).rows[0].id;
  h = {
    branch: layerFor("/api/leads/:id/branch", "post"),
    patch: layerFor("/api/leads/:id", "patch"),
    createUser: lastFor("/api/users", "post"),
  };
}

/**
 * The route's stack WITHOUT `session` and `branchScope`.
 *
 * `session` verifies a token, which is not what these tests are about (sessionExpiry.db.test.mjs
 * covers that) and would reject every call with 401. `branchScope` rebuilds req.scope from the
 * database for a real signed-in account; here the scope is the fixture, so rebuilding it would throw
 * the test's own setup away. Everything that decides permission - `requireRole` and the handler's own
 * scope checks - is kept and is what runs below.
 */
function layerFor(path, method) {
  const layer = core.stack.find((l) => l.route?.path === path && l.route.methods[method]);
  assert.ok(layer, `route not found: ${method.toUpperCase()} ${path}`);
  const named = new Set(["session", "branchScope"]);
  return layer.route.stack.map((s) => s.handle).filter((fn) => !named.has(fn.name));
}
function lastFor(path, method) {
  return layerFor(path, method).at(-1);
}

test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

const SUPER = { id: "boss", role: "super_admin", email: "boss@x.test", scope: { allBranches: true, branchIds: [] } };
const adminOf = (...ids) => ({ id: `admin-${ids.join("-")}`, role: "admin", email: "admin@x.test", scope: { allBranches: false, branchIds: ids.map(String) } });
const telecallerActor = { id: "tc", role: "telecaller", email: "tc@x.test", scope: { allBranches: false, branchIds: [] } };

/**
 * Walks the real middleware chain, stopping where a guard stops it. `session` is replaced because
 * these tests are about ROLE and SCOPE, not about tokens, which sessionExpiry.db.test.mjs covers.
 */
async function call(handlers, { body = {}, params = {}, actor }) {
  // A change of person needs a reason since step 4 (tested in step4Transfers). Here it is always given.
  if ((body?.assigned_telecaller_id || body?.assigned_counselor_id) && !body.reason_code) body = { ...body, reason_code: /^Leave/.test(body.transferReason || "") ? "leave" : "other", note: "QA confidential details, long enough" };
  if (body?.branchId && !body.reason_code) body = { ...body, reason_code: "other", note: "QA confidential details, long enough" };
  const res = {
    code: 200, body: null, headersSent: false,
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; this.headersSent = true; return this; },
  };
  const req = { body, params, query: {}, headers: {}, ip: `a-${Math.random()}`, user: { id: actor.id, role: actor.role, email: actor.email }, scope: actor.scope };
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

let seq = 0;
async function staff(role, branchId) {
  seq += 1;
  const email = `authz.${role}.${seq}@x.test`;
  const made = await call([h.createUser], {
    actor: SUPER,
    body: { email, password: "authz-test-pass", firstName: "A", lastName: `${role}${seq}`, role, branchId },
  });
  assert.equal(made.code, 200, JSON.stringify(made.body));
  return made.body.id;
}

async function lead({ branchId = A, telecallerId = null } = {}) {
  const id = randomUUID();
  await jsonUpsert("student_leads", {
    id, first_name: "QA", last_name: "Authz", email: `authz.${id.slice(0, 8)}@x.test`,
    phone: "9000000000", branch_id: branchId, entity_type: "lead", lead_status: "warm",
    assigned_telecaller_id: telecallerId, created_at: new Date().toISOString(),
  }, { branchId: branchId || null });
  // A portal signup genuinely has no branch on either side of the row, so make the fixture match.
  if (!branchId) {
    await pool.query("UPDATE app_records SET branch_id = NULL WHERE table_name = 'student_leads' AND id::text = $1", [id]);
  }
  return id;
}

const branchOf = async (id) => (await pool.query(
  "SELECT branch_id::text AS branch FROM app_records WHERE table_name = 'student_leads' AND id::text = $1", [id],
)).rows[0]?.branch || null;
const telecallerOf = async (id) => (await pool.query(
  "SELECT data->>'assigned_telecaller_id' AS tc FROM app_records WHERE table_name = 'student_leads' AND id::text = $1", [id],
)).rows[0]?.tc || null;
const auditRows = async (action, entityId) => (await pool.query(
  "SELECT * FROM audit_log WHERE action = $1 AND entity_id = $2 ORDER BY created_at DESC", [action, String(entityId)],
).catch(() => ({ rows: [] }))).rows;
const detailsOf = (entry) => (typeof entry.detail === "string" ? JSON.parse(entry.detail) : entry.detail);

// ---- branch assignment: Super Admin only -------------------------------------------------------

async function assertImmediate(result) {
  assert.equal(result.body.pending,false);
  const saved=await pool.query("SELECT data FROM app_records WHERE table_name='transfer_requests' AND id=$1",[result.body.requestId]);
  assert.equal(saved.rows[0].data.status,"accepted");
  assert.equal(saved.rows[0].data.decided_by,SUPER.id);
  const again=await call([lastFor("/api/super/transfer-requests/:id/decide","post")],{
    actor:{...SUPER,id:"QA-reviewer"},params:{id:result.body.requestId},body:{accept:true,reason_code:"have_time",note:"QA yes, we have place for one"}
  });
  assert.equal(again.code,409);
}

test("a Super Admin places a branch-less signup, and the move is audited with both ends", { skip }, async () => {
  const id = await lead({ branchId: null });
  assert.equal(await branchOf(id), null, "the fixture already has a branch");

  const r = await call(h.branch, { actor: SUPER, params: { id }, body: { reason:"QA route",branchId: A } });

  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(r.body.pending,false);
  assert.equal(r.body.requestId,undefined);
  assert.equal(await branchOf(id), String(A));
  const [entry] = await auditRows("lead.branch", id);
  assert.ok(entry, "moving a record between branches was not audited");
  const details = detailsOf(entry);
  assert.equal(details.to, String(A));
  assert.equal(details.from, null, "the trail does not record where it came from");
  assert.equal(details.wasUnplaced, true);
});

test("a Super Admin moves a record from one branch to another", { skip }, async () => {
  const id = await lead({ branchId: A });
  const r = await call(h.branch, { actor: SUPER, params: { id }, body: { reason:"QA route",branchId: B } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  await assertImmediate(r);
  assert.equal(await branchOf(id), String(B));
  const details = detailsOf((await auditRows("lead.branch", id))[0]);
  assert.equal(details.from, String(A));
  assert.equal(details.to, String(B));
});

test("a branch Admin must give a reason and choose another branch", { skip }, async () => {
  const id = await lead({ branchId: A });
  const r = await call(h.branch, { actor: adminOf(A), params: { id }, body: { branchId: A } });
  assert.equal(r.code, 400, `a branch Admin was allowed to set a branch: ${r.code} ${JSON.stringify(r.body)}`);
  assert.equal(await branchOf(id), String(A), "the record moved anyway");
});

test("a branch Admin cannot pull a record out of another branch into their own", { skip }, async () => {
  const id = await lead({ branchId: B });
  const r = await call(h.branch, { actor: adminOf(A), params: { id }, body: { branchId: A } });
  assert.equal(r.code, 403);
  assert.equal(await branchOf(id), String(B), "a branch Admin helped themselves to another branch's record");
  assert.equal((await auditRows("lead.branch", id)).length, 0, "a refused move still wrote an audit entry");
});

test("a telecaller cannot move a record at all", { skip }, async () => {
  const id = await lead({ branchId: A });
  const r = await call(h.branch, { actor: telecallerActor, params: { id }, body: { branchId: B } });
  assert.equal(r.code, 403);
  assert.equal(await branchOf(id), String(A));
});

test("an unknown branch is refused before anything is written", { skip }, async () => {
  const id = await lead({ branchId: A });
  const r = await call(h.branch, { actor: SUPER, params: { id }, body: { branchId: randomUUID() } });
  assert.equal(r.code, 400);
  assert.equal(await branchOf(id), String(A));
});

// ---- telecaller reassignment -------------------------------------------------------------------

test("text login survives create and reassignment, only the matching UUID mirror changes", { skip }, async () => {
  const first = await staff("telecaller", A);
  const next = await staff("telecaller", A);
  const outsider = await staff("telecaller", B);
  const actor = adminOf(A);
  // Creation uses the primary branch supplied by accessScope, in addition to the allowed list.
  actor.scope.branchId = A;
  const created = await call(layerFor("/api/leads", "post"), {
    actor, body: { email: "mirror@x.test", firstName: "Mirror", phone:"9000000831", telecallerId: first },
  });
  assert.equal(created.code, 200, JSON.stringify(created.body));
  const id = created.body.id;
  const other = randomUUID();
  const unchanged = randomUUID();
  await pool.query("INSERT INTO student_leads (id, user_id, email, assigned_telecaller_id) VALUES ($1,$2,$3,$4)",
    [other, id, "other@x.test", unchanged]);
  const sqlOwner = async key => (await pool.query(
    "SELECT assigned_telecaller_id FROM student_leads WHERE id=$1", [key])).rows[0].assigned_telecaller_id;
  const assign = assigned_telecaller_id => call(h.patch, { actor, params: { id }, body: { assigned_telecaller_id } });
  assert.match(String(first), /^user-/);
  assert.equal(await branchOf(id), A);
  assert.equal(await sqlOwner(id), staffSqlKey(first));
  assert.equal(await telecallerOf(id), first);
  assert.equal((await assign(outsider)).code, 403);
  assert.equal(await sqlOwner(id), staffSqlKey(first));
  assert.equal(await telecallerOf(id), first);
  assert.equal((await auditRows("lead.telecaller", id)).length, 0);
  assert.equal((await assign(next)).code, 200);
  assert.equal(await telecallerOf(id), next);
  assert.equal(await sqlOwner(id), staffSqlKey(next));
  assert.notEqual(staffSqlKey(first), staffSqlKey(next));
  assert.equal(await sqlOwner(other), unchanged);
  assert.equal((await assign(null)).code, 200);
  assert.equal(await sqlOwner(id), null);
  assert.equal(await telecallerOf(id), null);
  assert.equal(await sqlOwner(other), unchanged);
});

test("a branch Admin reassigns between two telecallers in their own branch, and it is audited", { skip }, async () => {
  const first = await staff("telecaller", A);
  const second = await staff("telecaller", A);
  const id = await lead({ branchId: A, telecallerId: first });

  const r = await call(h.patch, { actor: adminOf(A), params: { id }, body: { assigned_telecaller_id: second } });

  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(await telecallerOf(id), String(second));
  assert.deepEqual(await assignmentLinks(second, id, `/leads/${id}`), [`/leads/${id}`]);
  const [entry] = await auditRows("lead.telecaller", id);
  assert.ok(entry, "taking a lead off one colleague and giving it to another was not audited");
  const details = detailsOf(entry);
  assert.equal(String(details.from), String(first));
  assert.equal(String(details.to), String(second));
});

test("a branch Admin cannot hand a lead to a telecaller in another branch", { skip }, async () => {
  const outsider = await staff("telecaller", B);
  const mine = await staff("telecaller", A);
  const id = await lead({ branchId: A, telecallerId: mine });

  const r = await call(h.patch, { actor: adminOf(A), params: { id }, body: { assigned_telecaller_id: outsider } });

  assert.equal(r.code, 403, `cross-branch reassignment was allowed: ${r.code} ${JSON.stringify(r.body)}`);
  assert.equal(await telecallerOf(id), String(mine), "the lead moved to someone outside the branch");
});

test("a branch Admin cannot touch a lead that is not in their branch", { skip }, async () => {
  const theirs = await staff("telecaller", B);
  const id = await lead({ branchId: B, telecallerId: null });
  const r = await call(h.patch, { actor: adminOf(A), params: { id }, body: { assigned_telecaller_id: theirs } });
  assert.equal(r.code, 403);
  assert.equal(await telecallerOf(id), null);
});

test("Super Admin moves the lead explicitly before assigning a different branch caller", { skip }, async () => {
  const outsider=await staff("telecaller",B);
  const id=await lead({branchId:A});
  const assign=()=>call(h.patch,{actor:SUPER,params:{id},body:{assigned_telecaller_id:outsider}});
  assert.equal((await assign()).code,403);
  const move=await call(h.branch,{actor:SUPER,params:{id},body:{branchId:B,reason:"QA relocation"}});
  assert.equal(move.code,200);
  await assertImmediate(move);
  assert.equal((await assign()).code,200);
  assert.equal(await telecallerOf(id),String(outsider));
});

test("a Super Admin reassigns freely within the lead's own branch", { skip }, async () => {
  const first = await staff("telecaller", A);
  const second = await staff("telecaller", A);
  const id = await lead({ branchId: A, telecallerId: first });
  const r = await call(h.patch, { actor: SUPER, params: { id }, body: { assigned_telecaller_id: second } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(await telecallerOf(id), String(second));
});

test("a telecaller cannot reassign a lead, including one of their own", { skip }, async () => {
  const mine = await staff("telecaller", A);
  const other = await staff("telecaller", A);
  const id = await lead({ branchId: A, telecallerId: mine });
  const r = await call(h.patch, { actor: { ...telecallerActor, id: mine }, params: { id }, body: { assigned_telecaller_id: other } });
  assert.equal(r.code, 403, `a telecaller reassigned a lead: ${r.code} ${JSON.stringify(r.body)}`);
  assert.equal(await telecallerOf(id), String(mine));
});

test("unassigning is allowed and audited, and a no-op writes no entry", { skip }, async () => {
  const mine = await staff("telecaller", A);
  const id = await lead({ branchId: A, telecallerId: mine });

  const same = await call(h.patch, { actor: adminOf(A), params: { id }, body: { assigned_telecaller_id: mine } });
  assert.equal(same.code, 200);
  assert.equal((await auditRows("lead.telecaller", id)).length, 0, "reassigning to the same person wrote an audit entry");

  const cleared = await call(h.patch, { actor: adminOf(A), params: { id }, body: { assigned_telecaller_id: "" } });
  assert.equal(cleared.code, 200, JSON.stringify(cleared.body));
  assert.equal(await telecallerOf(id), null);
  const [entry] = await auditRows("lead.telecaller", id);
  assert.ok(entry, "unassigning was not audited");
});

test("a branch Admin cannot give a lead to someone whose access is suspended", { skip }, async () => {
  const active = await staff("telecaller", A);
  const suspended = await staff("telecaller", A);
  await pool.query("UPDATE user_roles SET is_active = false WHERE user_id = $1", [String(suspended)]);
  const id = await lead({ branchId: A, telecallerId: active });

  const r = await call(h.patch, { actor: adminOf(A), params: { id }, body: { assigned_telecaller_id: suspended } });
  assert.equal(r.code, 409, JSON.stringify(r.body));
  assert.equal(r.body.code, "ASSIGNEE_SUSPENDED");
  assert.equal(await telecallerOf(id), String(active), "the lead moved to a suspended person");
});

test("the Super Admin has every access: they can give a lead to a suspended person", { skip }, async () => {
  const active = await staff("telecaller", A);
  const suspended = await staff("telecaller", A);
  await pool.query("UPDATE user_roles SET is_active = false WHERE user_id = $1", [String(suspended)]);
  const id = await lead({ branchId: A, telecallerId: active });

  const r = await call(h.patch, { actor: SUPER, params: { id }, body: { assigned_telecaller_id: suspended } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(await telecallerOf(id), String(suspended));
});

test("a lead already held by a suspended person can still be saved, and moved away from them", { skip }, async () => {
  const suspended = await staff("telecaller", A);
  const other = await staff("telecaller", A);
  const id = await lead({ branchId: A, telecallerId: suspended });
  await pool.query("UPDATE user_roles SET is_active = false WHERE user_id = $1", [String(suspended)]);

  const same = await call(h.patch, { actor: SUPER, params: { id }, body: { assigned_telecaller_id: suspended, priority: "high" } });
  assert.equal(same.code, 200, JSON.stringify(same.body));
  const away = await call(h.patch, { actor: SUPER, params: { id }, body: { assigned_telecaller_id: other } });
  assert.equal(away.code, 200, JSON.stringify(away.body));
  assert.equal(await telecallerOf(id), String(other));
});

// ---- one owner: a telecaller OR a counselor, never both ---------------------------------------

test("giving a converted student to a counselor takes the telecaller off, and remembers who converted them", { skip }, async () => {
  const caller = await staff("telecaller", A);
  const counselor = await staff("counselor", A);
  const id = await lead({ branchId: A, telecallerId: caller });
  await pool.query(
    "UPDATE app_records SET data = data || '{\"entity_type\":\"student\",\"lead_status\":\"converted\"}'::jsonb WHERE table_name = 'student_leads' AND id::text = $1",
    [id],
  );

  const r = await call(h.patch, { actor: SUPER, params: { id }, body: { assigned_counselor_id: counselor } });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  const row = (await pool.query("SELECT data FROM app_records WHERE table_name = 'student_leads' AND id::text = $1", [id])).rows[0].data;
  assert.ok(row.assigned_counselor_id, "the counselor was not saved");
  assert.equal(row.assigned_telecaller_id, null, "the student still has a telecaller as well as a counselor");
  assert.equal(String(row.converted_by_telecaller_id), String(caller), "who converted the student was lost");
});

test("a branch Admin cannot create a lead with both a telecaller and a counselor; the Super Admin can", { skip }, async () => {
  const caller = await staff("telecaller", A);
  const counselor = await staff("counselor", A);
  const create = layerFor("/api/leads", "post");
  const r = await call(create, { actor: adminOf(A), body: { email: `one.owner.${seq}@x.test`, firstName: "One", telecallerId: caller, counselorId: counselor } });
  assert.equal(r.code, 400, JSON.stringify(r.body));
  assert.equal(r.body.code, "ONE_OWNER");
  const boss = await call(create, { actor: SUPER, body: { email: `one.owner.boss.${seq}@x.test`, firstName: "Two", phone:"9000000832", telecallerId: caller, counselorId: counselor } });
  assert.equal(boss.code, 200, JSON.stringify(boss.body));
  assert.equal(boss.body.assigned_telecaller_id, caller);
  assert.equal(boss.body.assigned_counselor_id, null);
  assert.equal(boss.body.pending_counselor.counselorId, counselor);
  assert.equal(await branchOf(boss.body.id), A);
});

const stored = async id => (await pool.query("SELECT data FROM app_records WHERE id=$1 AND table_name='student_leads'", [id])).rows[0].data;
const plan = (id, caller, counselor, actor = SUPER, extra = {}) => call(h.patch, {
  actor, params: { id }, body: { assigned_telecaller_id: caller, pendingCounselorId: counselor,
    expectedCallerId: null, expectedSelection: null, expectedBranchId: A, ...extra },
});
const directConvert = (id, actor = SUPER, body = {target_degree:"Masters"}) => call(layerFor("/api/leads/:id/convert", "post"), { actor, params: { id }, body });

// Both surfaces render in the staff portal. Count one delivery across them.
async function assignmentLinks(login, id, link) {
  return (await pool.query(`
    SELECT link FROM alert_queue WHERE user_id=$1 AND entity_id=$2 AND link=$3
      AND alert_type IN ('lead_assigned','lead_transferred')
    UNION ALL
    SELECT data->>'action_url' FROM app_records WHERE table_name='notifications'
      AND data->>'user_id'=$1 AND data->>'action_url'=$3
      AND data->>'title' IN ('Student assigned','Lead assigned','New lead assigned','WhatsApp lead assigned')`,
    [login, id, link])).rows.map(row => row.link);
}

for (const same of [true, false]) {
  test(`Super Admin preselection keeps caller eligible and activates ${same ? "the same" : "a different"} counselor once`, { skip }, async () => {
    const caller = await staff("counselor", A);
    const chosen = same ? caller : await staff("counselor", A);
    const admin = await staff("admin", A);
    const head = await staff("branch_head", A);
    const other = await staff("branch_head", B);
    const id = await lead();
    await pool.query("UPDATE app_records SET data=data || $2::jsonb WHERE id=$1", [id,
      JSON.stringify({ preferences:{target_degree:"Masters"}, preferred_countries: ["Canada"], field_of_interest: "Business" })]);
    const saved = await plan(id, caller, chosen);
    assert.equal(saved.code, 200, JSON.stringify(saved.body));
    assert.equal((await plan(id, caller, chosen)).code, 409);
    const before = await stored(id);
    assert.equal(before.assigned_telecaller_id, caller);
    assert.ok(!before.assigned_counselor_id);
    assert.equal(before.pending_counselor.selectedBy, SUPER.id);
    assert.deepEqual(await assignmentLinks(caller, id, "/leads"), ["/leads"]);
    const state = await call([lastFor("/api/state", "get")], { actor: SUPER });
    assert.ok(state.body.telecallers.some(t => t.id === caller && t.can_telecall));
    assert.ok(state.body.counselors.some(c => c.auth_user_id === caller && c.branch_ids.includes(A)));
    const convert = who => call([lastFor("/api/counselor/leads/:id/convert", "post")], {
      params: { id }, actor: { id: who, role: "counselor", scope: adminOf(A).scope },
    });
    if (!same) assert.equal((await convert(chosen)).code, 403);
    const results = await Promise.all([convert(caller), convert(caller)]);
    for (const result of results) assert.equal(result.code, 200, JSON.stringify(result.body));
    const after = await stored(id);
    assert.equal(after.assigned_counselor_id, chosen);
    assert.equal(after.assigned_telecaller_id, null);
    assert.equal(after.converted_by_telecaller_id, caller);
    assert.equal(after.pending_counselor, null);
    assert.equal(after.status, "assigned");
    assert.equal((await auditRows("lead.convert", id)).length, 1);
    assert.deepEqual(await assignmentLinks(chosen, id, "/students"), ["/students"]);
    const notes = (await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND data->>'action_url'=$1", [`/admin/students/${id}`])).rows.map(r => r.data);
    for (const user of [admin, head]) {
      const sent = notes.filter(n => n.user_id === user);
      assert.equal(sent.length, 1);
      assert.match(sent[0].title, /Super Admin exception/);
    }
    assert.ok(!notes.some(n => n.user_id === other));
  });
}

test("override is privileged and branch-safe, invalid selection falls back to manual assignment", { skip }, async () => {
  const id = await lead();
  const caller = await staff("telecaller", A);
  const selected = await staff("counselor", A);
  const wrong = await staff("counselor", B);
  assert.equal((await plan(id, caller, selected, adminOf(A))).code, 403);
  assert.equal((await directConvert(id, adminOf(A))).code, 403);
  assert.equal((await plan(id, caller, wrong)).code, 409);
  assert.equal((await plan(id, caller, caller)).code, 409);
  assert.ok(!(await stored(id)).pending_counselor);
  assert.equal((await plan(id, caller, selected)).code, 200);
  await pool.query("UPDATE user_roles SET is_active=false WHERE user_id=$1", [selected]);
  const result = await directConvert(id);
  assert.equal(result.code, 200, JSON.stringify(result.body));
  const after = await stored(id);
  assert.equal(after.assigned_counselor_id, null);
  assert.equal(after.status, "unassigned");
  assert.equal(after.counselor_override.outcome, "needs_assignment");
  assert.equal(after.converted_by_super_admin_id, SUPER.id);
  assert.equal(after.converted_by_telecaller_id, null);
  assert.equal((await directConvert(id)).code, 200);
  assert.equal((await auditRows("lead.direct_conversion", id)).length, 1);
});

test("competing Admin caller selection and Super Admin preselection have one winner", { skip }, async () => {
  const id = await lead();
  const first = await staff("counselor", A);
  const second = await staff("counselor", A);
  const [normal, override] = await Promise.all([
    call(h.patch, { actor: adminOf(A), params: { id }, body: {
      assigned_telecaller_id: first, expectedCallerId: null, expectedState: "lead",
    } }),
    plan(id, second, second),
  ]);
  assert.deepEqual([normal.code, override.code].sort(), [200, 409]);
  assert.equal(await telecallerOf(id), normal.code === 200 ? first : second);
});

for (const city of ["Hyderabad", "Vizag"]) {
  for (const same of [true, false]) {
    test(`${city}: regular assignment after counselor calling to ${same ? "same" : "different"} counselor`, { skip }, async () => {
      const [branchId, otherBranch] = city === "Hyderabad" ? [A, B] : [B, A];
      const id = await lead({ branchId });
      const caller = await staff("counselor", branchId);
      const recipient = same ? caller : await staff("counselor", branchId);
      const actor = adminOf(branchId);
      const patch = body => call(h.patch, { actor, params: { id }, body });
      const state = async () => (await call([lastFor("/api/state", "get")], { actor })).body;
      await pool.query("UPDATE app_records SET data=data || $2::jsonb WHERE id=$1", [id,
        JSON.stringify({ preferences:{target_degree:"Masters"}, preferred_countries: ["Canada"], field_of_interest: "Business" })]);
      assert.equal((await patch({ assigned_telecaller_id: caller, expectedCallerId: null, expectedState: "lead" })).code, 200);
      const outside = adminOf(otherBranch);
      const foreignState = (await call([lastFor("/api/state", "get")], { actor: outside })).body;
      assert.ok(!foreignState.leads.some(r => r.id === id));
      const callerState = await state();
      assert.equal(callerState.users.find(r => r.id === caller).role, "counselor");
      assert.equal(callerState.telecallers.filter(r => r.id === caller).length, 1);
      assert.deepEqual(await assignmentLinks(caller, id, "/leads"), ["/leads"]);
      const convert = () => call([lastFor("/api/counselor/leads/:id/convert", "post")], {
        params: { id }, actor: { id: caller, role: "counselor", scope: actor.scope },
      });
      assert.equal((await convert()).code, 200);
      assert.equal((await convert()).code, 200);
      assert.equal((await auditRows("lead.convert", id)).length, 1);
      const waiting = await state();
      assert.equal(waiting.leads.find(r => r.id === id).assigned_counselor_id, null);
      const options = waiting.counselors.filter(r => r.auth_user_id === caller);
      assert.equal(options.length, 1);
      assert.equal((await patch({ assigned_telecaller_id: caller, expectedState: "lead" })).code, 409);
      const selected = waiting.counselors.filter(r => r.auth_user_id === recipient);
      assert.equal(selected.length, 1);
      const decision = { expectedState: "student", expectedCounselorId: null, assigned_counselor_id: selected[0].id };
      const denied = await call(h.patch, { actor: outside, params: { id }, body: decision });
      assert.equal(denied.code, 403);
      assert.equal((await stored(id)).assigned_counselor_id, null);
      assert.equal((await patch(decision)).code, 200);
      assert.equal((await patch(decision)).code, 409);
      assert.equal((await stored(id)).assigned_counselor_id, recipient);
      assert.equal((await stored(id)).converted_by_telecaller_id, caller);
      assert.deepEqual(await assignmentLinks(recipient, id, "/students"), ["/students"]);
      if (!same) assert.deepEqual(await assignmentLinks(caller, id, "/students"), []);
    });
  }
}

test("canceling a preselection preserves the caller and invalidates stale direct conversion", { skip }, async () => {
  const id = await lead();
  const caller = await staff("counselor", A);
  const saved = await plan(id, caller, caller);
  const expected = { expectedCallerId: caller, expectedBranchId: A, expectedSelection: saved.body.lead.pending_counselor.selectedAt };
  assert.equal((await plan(id, caller, null, SUPER, expected)).code, 200);
  assert.equal(await telecallerOf(id), caller);
  assert.equal((await directConvert(id, SUPER, expected)).code, 409);
  assert.equal((await directConvert(id)).code, 200);
  const student = await stored(id);
  assert.equal(student.assigned_counselor_id, null);
  assert.equal(student.assigned_telecaller_id, null);
  assert.equal(student.converted_by_super_admin_id, SUPER.id);
});

test("asking for both owners on an existing student: refused for a branch Admin, kept for the Super Admin", { skip }, async () => {
  const caller = await staff("telecaller", A);
  const counselor = await staff("counselor", A);
  const id = await lead({ branchId: A, telecallerId: caller });
  await pool.query(
    "UPDATE app_records SET data = data || '{\"entity_type\":\"student\",\"lead_status\":\"converted\"}'::jsonb WHERE table_name = 'student_leads' AND id::text = $1",
    [id],
  );
  const body = { assigned_counselor_id: counselor, assigned_telecaller_id: caller };
  const admin = await call(h.patch, { actor: adminOf(A), params: { id }, body });
  assert.equal(admin.code, 409, JSON.stringify(admin.body));
  assert.equal(admin.body.code, "ONE_OWNER");
  const boss = await call(h.patch, { actor: SUPER, params: { id }, body });
  assert.equal(boss.code, 200, JSON.stringify(boss.body));
  assert.equal(await telecallerOf(id), String(caller), "the Super Admin's choice of two owners was overridden");
});

for (const role of ["telecaller", "counselor"]) {
  test(`${role} retains only personal calls after transfer, return and counseling handoff`, { skip }, async () => {
    const a = await staff(role, A);
    const b = await staff("counselor", A);
    const id = await lead();
    const actor = { id: a, role, scope: adminOf(A).scope };
    const patch = body => call(h.patch, { actor: adminOf(A), params: { id }, body });
    const assign = (from, to) => patch({ assigned_telecaller_id: to, expectedCallerId: from,
      expectedState: "lead", transferReason: "Leave (confidential details)" });
    const contact = (who, note) => call([lastFor(`/api/${who.role}/leads/:id/contact`, "post")],
      { actor: who, params: { id }, body: { outcome: "other", note } });
    const router = role === "telecaller" ? core : (await import("../server/routes/counselor.mjs")).default;
    const read = async (scope = actor.scope) => {
      const handler = router.stack.find(l => l.route?.path === `/api/${role}/state`).route.stack.at(-1).handle;
      const res = await call([handler], { actor: { ...actor, scope } });
      assert.equal(res.code, 200, JSON.stringify(res.body).slice(0,200));
      return res.body;
    };
    assert.equal((await assign(null, a)).code, 200);
    assert.equal((await contact(actor, " ")).code, 400);
    assert.equal((await contact(actor, "original work")).code, 200);
    assert.equal((await assign(a, b)).code, 200);
    assert.equal((await assign(a, b)).code, 409);
    assert.equal((await contact(actor, "old link")).code, 403);
    assert.equal((await contact({ ...actor, id: b, role: "counselor" }, "later private note")).code, 200);
    const managerEvents = async branch => (await call([lastFor("/api/state", "get")], { actor: adminOf(branch) })).body.assignmentActivity;
    const moved = (await managerEvents(A)).filter(e => e.entity_id === id && e.from === a && e.to === b);
    assert.equal(moved.length, 1);
    assert.equal(moved[0].actor_role, "admin");
    assert.equal((await managerEvents(B)).some(e => e.entity_id === id), false);
    const old = await read();
    assert.ok(!old.leads.some(l => l.id === id));
    assert.ok(!JSON.stringify(old).includes("later private note"));
    assert.ok(!JSON.stringify(old).includes("confidential details"));
    assert.equal(old.callingHistory.filter(e => e.reason === "Leave or absent").length, 1);
    assert.equal(old.notifications.filter(n => n.title === "Work transferred").length, 1);
    assert.equal((await read(adminOf(B).scope)).callingHistory.length, 0);
    assert.equal((await assign(b, a)).code, 200);
    assert.deepEqual((await read()).callingHistory.filter(e => e.kind === "Call").map(e => e.note), ["original work"]);
    await pool.query("UPDATE app_records SET data=data || $2::jsonb WHERE id=$1", [id,
      JSON.stringify({ preferences:{target_degree:"Masters"}, preferred_countries: ["Canada"], field_of_interest: "Business" })]);
    const convert = () => call([lastFor(`/api/${role}/leads/:id/convert`, "post")], { actor, params: { id } });
    assert.equal((await convert()).code, 200);
    assert.equal((await convert()).code, 200);
    assert.equal((await patch({ assigned_counselor_id: b, expectedState: "student", expectedCounselorId: null })).code, 200);
    await pool.query("UPDATE app_records SET data=data || $2::jsonb WHERE id=$1", [id, JSON.stringify({ notes: "counseling secret" })]);
    const final = await read();
    if (role === "telecaller") {
      const student = final.leads.find(row => row.id === id);
      assert.equal(student.first_name + " " + student.last_name, "QA Authz");
      assert.equal(student.email, "");
      assert.equal(student.phone, "");
      assert.ok(!(await read(adminOf(B).scope)).leads.some(row=>row.id===id));
    }
    assert.ok(!JSON.stringify(final).includes("counseling secret"));
    assert.equal(final.callingHistory.filter(e => e.kind === "Converted").length, 1);
    assert.equal(final.callingHistory.filter(e => e.reason === "Counseling handoff").length, 1);
    await pool.query("UPDATE user_roles SET is_active=false WHERE user_id=$1", [a]);
    assert.equal((await read()).callingHistory.length, 0);
  });
}

test("bulk calling reassignment groups both bells and retry sends nothing", { skip }, async () => {
  const previous = await staff("telecaller", A);
  const next = await staff("counselor", A);
  const ids = [await lead({ telecallerId: previous }), await lead({ telecallerId: previous })];
  const assign = () => call(layerFor("/api/leads/bulk-assign-telecaller", "post"), {
    actor: adminOf(A), body: { ids: [...ids, ids[0]], telecallerId: next },
  });
  assert.equal((await assign()).body.count, 2);
  assert.equal((await assign()).body.count, 0);
  const notes = (await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND data->>'user_id'=ANY($1::text[])", [[previous, next]])).rows.map(r => r.data);
  assert.equal(notes.filter(n => n.user_id === next && n.action_url === "/leads").length, 1);
  assert.equal(notes.filter(n => n.user_id === previous && n.action_url === "/queue").length, 1);
  assert.equal(notes.length, 2);
});

for(const role of ["telecaller","counselor","super_admin"]){
 test("HIST conversion and reassignment preserve credit and read-only history for "+role,{skip},async()=>{
  const branch=role==="counselor"?B:A;
  const login=await staff(role==="super_admin"?"telecaller":role,branch);
  const caller={id:login,role:role==="super_admin"?"telecaller":role,scope:adminOf(branch).scope};
  const first=await staff("counselor",branch),next=await staff("counselor",branch);
  const id=await lead({branchId:branch,telecallerId:login});
  const run=(path,method,actor,body={})=>call([lastFor(path,method)],{actor,params:{id},body});
  const view=actor=>run("/api/lead-activity/:id","get",actor);
  const manager=adminOf(branch);
  const patch=body=>call(h.patch,{actor:manager,params:{id},body});
  await jsonUpsert("student_leads",{id,preferences:{target_degree:"Masters"},preferred_countries:["UK"],field_of_interest:"Business"},{branchId:branch});
  const contact="/api/"+caller.role+"/leads/:id/contact";
  assert.equal((await run(contact,"post",caller,{outcome:"other",note:"Booked call",lead_status:"hot",next_follow_up_date:"2030-01-01"})).code,200);
  const notice=randomUUID(),other=randomUUID();
  await jsonUpsert("notifications",{id:notice,user_id:login,lead_id:id,is_read:false,action_url:"/leads"});
  await jsonUpsert("notifications",{id:other,user_id:login,lead_id:id+"2",is_read:false,action_url:"/leads"});
  await pool.query("INSERT INTO alert_queue(user_id,entity_type,entity_id,alert_type,title,snoozed_to) VALUES ($1,'student_leads',$2,'hot_lead_update','Hot lead',now()+interval '1 hour'),($1,'staff_reminder',$2||':test','call_due','Call',null)",[login,id]);
  const converted=role==="super_admin"?await directConvert(id):await run("/api/"+role+"/leads/:id/convert","post",caller);
  assert.equal(converted.code,200,JSON.stringify(converted.body));
  const assign=async target=>{
   const r=await patch({assigned_counselor_id:target,expectedState:"student",expectedCounselorId:(await stored(id)).assigned_counselor_id||null,transferReason:"Leave"});
   assert.equal(r.code,200,JSON.stringify(r.body));
  };
  assert.equal((await pool.query("SELECT id FROM alert_queue WHERE read_at IS NULL AND entity_id IN ($1,$1||':test') AND alert_type IN ('hot_lead_update','call_due')",[id])).rowCount,0);
  const readFlag=async key=>(await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND id=$1",[key])).rows[0].data.is_read;
  assert.equal(await readFlag(notice),true);
  assert.equal(await readFlag(other),false);
  await assign(first);
  const chatNotice=randomUUID();
  await jsonUpsert("notifications",{id:chatNotice,user_id:first,additional_data:{lead_id:id},action_url:"/counselor/chat",is_read:false});
  await assign(next);
  assert.equal(await readFlag(chatNotice),true);
  const {convertedByMe}=await import("../server/lib/callingHistory.mjs");
  assert.deepEqual((await convertedByMe({user:caller,scope:caller.scope})).map(row=>row.id),role==="super_admin"?[]:[id]);
  assert.deepEqual(await convertedByMe({user:caller,scope:adminOf(branch===A?B:A).scope}),[]);
  assert.deepEqual(await convertedByMe({user:{id:next},scope:caller.scope}),[]);
  const thread=randomUUID();
  await jsonUpsert("case_conversations",{id:thread,lead_id:id});
  await jsonUpsert("case_messages",{id:randomUUID(),conversation_id:thread,sender_id:next,sender_role:"counselor",body:"Welcome"});
  await jsonUpsert("documents",{id:randomUUID(),user_id:id,document_type:"Passport",status:"uploaded"},{branchId:branch});
  const owner={...caller,id:next,role:"counselor"};
  const whole=await view(owner);
  assert.equal(whole.code,200,JSON.stringify(whole.body));
  const events=whole.body.events;
  for(const kind of ["conversion","call","outcome","note","follow-up","message","document","counselor assigned","transfer","status"])
    assert.ok(events.some(e=>e.kind===kind),kind);
  const calls=events.filter(e=>e.kind==="call");
  assert.equal(calls.length,1);
  assert.equal(calls[0].actor_id,login);
  assert.equal(calls[0].actor_role,caller.role);
  assert.match(calls[0].actor_name,/^A /);
  assert.equal(events.find(e=>e.kind==="conversion").actor_id,role==="super_admin"?SUPER.id:login);
  const former=await view(caller);
  assert.equal(former.body.former,true);
  assert.ok(former.body.events.every(e=>e.actor_id===login));
  assert.deepEqual(former.body.chat,[],"the student conversation is not sent to a former owner");
  assert.deepEqual(Object.keys(former.body.profile).sort(),["name","stage"]);
  assert.equal(whole.body.chat[0].message,"Welcome");
  const cases=(await import("../server/routes/cases.mjs")).default;
  const send=cases.stack.find(l=>l.route?.path==="/api/case/lead/:leadId/messages"&&l.route.methods.post).route.stack.at(-1).handle;
  const denied=await call([send],{actor:caller,params:{leadId:id},body:{message:"denied"}});
  assert.ok([403,404].includes(denied.code));
  assert.equal((await view(owner)).body.chat.length,1);
  assert.equal((await view({...owner,id:first})).code,404);
  assert.equal((await view(adminOf(branch===A?B:A))).code,404);
  assert.equal((await run(contact,"post",caller,{outcome:"other",note:"late edit"})).code,403);
  const state=(await call([lastFor("/api/state","get")],{actor:manager})).body;
  const student=state.leads.find(l=>l.id===id);
  assert.equal(student.caseMessages.length,1);
  assert.equal(student.activity.filter(e=>e.kind==="call"&&e.actor_id===login).length,1);
  assert.equal(student.activity.filter(e=>e.kind==="call"&&e.actor_id===next).length,0);
  if(role!=="super_admin")assert.equal(student.convertedByName,calls[0].actor_name);
 });
}

test("HIST backfill keeps unknown notes separate, deduplicates receipts and rolls back failed writes",{skip},async()=>{
 const db=await pool.connect();
 try{
  await db.query("BEGIN");
  const oldSchema="hist_"+randomBytes(6).toString("hex");
  await db.query("CREATE SCHEMA "+oldSchema);
  for(const table of ["app_records","student_leads","audit_log","auth_users","user_roles","counselor_users","student_checklists"])
    await db.query("CREATE TABLE "+oldSchema+"."+table+" AS TABLE "+table+" WITH NO DATA");
  await db.query("SET LOCAL search_path="+oldSchema);
  await db.query("INSERT INTO auth_users(id,user_metadata) VALUES('user-123',$1)",[{first_name:"Telecaller1"}]);
  await db.query("INSERT INTO user_roles(user_id,role) VALUES('user-123','telecaller')");
  const insert=(key,table,data)=>db.query("INSERT INTO app_records(id,table_name,data,created_at) VALUES($1,$2,$3,now())",[key,table,data]);
  await insert("lead-1","student_leads",{entity_type:"student",converted_by_telecaller_id:"user-123",notes:"[2026-01-02] other — original\nUndated note"});
  await insert("history-1","calling_history",{leadId:"lead-1",login:"user-123",kind:"Call",outcome:"other",note:"original",at:"2026-01-02T12:00:00Z"});
  await insert("history-2","calling_history",{leadId:"lead-1",login:"user-123",kind:"Converted"});
  await db.query("INSERT INTO audit_log(id,entity,entity_id,actor_id,actor_role,action,created_at,detail) VALUES(1,'student_leads','lead-1','user-123','telecaller','lead.convert',now(),'{}')");
  const {readFile}=await import("node:fs/promises");
  await db.query(await readFile(new globalThis.URL("../server/migrations/022_lead_activity.sql",import.meta.url),"utf8"));
  await insert("thread","case_conversations",{lead_id:"lead-1"});
  for(const [key,sender,at] of [["before","user-123","2026-01-02"],["after","user-123","2099-01-01"],["other","other","2026-01-02"]])
    await insert(key,"case_messages",{sender_role:"counselor",sender_id:sender,conversation_id:"thread",sent_at:at});
  await db.query(await readFile(new globalThis.URL("../server/migrations/023_case_acting_role.sql",import.meta.url),"utf8"));
  assert.deepEqual((await db.query("SELECT id FROM app_records WHERE table_name='case_messages' AND data->>'sender_role'='telecaller'")).rows,[{id:"before"}]);
  await db.query("UPDATE auth_users SET user_metadata='{}'");
  const {rows}=await db.query("SELECT * FROM lead_activity");
  assert.equal(rows.filter(r=>r.kind==="conversion").length,1);
  assert.equal(rows.filter(r=>r.kind==="note").length,2);
  assert.equal(rows.find(r=>r.kind==="call").actor_name,"Telecaller1");
  assert.equal(rows.find(r=>r.detail.text==="Undated note").actor_id,null);
  await db.query("SAVEPOINT example");
  await db.query("UPDATE app_records SET data=data||'{\"lead_status\":\"warm\"}' WHERE id='lead-1'");
  assert.equal((await db.query("SELECT * FROM lead_activity WHERE kind='status'")).rowCount,1);
  await db.query("ROLLBACK TO example");
  assert.equal((await db.query("SELECT * FROM lead_activity WHERE kind='status'")).rowCount,0);
 }finally{await db.query("ROLLBACK");db.release();}
});

for (const office of ["Hyderabad","Vizag"]) test("HIST10-11 "+office+" acting role, retry, handoff and profile count",{skip},async()=>{
 const branch=office==="Hyderabad"?A:B;
 const idUser=await staff("counselor",branch);
 const actor={id:idUser,role:"counselor",scope:adminOf(branch).scope};
 const id=await lead({branchId:branch,telecallerId:idUser});
 const cases=(await import("../server/routes/cases.mjs")).default;
 const counselor=(await import("../server/routes/counselor.mjs")).default;
 const handler=(router,path,method)=>router.stack.find(l=>l.route?.path===path&&l.route.methods[method]).route.stack.at(-1).handle;
 const send=handler(cases,"/api/case/lead/:leadId/messages","post");
 const post=(key,who=actor)=>call([send],{actor:who,params:{leadId:id},body:{message:"Case update",client_message_id:key}});
 const key=randomUUID();
 const initial=await post(key);
 assert.equal(initial.code,200,JSON.stringify(initial.body));
 assert.equal(initial.body.message.sender_role,"telecaller");
 assert.equal((await post(key)).body.message.id,initial.body.message.id);
 const thread=initial.body.message.conversation_id;
 const log=await pool.query("SELECT actor_role FROM lead_activity WHERE lead_id=$1 AND kind='message'",[id]);
 assert.deepEqual(log.rows,[{actor_role:"telecaller"}]);
 await jsonUpsert("student_leads",{id,entity_type:"student",lead_status:"converted",assigned_counselor_id:idUser,assigned_telecaller_id:null},{branchId:branch});
 assert.equal((await post(key)).body.message.id,initial.body.message.id);
 assert.equal((await post(randomUUID())).body.message.sender_role,"counselor");
 for(let n=0;n<27;n++) await jsonUpsert("case_messages",{id:randomUUID(),conversation_id:thread,sender_role:"student",body:"QA"});
 await jsonUpsert("case_messages",{id:randomUUID(),conversation_id:thread,kind:"internal",sender_role:"admin",body:"Excluded"});
 await jsonUpsert("case_messages",{id:randomUUID(),conversation_id:thread,callback_status:"merged",sender_role:"student",body:"call me"});
 const state=await call([handler(counselor,"/api/counselor/state","get")],{actor});
 assert.equal(state.code,200,JSON.stringify(state.body?.error));
 assert.equal(state.body.leads.find(l=>l.id===id)?.case_message_count,29);
 const admin=(await call([lastFor("/api/state","get")],{actor:adminOf(branch)})).body;
 assert.equal(admin.leads.find(l=>l.id===id).caseMessages.length,29);
 await pool.query(`INSERT INTO lead_activity(lead_id,branch_id,kind,actor_id,actor_name,actor_role,occurred_at,detail)
   VALUES ($1,$2,'transfer','qa','QA','super_admin',now(),$3)`,[id,branch,{field:"branch",from:randomUUID(),to:branch}]);
 const timeline=(await call([lastFor("/api/lead-activity/:id","get")],{actor,params:{id}})).body;
 const move=timeline.events.find(e=>e.detail.field==="branch" && e.actor_name==="QA");
 assert.equal(move.detail.toName,(await pool.query("SELECT name FROM branches WHERE id=$1",[branch])).rows[0].name);
 assert.equal(move.detail.fromName,"Former branch");
 assert.equal(timeline.chat.length,29);
 assert.equal(timeline.chat.find(m=>m.id===initial.body.message.id).sender_role,"telecaller");
 assert.equal((await post(randomUUID(),{...actor,scope:adminOf(branch===A?B:A).scope})).code,404);
 const uid=randomUUID();
 await jsonUpsert("student_leads",{id,user_id:uid,whatsapp_verified:true,whatsapp_number:branch===A?"919000000001":"919000000002"},{branchId:branch});
 await jsonUpsert("case_conversations",{id:thread,student_user_id:uid,flow_version:2,intake_complete:true});
 const student=await call([handler(cases,"/api/case/me","get")],{actor:{id:uid,role:"student"}});
 assert.equal(student.code,200,JSON.stringify(student.body?.error));
 assert.equal(student.body.messages.find(m=>m.id===initial.body.message.id)?.sender_role,"telecaller");
 assert.ok(!student.body.messages.some(m=>m.body==="Excluded"||m.callback_status==="merged"));
 const inbox=await call([handler(cases,"/api/case/lead/:leadId","get")],{actor,params:{leadId:id}});
 assert.equal(inbox.body.messages.find(m=>m.id===initial.body.message.id)?.sender_role,"telecaller");
 assert.equal(inbox.body.messages.length,student.body.messages.length);
 const summary=await call([handler(counselor,"/api/counselor/state","get")],{actor});
 assert.equal(summary.body.leads.find(l=>l.id===id).case_message_count,inbox.body.messages.length);
 const view=handler(cases,"/api/case/lead/:leadId","get");
 for(const role of ["super_admin","admin","branch_head","partner","accountant","telecaller"]){
   const response=await call([view],{actor:{...adminOf(branch),role},params:{leadId:id}});
   if(["partner","accountant","telecaller"].includes(role)) assert.equal(response.code,404);
   else assert.equal(response.body.messages.find(m=>m.id===initial.body.message.id)?.sender_role,"telecaller");
 }
 const tc=await staff("telecaller",branch);
 const other=await lead({branchId:branch,telecallerId:tc});
 const sent=await call([send],{actor:{id:tc,role:"telecaller",scope:actor.scope},params:{leadId:other},body:{message:"Hello"}});
 assert.equal(sent.body.message.sender_role,"telecaller");
});

test("JOURNEY-1 staff directories respect branch, combined access and Super Admin",{skip},async()=>{
 const a=await staff("counselor",A), b=await staff("counselor",B);
 const ta=await staff("telecaller",A), tb=await staff("telecaller",B);
 for(const [actor,expected] of [[adminOf(A),[a,ta]],[{...adminOf(B),role:"branch_head"},[b,tb]],
   [{...adminOf(A),scope:{allBranches:false,branchIds:[A,B]}},[a,b,ta,tb]],[SUPER,[a,b,ta,tb]]]){
   const result=await call([lastFor("/api/state","get")],{actor});
   assert.equal(result.code,200);
   for(const id of [a,b,ta,tb]){
     assert.equal(result.body.users.some(row=>row.id===id),expected.includes(id));
     assert.equal(result.body.telecallers.some(row=>row.id===id),expected.includes(id));
     if(id===a||id===b) assert.equal(result.body.counselors.some(row=>row.auth_user_id===id),expected.includes(id));
   }
 }
});
