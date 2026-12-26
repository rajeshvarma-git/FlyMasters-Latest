// Managers correcting names and phone numbers: real handlers, real PostgreSQL, throwaway schema.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `tcontact_${randomBytes(4).toString("hex")}`;
let pool, createAccount, router, numberOnFile, B1, B2;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  await (await import("../server/lib/migrate.mjs")).migrate();
  ({ createAccount } = await import("../server/lib/accountWrites.mjs"));
  ({ numberOnFile } = await import("../server/lib/loginMfa.mjs"));
  router = (await import("../server/routes/contactDetails.mjs")).default;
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

let seq = 9000000000;
const mobile = () => `+91${++seq}`;
const SUPER = { id: "boss", role: "super_admin", scope: { allBranches: true, branchIds: [] } };
const as = (role, ...ids) => ({ id: `${role}-1`, role, scope: { allBranches: false, branchIds: ids } });

async function call(method, path, actor, id, body) {
  const handler = router.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
  const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ body, params: { id }, headers: {}, ip: "t", user: { id: actor.id, role: actor.role }, scope: actor.scope }, res);
  return res;
}
const editStaff = (actor, id, body) => call("put", "/api/users/:id/profile", actor, id, body);
const editLead = (actor, id, body) => call("patch", "/api/leads/:id/contact", actor, id, body);

async function staff(role, branches, phone = mobile()) {
  const id = role === "counselor" ? randomUUID() : `user-${randomUUID()}`;
  const email = `${id}@x.test`;
  await createAccount(pool, { id, email, passwordHash: "x", metadata: { first_name: "QA", last_name: "Staff", phone }, role, branchIds: branches });
  await pool.query("INSERT INTO app_records (id, table_name, data) VALUES ($1,'profiles',$2)",
    [`profile-${id}`, JSON.stringify({ user_id: id, first_name: "QA", last_name: "Staff", phone, country: "India" })]);
  if (role === "counselor") {
    await pool.query("INSERT INTO counselor_users (id,email,password_hash,first_name,last_name,phone,bio,specializations) VALUES ($1,$2,'x','QA','Staff',$3,'old bio',$4)",
      [id, email, phone, ["UK"]]);
    await pool.query("INSERT INTO app_records (id, table_name, data, branch_id) VALUES ($1,'counselors',$2,$3)",
      [`counselor-${id}`, JSON.stringify({ user_id: id, is_active: true, specializations: ["UK"] }), branches[0]]);
  }
  return { id, phone };
}
const facts = async (id) => ({
  login: (await pool.query("SELECT * FROM auth_users WHERE id=$1", [id])).rows[0],
  profile: (await pool.query("SELECT data FROM app_records WHERE table_name='profiles' AND data->>'user_id'=$1", [id])).rows[0]?.data,
  portal: (await pool.query("SELECT * FROM counselor_users WHERE id::text=$1", [id])).rows[0],
  audit: (await pool.query("SELECT detail FROM audit_log WHERE action='user.profile_update' AND entity_id=$1", [id])).rows,
});

test("a counselor's phone and profile change everywhere they are stored", { skip }, async () => {
  const c = await staff("counselor", [B1]);
  await pool.query("INSERT INTO app_records (id, table_name, data) VALUES ($1,'login_challenges',$2)", [randomUUID(), JSON.stringify({ user_id: c.id })]);
  const next = mobile();
  const res = await editStaff(SUPER, c.id, { firstName: "Asha", lastName: "Rao", phone: next.slice(3), bio: "new bio", specializations: ["Canada", "UK"] });
  assert.equal(res.code, 200, JSON.stringify(res.body));
  const f = await facts(c.id);
  assert.equal(f.login.normalized_phone, next);
  assert.equal(f.login.user_metadata.phone, next);
  assert.equal(f.profile.phone, next);
  assert.equal(f.profile.country, "India", "other profile fields are kept");
  assert.deepEqual([f.portal.phone, f.portal.first_name, f.portal.bio, f.portal.specializations], [next, "Asha", "new bio", ["Canada", "UK"]]);
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='login_challenges' AND data->>'user_id'=$1", [c.id])).rowCount, 0);
  assert.equal((await pool.query("SELECT branch_id FROM app_records WHERE id=$1", [`counselor-${c.id}`])).rows[0].branch_id, B1);
  assert.equal(f.audit.length, 1);
  assert.ok(!JSON.stringify(f.audit).includes(next), "the full number is not written to the log");
  assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1", [c.id])).rowCount, 1);
});

test("the sign-in code goes to the new number even when an older WhatsApp field exists", { skip }, async () => {
  const t = await staff("telecaller", [B1]);
  await pool.query("UPDATE app_records SET data=data||jsonb_build_object('whatsapp_number',$2::text) WHERE id=$1", [`profile-${t.id}`, t.phone]);
  const next = mobile();
  assert.equal((await editStaff(as("admin", B1), t.id, { phone: next })).code, 200);
  assert.equal(await numberOnFile(pool, t.id), next.slice(1));
});

test("Admin and Branch Head edit ordinary staff of their own branches only", { skip }, async () => {
  const own = await staff("telecaller", [B1]);
  const other = await staff("counselor", [B2]);
  const both = await staff("counselor", [B1, B2]);
  const boss = await staff("branch_head", [B1]);
  const nowhere = await staff("telecaller", [B1]);
  await pool.query("DELETE FROM user_branches WHERE user_id=$1", [nowhere.id]);
  await pool.query("UPDATE user_roles SET branch_id=NULL WHERE user_id=$1", [nowhere.id]);
  for (const role of ["admin", "branch_head"]) {
    const actor = as(role, B1);
    assert.equal((await editStaff(actor, own.id, { firstName: `By ${role}` })).code, 200, role);
    for (const person of [other, both, boss]) assert.equal((await editStaff(actor, person.id, { phone: mobile() })).code, 403, role);
  }
  assert.equal((await editStaff(as("branch_head", B1), nowhere.id, { firstName: "X" })).code, 403);
  for (const person of [other, both, boss]) assert.equal((await facts(person.id)).login.normalized_phone, person.phone, "a refused edit writes nothing");
  assert.equal((await editStaff(SUPER, boss.id, { phone: mobile() })).code, 200);
  for (const role of ["counselor", "telecaller", "accountant"]) assert.equal((await editStaff(as(role, B1), own.id, { firstName: "X" })).code, 403);
});

test("nobody but a Super Admin changes their own phone this way", { skip }, async () => {
  const head = await staff("branch_head", [B1]);
  assert.equal((await editStaff({ ...as("branch_head", B1), id: head.id }, head.id, { phone: mobile() })).code, 403);
});

test("bad, taken and unreachable numbers are refused and nothing is saved", { skip }, async () => {
  const a = await staff("telecaller", [B1]);
  const b = await staff("telecaller", [B1]);
  const student = `user-${randomUUID()}`;
  await createAccount(pool, { id: student, email: `${student}@x.test`, passwordHash: "x", metadata: { phone: mobile() }, role: "student", branchIds: [] });
  assert.equal((await editStaff(SUPER, a.id, { phone: "12345" })).code, 400);
  assert.equal((await editStaff(SUPER, a.id, { phone: "" })).code, 400);
  assert.equal((await editStaff(SUPER, a.id, { email: "x@x.test" })).code, 400);
  assert.equal((await editStaff(SUPER, a.id, { bio: "x" })).code, 400);
  assert.equal((await editStaff(SUPER, "missing", { firstName: "x" })).code, 404);
  const taken = await editStaff(SUPER, a.id, { firstName: "Changed", phone: b.phone });
  assert.equal(taken.code, 409);
  assert.match(taken.body.error, /another login/);
  assert.equal((await editStaff(SUPER, student, { phone: mobile() })).code, 409, "a student verifies their own number");
  await pool.query("INSERT INTO app_records (id, table_name, data) SELECT 'switch:login_code_staff', $1, '{\"key\":\"login_code_staff\",\"value\":true}'", [
    (await import("node:fs")).readFileSync("server/lib/switches.mjs", "utf8").match(/const TABLE = "(\w+)"/)[1]]);
  assert.equal((await editStaff(SUPER, a.id, { phone: "+14155550123" })).code, 409);
  await pool.query("DELETE FROM app_records WHERE id='switch:login_code_staff'");
  const f = await facts(a.id);
  assert.deepEqual([f.login.normalized_phone, f.profile.phone, f.profile.first_name, f.audit.length], [a.phone, a.phone, "QA", 0]);
});

async function lead(branch, data = {}) {
  const id = randomUUID();
  const row = { first_name: "QA", last_name: "Lead", email: `${id}@x.test`, phone: mobile(), entity_type: "lead", lead_status: "warm", lead_source: "telecaller_manual", ...data };
  await pool.query("INSERT INTO app_records (id, table_name, data, branch_id) VALUES ($1,'student_leads',$2,$3)", [id, JSON.stringify(row), branch]);
  await pool.query("INSERT INTO student_leads (id, email, phone, first_name, last_name) VALUES ($1,$2,$3,'QA','Lead')", [id, row.email, row.phone]);
  return { id, ...row };
}
const leadRow = async (id) => (await pool.query("SELECT data FROM app_records WHERE id=$1", [id])).rows[0].data;

test("a manager corrects a lead's number before the person signs up", { skip }, async () => {
  for (const data of [{}, { entity_type: "student", lead_status: "converted" }]) {
    const l = await lead(B1, { ...data, whatsapp_number: "+919999999999" });
    const next = mobile();
    assert.equal((await editLead(as("branch_head", B1), l.id, { phone: next.slice(3) })).code, 200);
    const saved = await leadRow(l.id);
    assert.deepEqual([saved.phone, saved.whatsapp_number, saved.email, saved.first_name], [next, next, l.email, "QA"]);
    assert.equal((await pool.query("SELECT phone FROM student_leads WHERE id=$1", [l.id])).rows[0].phone, next);
  }
});

test("a lead edit is refused outside the branch, for a duplicate, a login or their own WhatsApp number", { skip }, async () => {
  const l = await lead(B1);
  const other = await lead(B2);
  const login = await staff("telecaller", [B1]);
  assert.equal((await editLead(as("branch_head", B2), l.id, { phone: mobile() })).code, 403);
  assert.equal((await editLead(as("admin", B1), l.id, { phone: other.phone })).code, 409);
  assert.equal((await editLead(SUPER, l.id, { phone: "abc" })).code, 400);
  assert.equal((await editLead(SUPER, l.id, { lead_status: "converted" })).code, 400);
  assert.equal((await editLead(SUPER, randomUUID(), { phone: mobile() })).code, 404);
  assert.equal((await editLead(SUPER, (await lead(B1, { user_id: login.id })).id, { phone: mobile() })).code, 409);
  assert.equal((await editLead(SUPER, (await lead(B1, { whatsapp_verified: true })).id, { phone: mobile() })).code, 409);
  assert.equal((await editLead(SUPER, (await lead(B1, { lead_source: "whatsapp" })).id, { phone: mobile() })).code, 409);
  assert.equal((await leadRow(l.id)).phone, l.phone);
});
