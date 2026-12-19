// A person created as a telecaller and later made a counselor keeps a login id like "user-<uuid>".
// The counselor screens used to query UUID-only columns with it, which failed and left the whole
// counselor portal unable to load. After the same person called, converted and was given the student,
// the student must show in their portal.
//
//   TEST_DATABASE_URL="postgresql://user:pass@localhost:5432/anydb" npm test

import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `pc_${randomBytes(4).toString("hex")}`;
let pool, core, counselor, B1;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  await (await import("../server/lib/migrate.mjs")).migrate();
  core = (await import("../server/routes/core.mjs")).default;
  counselor = (await import("../server/routes/counselor.mjs")).default;
  B1 = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
}
test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

const handler = (router, path, method) => router.stack.find((l) => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
async function run(h, { body = {}, params = {}, actor }) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await h({ body, headers: {}, ip: `t-${Math.random()}`, params, query: {}, user: { id: actor.id, role: actor.role, email: actor.email }, scope: actor.scope }, res);
  return res;
}
const SUPER = { id: "boss", role: "super_admin", email: "boss@x.test", scope: { allBranches: true, branchIds: [] } };

test("a telecaller made a counselor can open the portal and sees the student they converted once an admin assigns it", { skip }, async () => {
  const created = await run(handler(core, "/api/users", "post"), { actor: SUPER, body: { email: "promo@x.test", password: "secret12", phone: "9000000002", firstName: "Pro", lastName: "Moted", role: "telecaller", branchId: B1 } });
  assert.equal(created.code, 200, JSON.stringify(created.body));
  const C = created.body.id;
  assert.match(C, /^user-/, "the setup should reproduce a non-UUID login id");

  const promoted = await run(handler(core, "/api/users/:id/role", "put"), { actor: SUPER, params: { id: C }, body: { role: "counselor", branchId: B1 } });
  assert.equal(promoted.code, 200, JSON.stringify(promoted.body));

  const leadId = "lead-promo";
  const data = { id: leadId, user_id: "stu-promo", first_name: "Test", last_name: "Student", email: "stu@x.test", phone: "9000000001", preferences:{target_degree:"Masters"}, preferred_countries: ["UK"], field_of_interest: "AI", entity_type: "lead", lead_status: "new", assigned_telecaller_id: C, branch_id: B1 };
  await pool.query("INSERT INTO app_records (id, table_name, data, branch_id) VALUES ($1, 'student_leads', $2::jsonb, $3)", [leadId, JSON.stringify(data), B1]);

  const me = { id: C, role: "counselor", email: "promo@x.test", scope: { allBranches: false, branchIds: [B1] } };
  const edit = await run(handler(counselor, "/api/counselor/profile", "put"), { actor: me, body: { firstName: "New" } });
  assert.equal(edit.code, 200, JSON.stringify(edit.body));
  const profile = await run(handler(counselor, "/api/counselor/me", "get"), { actor: me });
  assert.equal(profile.body.user.id, C);
  assert.equal(profile.body.user.firstName, "New");
  assert.equal(profile.body.user.phone, "9000000002");
  const converted = await run(handler(core, "/api/counselor/leads/:id/convert", "post"), { actor: me, params: { id: leadId } });
  assert.equal(converted.code, 200, JSON.stringify(converted.body));
  const assigned = await run(handler(core, "/api/leads/:id", "patch"), { actor: SUPER, params: { id: leadId }, body: { assigned_counselor_id: C } });
  assert.equal(assigned.code, 200, JSON.stringify(assigned.body));

  const state = await run(handler(counselor, "/api/counselor/state", "get"), { actor: me });
  assert.equal(state.code, 200, JSON.stringify(state.body));
  const mine = state.body.leads.find((l) => l.id === leadId);
  assert.ok(mine, "the converted student is missing from the counselor's portal");
  assert.equal(mine.entity_type, "student");
  assert.equal(mine.assigned_counselor_id, C);
});

test("Admin shows the role the person signs in with, even when an old counselor profile exists for them", { skip }, async () => {
  const created = await run(handler(core, "/api/users", "post"), { actor: SUPER, body: { email: "stale@x.test", password: "secret12", firstName: "Stale", lastName: "Profile", role: "telecaller", branchId: B1 } });
  assert.equal(created.code, 200, JSON.stringify(created.body));
  const id = created.body.id;
  // An old counselor profile for the same email, as left behind by earlier syncs.
  await pool.query("INSERT INTO counselor_users (email, first_name, last_name, password_hash) VALUES ($1,'Stale','Profile','x')", ["stale@x.test"]);

  const state = await run(handler(core, "/api/state", "get"), { actor: SUPER });
  assert.equal(state.code, 200, JSON.stringify(state.body));
  const shown = state.body.users.find((u) => u.id === id);
  assert.ok(shown, "the person is missing from the staff list");
  assert.equal(shown.role, "telecaller", "Admin shows a different role than the one the person signs in with");
  assert.ok(!(state.body.counselors || []).some((c) => String(c.email).toLowerCase() === "stale@x.test"), "a telecaller is offered as a counselor to assign");
});
