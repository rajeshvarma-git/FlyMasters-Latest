// Dummy document lists for testing, one for each country and level. They are not the client's real lists.
// Every name starts with "QA test", so the clean-up before real students also switches them off.
import { randomUUID } from "node:crypto";
import { normalizeCountry } from "./documentTargeting.mjs";

export const TEST_COUNTRIES = ["USA", "UK", "Canada", "Australia", "Germany", "Ireland", "New Zealand", "France"];
export const TEST_LEVELS = ["Bachelors", "Masters"];
const NOTE = "Test document. Not the client's real list.";
const PHOTO = ["pdf", "jpg", "png"];
// [name, needed, file types]
const COMMON = [["Passport", "mandatory", PHOTO], ["10th mark sheet", "mandatory", PHOTO], ["12th mark sheet", "mandatory", PHOTO], ["English test score card", "mandatory", PHOTO],
  ["Statement of purpose", "mandatory", ["pdf", "docx"]], ["Resume", "optional", ["pdf", "docx"]]];
const MASTERS = [["Bachelors degree certificate", "mandatory", PHOTO], ["Bachelors mark sheets", "mandatory", PHOTO], ["Recommendation letter 1", "mandatory", ["pdf"]], ["Recommendation letter 2", "optional", ["pdf"]]];
export const testItems = (country, level) => [...COMMON, ...(level === "Masters" ? MASTERS : []), [`${country} extra document (test)`, "optional", PHOTO]];
const codeOf = (name) => "QA-TEST-" + name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/-$/, "");

/** Adds what is missing. A country with a real published list is left alone. Pressing it twice changes nothing. */
export async function addTestLists(db, by) {
  await db.query("SELECT pg_advisory_xact_lock(hashtext('qa-test-lists'))");
  const live = (await db.query("SELECT id, name, country FROM checklist_templates WHERE status='active'")).rows;
  const real = new Set(live.filter((row) => !/^QA /i.test(row.name.trim())).map((row) => normalizeCountry(row.country)));
  const added = [], skipped = [];
  const docs = new Map();
  const document = async (name, types) => {
    if (!docs.has(name)) {
      // A real document with this name is used as it is. Otherwise a test document is made.
      const found = (await db.query("SELECT id FROM document_master WHERE lower(trim(name))=lower($1) AND is_active AND NOT restricted_visible ORDER BY (code LIKE 'QA-TEST-%') LIMIT 1", [name])).rows[0]
        || (await db.query(`INSERT INTO document_master(code,name,description,accepted_formats,created_by) VALUES($1,$2,$3,$4,$5)
             ON CONFLICT (code) DO UPDATE SET is_active=true, updated_at=now() RETURNING id`, [codeOf(name), name, NOTE, types, by])).rows[0];
      docs.set(name, found.id);
    }
    return docs.get(name);
  };
  for (const country of TEST_COUNTRIES) {
    if (real.has(country)) { skipped.push(country); continue; }
    // Older test lists of this country give way, so a student never gets two.
    await db.query("UPDATE checklist_templates SET status='inactive', updated_at=now() WHERE id=ANY($1)",
      [live.filter((row) => normalizeCountry(row.country) === country && !/^QA test /.test(row.name)).map((row) => row.id)]);
    for (const level of TEST_LEVELS) {
      const name = `QA test ${country} ${level}`;
      if (live.some((row) => row.name === name)) continue;
      const id = (await db.query(`INSERT INTO checklist_templates(family_id,name,country,course_level,version,status,change_note,published_at,created_by)
        VALUES($1,$2,$3,$4,1,'active',$5,now(),$6) RETURNING id`, [randomUUID(), name, country, level, NOTE, by])).rows[0].id;
      for (const [order, [title, requirement, types]] of testItems(country, level).entries())
        await db.query("INSERT INTO checklist_template_items(template_id,document_master_id,requirement,display_order) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
          [id, await document(title, types), requirement, order]);
      added.push(name);
    }
  }
  return { added, skipped };
}

/** Switches the test lists off. Nothing is deleted, and a student who already has one keeps it. */
export async function removeTestLists(db) {
  const { rows } = await db.query("UPDATE checklist_templates SET status='inactive', updated_at=now() WHERE status='active' AND name LIKE 'QA test %' RETURNING name");
  await db.query("UPDATE document_master SET is_active=false, updated_at=now() WHERE code LIKE 'QA-TEST-%' AND is_active");
  return { removed: rows.map((row) => row.name) };
}
