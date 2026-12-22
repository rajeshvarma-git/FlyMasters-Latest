// Super Admin switches that replace Railway variables: Admin all-branch access, student WhatsApp reset,
// student email code. The Super Admin turns them on and off in Controls & activity; no deploy needed.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `sw_${randomBytes(4).toString("hex")}`;
let pool, put, get, scope, auth, sw;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  const router = (await import("../server/routes/superControls.mjs")).default;
  const last = (path, method) => router.stack.find(l => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
  put = last("/api/super/switches/:key", "put");
  get = last("/api/super/switches", "get");
  scope = await import("../server/lib/accessScope.mjs");
  auth = await import("../server/student/studentAuth.ts");
  sw = await import("../server/lib/switches.mjs");
}

test.after(async () => {
  if (skip) return;
  const { getPool } = await import("../server/student/postgres.ts");
  await getPool().end().catch(() => {});
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

async function call(handler, params = {}, body = {}) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ params, body, query: {}, headers: {}, ip: "t", user: { id: "boss", role: "super_admin", email: "boss@x.test" } }, res);
  return res;
}

test("Railway variables are only defaults; the Super Admin switch wins and takes effect at once", { skip }, async () => {
  process.env.ADMIN_ALL_BRANCHES = "true";
  delete process.env.STUDENT_WHATSAPP_RESET;
  await sw.refreshSwitches(pool);
  assert.equal(scope.adminScopeEnforced(), false, "never-touched switch follows ADMIN_ALL_BRANCHES");
  assert.equal(auth.whatsappResetEnabled(), false);

  const listed = (await call(get)).body;
  const keys = listed.switches.map(s => s.key);
  for (const k of ["admin_all_branches", "student_whatsapp_reset", "student_email_code"]) assert.ok(keys.includes(k), k);
  assert.equal(listed.switches.find(s => s.key === "admin_all_branches").value, true);
  assert.ok(Array.isArray(listed.readiness.adminsWithoutBranch));

  // An Admin with no branch blocks turning all-branch access off.
  const adminId = randomUUID();
  await pool.query("INSERT INTO auth_users (id, email, password) VALUES ($1, 'a1@x.test', 'h')", [adminId]);
  await pool.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin')", [adminId]);
  let r = await call(put, { key: "admin_all_branches" }, { value: false });
  assert.equal(r.code, 409, JSON.stringify(r.body));
  assert.deepEqual(r.body.missing, ["a1@x.test"]);
  assert.equal(scope.adminScopeEnforced(), false, "still all branches");

  // Give the Admin a branch; now it can be turned off, and scope applies immediately.
  const b = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad','HYD') RETURNING id")).rows[0].id;
  await pool.query("INSERT INTO user_branches (user_id, branch_id) VALUES ($1, $2)", [adminId, b]);
  r = await call(put, { key: "admin_all_branches" }, { value: false });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.equal(scope.adminScopeEnforced(), true, "Admins limited to their branches without a deploy");
  assert.equal(scope.isBranchLimited("admin"), true);

  // The stored switch beats the Railway variable, also after a reload (server restart).
  await sw.refreshSwitches(pool);
  assert.equal(scope.adminScopeEnforced(), true);

  // WhatsApp reset follows its switch.
  r = await call(put, { key: "student_whatsapp_reset" }, { value: true });
  assert.equal(r.code, 200);
  assert.equal(auth.whatsappResetEnabled(), true);

  // Email code cannot be switched on while email sending is not set up.
  const saved = { ...process.env };
  for (const k of Object.keys(process.env)) if (/^(RESEND|SMTP|EMAIL|SENDGRID|MAIL|GMAIL)/.test(k)) delete process.env[k];
  r = await call(put, { key: "student_email_code" }, { value: true });
  Object.assign(process.env, saved);
  assert.equal(r.code, 409);
  assert.equal(r.body.code, "EMAIL_NOT_CONFIGURED");
  delete process.env.ADMIN_ALL_BRANCHES;
});
