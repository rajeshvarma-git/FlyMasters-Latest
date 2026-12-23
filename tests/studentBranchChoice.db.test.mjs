// Signup is the only student-facing branch selection.
//
//   $env:TEST_DATABASE_URL = "postgresql://user:pass@localhost:5432/anydb"   (PowerShell)
//   npm test

import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `sbc_${randomBytes(4).toString("hex")}`;

let pool;
let api;
let HO;
let AMP;
let OFF;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  process.env.JWT_SECRET = process.env.JWT_SECRET || `sbc-test-${randomBytes(8).toString("hex")}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  api = await import("../server/lib/studentBranchChoice.mjs");
  HO = (await pool.query("SELECT id FROM branches WHERE is_head_office LIMIT 1")).rows[0].id;
  AMP = (await pool.query("INSERT INTO branches (name, code, area, city) VALUES ('QA Ameerpet', 'AMP', 'QA Ameerpet', 'Hyderabad') RETURNING id")).rows[0].id;
  OFF = (await pool.query("INSERT INTO branches (name, code, is_active) VALUES ('QA Closed', 'CLS', false) RETURNING id")).rows[0].id;
}

test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

let n = 0;
async function student(extra = {}, branchId = null) {
  const userId = `user-${++n}-${randomBytes(3).toString("hex")}`;
  const leadId = `lead-${n}-${randomBytes(3).toString("hex")}`;
  await pool.query(
    "INSERT INTO app_records (id, table_name, data, branch_id) VALUES ($1, 'student_leads', $2::jsonb, $3::uuid)",
    [leadId, JSON.stringify({ id: leadId, user_id: userId, email: `${userId}@x.test`, ...extra }), branchId],
  );
  await pool.query(
    "INSERT INTO app_records (id, table_name, data) VALUES ($1, 'profiles', $2::jsonb)",
    [`prof-${leadId}`, JSON.stringify({ user_id: userId })],
  );
  return { viewer: { userId, email: `${userId}@x.test`, role: "student" }, leadId };
}
const branchOf = async (leadId) => (await pool.query("SELECT branch_id, data FROM app_records WHERE id = $1", [leadId])).rows[0];

test("Legacy branch picker lists active branches and refuses post-signup changes",{skip},async()=>{
  const choices=await api.listChoosableBranches(pool);
  assert.ok(choices.some(b=>b.id===AMP));
  assert.ok(!choices.some(b=>b.id===OFF));
  for(const branch of [AMP,OFF,null]){
    const {viewer,leadId}=await student({},HO);
    const before=await branchOf(leadId);
    const result=await api.chooseBranchForStudent(pool,viewer,branch);
    assert.equal(result.status,403);
    assert.deepEqual(await branchOf(leadId),before);
  }
});
