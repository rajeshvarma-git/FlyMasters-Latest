// Counselor who also telecalls, and students an admin creates by hand.
//   TEST_DATABASE_URL="postgresql://user:pass@localhost:5432/anydb" npm test

import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `cc_${randomBytes(4).toString("hex")}`;
let pool, core, B1;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  await (await import("../server/lib/migrate.mjs")).migrate();
  core = (await import("../server/routes/core.mjs")).default;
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

test("a student an admin creates is a student waiting for a counselor, not a hot lead to call", { skip }, async () => {
  const created = await run(handler(core, "/api/users", "post"), { actor: SUPER, body: { email: "made@x.test", password: "secret12", firstName: "Made", lastName: "ByAdmin", role: "student", branchId: B1 } });
  assert.equal(created.code, 200, JSON.stringify(created.body));
  const id = created.body.id;
  const state = await run(handler(core, "/api/state", "get"), { actor: SUPER });
  assert.equal(state.code, 200, JSON.stringify(state.body));
  const mine = state.body.leads.filter((l) => String(l.user_id) === id || l.email === "made@x.test");
  assert.equal(mine.length, 1, "exactly one record for the person");
  assert.equal(mine[0].lead_source, "admin_created");
  assert.equal(mine[0].entity_type, "student");
  assert.notEqual(mine[0].lead_status, "hot");
});

test("a counselor given a lead to call logs a call through the shared handler; a stranger cannot", { skip }, async () => {
  const created = await run(handler(core, "/api/users", "post"), { actor: SUPER, body: { email: "dual@x.test", password: "secret12", firstName: "Dual", lastName: "Role", role: "counselor", branchId: B1 } });
  assert.equal(created.code, 200, JSON.stringify(created.body));
  const C = created.body.id;
  const leadId = "lead-dual";
  const data = { id: leadId, first_name: "Aisha", last_name: "Khan", email: "aisha@x.test", phone: "9000000002", entity_type: "lead", lead_status: "warm", assigned_telecaller_id: C, branch_id: B1 };
  await pool.query("INSERT INTO app_records (id, table_name, data, branch_id) VALUES ($1, 'student_leads', $2::jsonb, $3)", [leadId, JSON.stringify(data), B1]);

  const me = { id: C, role: "counselor", email: "dual@x.test", scope: { allBranches: false, branchIds: [B1] } };
  const call = await run(handler(core, "/api/counselor/leads/:id/contact", "post"), { actor: me, params: { id: leadId }, body: { outcome: "connected", note: "asked about intakes", lead_status: "hot", next_follow_up_date: "2026-12-02" } });
  assert.equal(call.code, 200, JSON.stringify(call.body));
  assert.equal(call.body.lead.lead_status, "hot");
  assert.match(call.body.lead.notes, /connected — asked about intakes/);

  const bad = await run(handler(core, "/api/counselor/leads/:id/contact", "post"), { actor: me, params: { id: leadId }, body: { outcome: "nonsense" } });
  assert.equal(bad.code, 400);

  const stranger = { id: "someone-else", role: "counselor", email: "o@x.test", scope: { allBranches: false, branchIds: [B1] } };
  const refused = await run(handler(core, "/api/counselor/leads/:id/contact", "post"), { actor: stranger, params: { id: leadId }, body: { outcome: "connected" } });
  assert.equal(refused.code, 403);
  const edit = handler(core, "/api/counselor/leads/:id/details", "patch");
  const body = { phone: "9000000003", preferred_countries: ["UK"], field_of_interest: "Computing" };
  const save = actor => run(edit, { actor, params: { id: leadId }, body });
  assert.equal((await save(stranger)).code, 403);
  assert.equal((await save({ ...me, scope: { allBranches: false, branchIds: [] } })).code, 403);
  assert.equal((await save(me)).code, 200);
  const saved = (await pool.query("SELECT data FROM app_records WHERE id=$1", [leadId])).rows[0].data;
  assert.equal(saved.phone, body.phone);
  assert.deepEqual(saved.preferred_countries, ["UK"]);
  assert.equal(saved.assigned_telecaller_id, C);
  assert.match(saved.notes, /asked about intakes/);
});
