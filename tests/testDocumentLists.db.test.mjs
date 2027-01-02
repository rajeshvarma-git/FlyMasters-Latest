import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "../scripts/k6/fixture.mjs";
import { TEST_COUNTRIES, testItems } from "../server/lib/testDocumentLists.mjs";

test("dummy document lists: only Super Admin, once, never over a real list, and off again", { skip: !process.env.TEST_DATABASE_URL }, () => fixture(async ({ teams, call, pool }) => {
  const { requirements } = await import("../server/lib/studentRequirements.mjs");
  const [team] = teams, path = "/api/config/checklists/test-lists";
  const send = async (role, body, to = path) => { const r = await call(team.tokens[role], to, "POST", body); return { status: r.status, ...JSON.parse(r.text || "{}") }; };
  const template = async (name, country) => (await pool.query("INSERT INTO checklist_templates(family_id,name,country,status) VALUES($1,$2,$3,'active') RETURNING id", [randomUUID(), name, country])).rows[0].id;
  const status = async (id) => (await pool.query("SELECT status FROM checklist_templates WHERE id=$1", [id])).rows[0].status;
  const real = await template("Canada Masters 2027", "Canada"), old = await template("QA United Kingdom - All levels", "United Kingdom");

  for (const role of ["admin", "branch_head", "counselor", "telecaller", "student"]) assert.ok([401, 403].includes((await send(role, { on: true })).status), role);
  assert.equal((await send("super_admin", {})).status, 400);
  const first = await send("super_admin", { on: true });
  assert.equal(first.added.length, (TEST_COUNTRIES.length - 1) * 2);
  assert.deepEqual(first.skipped, ["Canada"]);
  assert.equal(await status(real), "active", "the real list stays");
  assert.equal(await status(old), "inactive", "no second test list for one country");
  assert.equal((await send("super_admin", { on: true })).added.length, 0, "a second press changes nothing");

  // A counselor gives it to a student, and the student can read it.
  await pool.query("UPDATE app_records SET data=data||'{\"preferred_countries\":[\"Germany\"],\"preferences\":{\"target_degree\":\"Masters\"}}' WHERE id=$1", [team.studentLead]);
  const family = (await pool.query("SELECT family_id FROM checklist_templates WHERE name='QA test Germany Masters'")).rows[0].family_id;
  assert.equal((await send("counselor", { family_id: family }, `/api/students/${team.studentLead}/checklists`)).status, 200);
  const lead = (await pool.query("SELECT id, data, branch_id FROM app_records WHERE id=$1", [team.studentLead])).rows[0];
  const names = async () => (await requirements(pool, { ...lead.data, id: lead.id, branch_id: lead.branch_id })).lists.find((list) => list.country === "Germany").items.map((item) => item.name).sort();
  const expected = testItems("Germany", "Masters").map(([name]) => name).sort();
  assert.deepEqual(await names(), expected);

  const off = await send("super_admin", { on: false });
  assert.equal(off.removed.length, first.added.length);
  assert.equal(await status(real), "active");
  assert.deepEqual(await names(), expected, "a student who already has it keeps it");
  assert.equal((await send("super_admin", { on: true })).added.length, first.added.length, "they can be added again");
}));
