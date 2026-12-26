// BUG-68: a message rule is switched on only while it points at a live (active) template.
// Rules limited to two ordinary branches (not Head Office) are checked.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;

test("a message rule cannot be on without a live template", { skip: !url }, async () => {
  const schema = "rule_template_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const router = (await import("../server/routes/comms.mjs")).default;
    const handler = (path, method) => router.stack.find(l => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
    const create = handler("/api/comms/rules", "post"), update = handler("/api/comms/rules/:id", "patch");
    const boss = { id: randomUUID(), email: "boss@example.test", role: "super_admin" };
    const call = async (handle, id, body) => {
      const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      await handle({ user: boss, scope: { allBranches: true, branchIds: [] }, params: { id }, body, headers: {}, ip: "test" }, res);
      return res;
    };
    const isOn = async id => (await pool.query("SELECT is_active, template_id FROM communication_rules WHERE id=$1", [id])).rows[0];
    const template = async status => (await pool.query(
      "INSERT INTO message_templates(family_id, code, name, body, status) VALUES ($1,$2,$3,'Hello',$4) RETURNING id",
      [randomUUID(), "T" + randomUUID().slice(0, 8), status + " template", status])).rows[0].id;

    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VIZ') RETURNING id, is_head_office")).rows;
    assert.ok(branches.every(b => !b.is_head_office));
    const event = (await import("../server/lib/automation.mjs")).AUTOMATION_EVENTS[0];
    const live = await template("active"), draft = await template("draft"), retired = await template("retired");

    for (const { id: branch } of branches) {
      const made = async template_id => {
        const res = await call(create, undefined, { name: "Rule " + randomUUID().slice(0, 6), event, template_id, branch_ids: [branch] });
        assert.equal(res.code, 200, JSON.stringify(res.body));
        assert.equal(res.body.is_active, false, "a new rule starts off");
        return res.body.id;
      };

      // Refused: no template, a draft template, a retired template.
      for (const chosen of [null, draft, retired]) {
        const rule = await made(chosen);
        const refused = await call(update, rule, { is_active: true });
        assert.equal(refused.code, 409, JSON.stringify(refused.body));
        assert.match(refused.body.error, /live message template/i);
        assert.equal((await isOn(rule)).is_active, false, "the rule stays off");
        // Still editable while off.
        assert.equal((await call(update, rule, { name: "Renamed" })).code, 200);
        // Refused: turning on while choosing a template that is not live.
        assert.equal((await call(update, rule, { is_active: true, template_id: draft })).code, 409);
        assert.equal((await call(update, rule, { is_active: true, template_id: "not-a-template" })).code, 409);
        assert.equal((await isOn(rule)).is_active, false);
        // Allowed: choosing a live template and turning on in one step.
        const on = await call(update, rule, { is_active: true, template_id: live });
        assert.equal(on.code, 200, JSON.stringify(on.body));
        assert.deepEqual(await isOn(rule), { is_active: true, template_id: live });
      }

      // Allowed: a rule with a live template turns on and off.
      const rule = await made(live);
      assert.equal((await call(update, rule, { is_active: true })).code, 200);
      assert.equal((await isOn(rule)).is_active, true);
      // Refused: swapping a running rule onto a template that is not live. It keeps its live template.
      const swapped = await call(update, rule, { template_id: draft });
      assert.equal(swapped.code, 409, JSON.stringify(swapped.body));
      assert.deepEqual(await isOn(rule), { is_active: true, template_id: live });
      // Allowed: other edits while on, and turning off.
      assert.equal((await call(update, rule, { max_per_day: 50 })).code, 200);
      assert.equal((await call(update, rule, { is_active: false })).code, 200);
      assert.equal((await isOn(rule)).is_active, false);
      // Allowed: while off, the template may be changed to a draft.
      assert.equal((await call(update, rule, { template_id: draft })).code, 200);
    }
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
