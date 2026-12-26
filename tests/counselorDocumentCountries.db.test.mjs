// BUG-85: the counselor's document list shows the countries a document is set up for. A document
// set up for New Zealand says "New Zealand", not "All countries".
// Counselors and students of two ordinary branches (not Head Office) are checked.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { countriesForDocument } from "../server/lib/documentTargeting.mjs";

const url = process.env.TEST_DATABASE_URL;

test("a document takes its countries from the setup row that asks the student for it", () => {
  const lead = { id: "lead", user_id: "user", branch_id: "b1", preferred_countries: ["New Zealand"], assigned_counselor_id: "c1" };
  const setup = [
    { document_type: "Police Certificate", countries: ["New Zealand"] },
    { document_type: "Study Plan", countries: ["canada", "Australia"] },
    { document_type: "Photo", countries: ["All"] },
    { document_type: "Bank Letter" },
    { document_type: "Old Form", countries: ["Germany"], is_active: false },
  ];
  assert.deepEqual(countriesForDocument({ document_type: "Police Certificate" }, setup, lead), ["New Zealand"]);
  assert.deepEqual(countriesForDocument({ document_type: " police certificate " }, setup, lead), ["New Zealand"]);
  assert.deepEqual(countriesForDocument({ document_type: "Study Plan" }, setup, lead), ["Canada", "Australia"]);
  // Set up for every country, or not set up at all: no country list, so the screen says "All countries".
  for (const type of ["Photo", "Bank Letter", "Old Form", "Something else", ""]) assert.deepEqual(countriesForDocument({ document_type: type }, setup, lead), [], type);
  // Two rows with the same name: the one that applies to this student wins.
  const two = [{ document_type: "Medical", countries: ["Canada"], student_ids: ["someone-else"] }, { document_type: "Medical", countries: ["New Zealand"] }];
  assert.deepEqual(countriesForDocument({ document_type: "Medical" }, two, lead), ["New Zealand"]);
  // Both apply: every country is listed once.
  const both = [{ document_type: "Medical", countries: ["New Zealand"] }, { document_type: "Medical", countries: ["Canada", "New Zealand"] }];
  assert.deepEqual(countriesForDocument({ document_type: "Medical" }, both, lead), ["New Zealand", "Canada"]);
  assert.deepEqual(countriesForDocument({ document_type: "Medical" }, both, undefined), ["New Zealand", "Canada"]);
});

test("the counselor's document list names New Zealand for a New Zealand document", { skip: !url }, async () => {
  const schema = "doc_country_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { createAccount } = await import("../server/lib/accountWrites.mjs");
    const { hashPassword } = await import("../server/lib/password.mjs");
    const router = (await import("../server/routes/counselor.mjs")).default;
    const state = router.stack.find(l => l.route?.path === "/api/counselor/state" && l.route.methods.get).route.stack.at(-1).handle;
    const hash = hashPassword(randomUUID());
    const add = (table, id, data, branch) => pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,$2,$3,$4)", [id, table, { id, ...data }, branch]);
    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VZG') RETURNING id, code, is_head_office")).rows;
    assert.ok(branches.every(b => !b.is_head_office));

    const teams = [];
    for (const { id: branch, code } of branches) {
      const counselor = randomUUID();
      await createAccount(pool, { id: counselor, email: counselor + "@example.test", passwordHash: hash, role: "counselor", branchIds: [branch] });
      const student = async (country) => {
        const user = randomUUID(), lead = randomUUID();
        await createAccount(pool, { id: user, email: user + "@example.test", passwordHash: hash, role: "student" });
        await add("student_leads", lead, { first_name: "QA", last_name: code + " " + country, entity_type: "student", lead_status: "converted", user_id: user, assigned_counselor_id: counselor, preferred_countries: [country] }, branch);
        return user;
      };
      const nz = await student("New Zealand"), canada = await student("Canada");
      // Set up by this branch's counselor, the way the Document Setup screen saves them.
      const setup = (type, extra) => add("document_checklists", "dc-" + randomUUID(), { document_type: type, is_required: true, is_active: true, created_by: counselor, created_by_role: "counselor", branch_id: branch, ...extra }, branch);
      await setup("QA NZ Police Certificate " + code, { countries: ["New Zealand"] });
      await setup("QA Canada Study Plan " + code, { countries: ["Canada"] });
      await setup("QA Common Photo " + code, { countries: ["All"] });
      const file = async (user, type) => { const id = randomUUID(); await add("documents", id, { user_id: user, document_type: type, file_name: "qa.pdf", status: "pending" }, branch); return id; };
      teams.push({ branch, code, counselor, files: {
        nz: await file(nz, "QA NZ Police Certificate " + code), photo: await file(nz, "QA Common Photo " + code),
        canada: await file(canada, "QA Canada Study Plan " + code), other: await file(canada, "QA Unlisted Letter " + code) } });
    }

    for (const team of teams) {
      const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; }, setHeader() {} };
      await state({ user: { id: team.counselor, role: "counselor", email: team.counselor + "@example.test", branch_id: team.branch }, query: {}, headers: {}, params: {} }, res);
      assert.equal(res.code, 200, JSON.stringify(res.body).slice(0, 200));
      const countries = Object.fromEntries(res.body.documents.map(d => [d.id, d.countries]));
      // Only this counselor's own students' files are listed.
      assert.deepEqual(Object.keys(countries).sort(), Object.values(team.files).sort());
      assert.deepEqual(countries[team.files.nz], ["New Zealand"], team.code + " New Zealand document");
      assert.deepEqual(countries[team.files.canada], ["Canada"], team.code + " Canada document");
      // Set up for all countries, or not in the setup at all: no list, so the screen says "All countries".
      assert.deepEqual(countries[team.files.photo], [], team.code + " common document");
      assert.deepEqual(countries[team.files.other], [], team.code + " unlisted document");
    }
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
