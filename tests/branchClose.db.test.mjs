// Step 9: closing a branch. Only a Super Admin closes or reopens one, and a branch that still has
// active staff, open leads or students stays open. Two ordinary branches (not Head Office) are checked.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;

test("closing a branch: Super Admin only, and never while people or work remain", { skip: !url }, async () => {
  const schema = "branch_close_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const router = (await import("../server/routes/core.mjs")).default;
    const update = router.stack.find(l => l.route?.path === "/api/branches/:id" && l.route.methods.patch).route.stack.at(-1).handle;
    const patch = async (role, scope, id, body) => {
      const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      await update({ user: { id: role + "-caller", role }, scope, params: { id }, body, headers: {}, ip: "test" }, res);
      return res;
    };
    const everywhere = { allBranches: true, branchIds: [] };
    const only = id => ({ allBranches: false, branchIds: [id] });
    const isOpen = async id => (await pool.query("SELECT is_active FROM branches WHERE id=$1", [id])).rows[0].is_active;

    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VIZ') RETURNING id, is_head_office")).rows;
    assert.ok(branches.every(b => !b.is_head_office), "the test branches are not Head Office");

    for (const { id: branch } of branches) {
      const away = branches.find(b => b.id !== branch).id;
      // Two active staff, one suspended; one open lead; two students; one lead in the other branch.
      const staff = [randomUUID(), randomUUID()], suspended = randomUUID();
      for (const [user, role, active] of [[staff[0], "counselor", true], [staff[1], "telecaller", true], [suspended, "counselor", false]]) {
        await pool.query("INSERT INTO user_roles(user_id, role, branch_id, is_active) VALUES ($1,$2,$3,$4)", [user, role, branch, active]);
        await pool.query("INSERT INTO user_branches(user_id, branch_id) VALUES ($1,$2)", [user, branch]);
      }
      const add = (data, where = branch) => pool.query("INSERT INTO app_records(id, table_name, data, branch_id) VALUES ($1,'student_leads',$2,$3)", [data.id, data, where]);
      const lead = { id: randomUUID(), first_name: "Open", lead_status: "warm", entity_type: "lead" };
      const students = [
        { id: randomUUID(), first_name: "One", lead_status: "converted", entity_type: "student" },
        { id: randomUUID(), first_name: "Two", lead_status: "converted", entity_type: "student" },
      ];
      const elsewhere = { id: randomUUID(), first_name: "Away", lead_status: "warm", entity_type: "lead" };
      for (const row of [lead, ...students]) await add(row);
      await add(elsewhere, away);

      // Refused: an Admin, even for a branch they manage and even with every branch in reach.
      for (const scope of [only(branch), everywhere]) {
        const refused = await patch("admin", scope, branch, { is_active: false });
        assert.equal(refused.code, 403, JSON.stringify(refused.body));
        assert.match(refused.body.error, /Super Admin/);
      }
      assert.equal(await isOpen(branch), true);
      // Allowed: the same Admin still edits the branch's details.
      const renamed = await patch("admin", only(branch), branch, { phone: "040-000000" });
      assert.equal(renamed.code, 200, JSON.stringify(renamed.body));
      assert.equal(renamed.body.branch.phone, "040-000000");
      // Sending the current state back is not a close or a reopen.
      assert.equal((await patch("admin", only(branch), branch, { is_active: true, area: "Central" })).code, 200);

      // Refused: a Super Admin while people and work remain, with the numbers.
      const busy = await patch("super_admin", everywhere, branch, { is_active: false });
      assert.equal(busy.code, 409, JSON.stringify(busy.body));
      assert.deepEqual(busy.body.remaining, { staff: 2, leads: 1, students: 2 });
      assert.match(busy.body.error, /2 active staff/);
      assert.match(busy.body.error, /1 open lead\b/);
      assert.match(busy.body.error, /2 students/);
      assert.equal(await isOpen(branch), true);

      // Each kind alone is enough to keep the branch open.
      await pool.query("UPDATE user_roles SET is_active=false WHERE user_id = ANY($1)", [staff]);
      assert.deepEqual((await patch("super_admin", everywhere, branch, { is_active: false })).body.remaining, { staff: 0, leads: 1, students: 2 });
      await pool.query("DELETE FROM app_records WHERE id=$1", [lead.id]);
      assert.deepEqual((await patch("super_admin", everywhere, branch, { is_active: false })).body.remaining, { staff: 0, leads: 0, students: 2 });
      await pool.query("UPDATE app_records SET branch_id=$2 WHERE id = ANY($1)", [students.map(s => s.id), away]);
      await pool.query("UPDATE user_roles SET is_active=true WHERE user_id=$1", [staff[0]]);
      assert.deepEqual((await patch("super_admin", everywhere, branch, { is_active: false })).body.remaining, { staff: 1, leads: 0, students: 0 });
      assert.equal(await isOpen(branch), true);
      await pool.query("UPDATE user_roles SET is_active=false WHERE user_id=$1", [staff[0]]);

      // Allowed: a Super Admin closes the empty branch.
      const closed = await patch("super_admin", everywhere, branch, { is_active: false });
      assert.equal(closed.code, 200, JSON.stringify(closed.body));
      assert.equal(await isOpen(branch), false);

      // Refused: an Admin cannot reopen it. Allowed: a Super Admin can.
      assert.equal((await patch("admin", only(branch), branch, { is_active: true })).code, 403);
      assert.equal(await isOpen(branch), false);
      assert.equal((await patch("super_admin", everywhere, branch, { is_active: true })).code, 200);
      assert.equal(await isOpen(branch), true);

      // Anything other than true or false is not accepted for the open/closed setting.
      assert.equal((await patch("super_admin", everywhere, branch, { is_active: "false" })).code, 400);
      assert.equal(await isOpen(branch), true);

      // Leave the next branch's counts clean.
      await pool.query("DELETE FROM app_records WHERE table_name='student_leads'");
      await pool.query("DELETE FROM user_branches; DELETE FROM user_roles");
    }
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
