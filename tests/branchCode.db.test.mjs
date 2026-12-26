// BUG-61: a branch code that someone typed is used exactly as typed, or refused with a reason.
// It is never changed silently. Two ordinary branches (not Head Office) are checked.
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;

test("a typed branch code that is already used is refused, not changed", { skip: !url }, async () => {
  const schema = "branch_code_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const router = (await import("../server/routes/core.mjs")).default;
    const create = router.stack.find(l => l.route?.path === "/api/branches" && l.route.methods.post).route.stack.at(-1).handle;
    const add = async body => {
      const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      await create({ user: { id: "boss", role: "super_admin" }, scope: { allBranches: true, branchIds: [] }, params: {}, body, headers: {}, ip: "test" }, res);
      return res;
    };
    const codes = async () => (await pool.query("SELECT code FROM branches WHERE NOT is_head_office ORDER BY code")).rows.map(r => r.code);

    // Allowed: two ordinary branches with typed codes, saved exactly as typed.
    for (const [name, city, code] of [["Kukatpally", "Hyderabad", "HYD-KUK"], ["Gajuwaka", "Vizag", "VIZ"]]) {
      const made = await add({ name, city, code });
      assert.equal(made.code, 200, JSON.stringify(made.body));
      assert.equal(made.body.branch.code, code);
      assert.equal(made.body.branch.is_head_office, false);
    }
    assert.deepEqual(await codes(), ["HYD-KUK", "VIZ"]);

    // Refused: the same code again, in either branch's city and in any letter case. Nothing is created.
    for (const [name, city, code] of [["Madhapur", "Hyderabad", "HYD-KUK"], ["Madhapur", "Hyderabad", "hyd-kuk"], ["MVP Colony", "Vizag", "VIZ"], ["MVP Colony", "Vizag", " viz "]]) {
      const refused = await add({ name, city, code });
      assert.equal(refused.code, 409, JSON.stringify(refused.body));
      assert.match(refused.body.error, new RegExp(code.trim().toUpperCase() + ".*already used"));
    }
    assert.deepEqual(await codes(), ["HYD-KUK", "VIZ"], "no branch was added under a changed code");

    // Refused: a code with characters that cannot be kept as typed.
    const odd = await add({ name: "Madhapur", city: "Hyderabad", code: "HY D!" });
    assert.equal(odd.code, 400, JSON.stringify(odd.body));
    assert.match(odd.body.error, /letters, numbers and hyphens/);
    assert.deepEqual(await codes(), ["HYD-KUK", "VIZ"]);

    // Allowed: no code typed. The server picks a free one, as before.
    const picked = await add({ name: "Kukatpally", city: "Hyderabad" });
    assert.equal(picked.code, 200, JSON.stringify(picked.body));
    assert.equal(picked.body.branch.code, "HYD-KUK2");
    const second = await add({ name: "Dwaraka Nagar", city: "Vizag", code: "" });
    assert.equal(second.code, 200, JSON.stringify(second.body));
    assert.equal(second.body.branch.code, "VIZ-DWA");
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
