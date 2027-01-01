// The cold-lead sweep: an open lead with a caller and no contact turns cold and its caller is told, in every branch.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
const url = process.env.TEST_DATABASE_URL;

test("quiet leads turn cold once, in two ordinary branches", { skip: !url }, async () => {
  const schema = "cold_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + "?options=-c%20search_path%3D" + schema;
  const { pool, jsonUpsert } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { coolStaleLeads } = await import("../server/routes/core.mjs");
    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VIZ') RETURNING id")).rows;
    const ago = days => new Date(Date.now() - days * 86400000).toISOString();
    const leads = [];
    for (const { id: branch } of branches) {
      const caller = randomUUID(), quiet = randomUUID(), fresh = randomUUID();
      await pool.query("INSERT INTO user_roles(user_id,role,branch_id) VALUES ($1,'telecaller',$2)", [caller, branch]);
      await pool.query("INSERT INTO user_branches(user_id,branch_id) VALUES ($1,$2)", [caller, branch]);
      for (const [id, last] of [[quiet, ago(5)], [fresh, ago(0)]]) {
        await pool.query("INSERT INTO student_leads(id,email,first_name,lead_status,entity_type,assigned_telecaller_id,branch_id,last_contact_date) VALUES ($1,$5,'QA','warm','lead',$2,$3,$4)", [id, caller, branch, last, id + '@example.com']);
        await jsonUpsert("student_leads", { id, first_name: "QA", lead_status: "warm", entity_type: "lead", assigned_telecaller_id: caller, last_contact_date: last, created_at: last }, { branchId: branch });
      }
      for (const extra of [{ closed_at: ago(4) }, { next_follow_up_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) }]) {
        await jsonUpsert("student_leads", { id: randomUUID(), first_name: "QA", lead_status: "warm", entity_type: "lead", assigned_telecaller_id: caller, last_contact_date: ago(5), created_at: ago(9), ...extra }, { branchId: branch });
      }
      leads.push({ caller, quiet, fresh });
    }
    const status = async id => (await pool.query("SELECT a.data->>'lead_status' json, a.data->>'cooled_reason' reason, s.lead_status sql FROM app_records a JOIN student_leads s ON s.id::text=a.id WHERE a.id=$1", [id])).rows[0];
    assert.equal(await coolStaleLeads(new Date().toISOString()), 2);
    for (const { caller, quiet, fresh } of leads) {
      const cold = await status(quiet);
      assert.deepEqual([cold.json, cold.sql], ["cold", "cold"]);
      assert.match(cold.reason, /No contact/);
      assert.equal((await status(fresh)).json, "warm");
      const told = await pool.query("SELECT count(*)::int n FROM notifications WHERE user_id::text=$1 AND title='Lead went cold'", [caller]);
      assert.equal(told.rows[0].n, 1);
    }
    assert.equal(await coolStaleLeads(new Date().toISOString()), 0, "a cold lead is not announced again");
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
