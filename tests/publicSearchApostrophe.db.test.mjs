// BUG-143: a public search for a name with an apostrophe ("king's") lists only schools with that name.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { searchWords, readFilters, publicUniversities } from "../server/lib/catalog/publicSearch.mjs";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";

test("a word typed with an apostrophe is one whole word, in every way it can be typed", () => {
  // The trailing space marks a whole word: it must match a complete word, not just the start of one.
  for (const typed of ["king's", "King’s", "KING‘S", "king`s", "kingʼs"]) assert.deepEqual(searchWords(typed), ["kings "], typed);
  assert.deepEqual(searchWords("St John's College"), ["st", "johns "]);
  assert.deepEqual(searchWords("queen's belfast"), ["queens ", "belfast"]);
  // Words without an apostrophe still match by their start. Quotes around a name are not part of it.
  assert.deepEqual(searchWords("kings"), ["kings"]);
  assert.deepEqual(searchWords("'toronto'"), ["toronto"]);
  assert.deepEqual(searchWords("data-science"), ["data", "science"]);
  assert.deepEqual(searchWords("  '; -- % "), []);
});

test("a search for king's lists only the King's schools", { skip }, async () => {
  const schema = `apos_${randomBytes(4).toString("hex")}`;
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    await pool.query(`INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,priority,city) VALUES
      ('kcl','GB','United Kingdom','King''s College London','kcl','kcl',30,'London'),
      ('kuc','CA','Canada','King’s University College','kuc','kuc',30,'London'),
      ('kin','GB','United Kingdom','Kingston University','kin','kin',30,'Surrey'),
      ('kss','GB','United Kingdom','King Saud School of Science','kss','kss',30,'Leeds'),
      ('qub','GB','United Kingdom','Queen''s University Belfast','qub','qub',30,'Belfast'),
      ('sjc','GB','United Kingdom','St John''s College','sjc','sjc',30,'Oxford'),
      ('shf','GB','United Kingdom','Sheffield Hallam University','shf','shf',30,'Sheffield')`);
    await pool.query(`WITH job AS (INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority) VALUES('qa.csv','qa','test',30) RETURNING id)
      INSERT INTO catalog_programs(id,university_id,name,normalized,level,course,fee_amount,fee_currency,fee_text,active,source_file,source_sheet,source_row,import_id,priority,fingerprint)
      SELECT v.id,v.u,v.n,v.id,'masters',v.c,10000,'GBP','GBP 10000',true,'f.xlsx','d',1,job.id,30,'t' FROM job,(VALUES
        ('p1','kcl','MSc Statistics','Science'),('p2','kuc','BA Social Work','Arts'),('p3','kin','MSc Sports Science','Science'),
        ('p4','kss','MSc Software Systems','Computing'),('p5','qub','MSc Software','Computing'),('p6','sjc','BA History','Arts'),
        ('p7','shf','MSc Sports Engineering','Science')) v(id,u,n,c)`);
    const names = async (query) => (await publicUniversities(pool, readFilters(query))).rows.map((row) => row.name).sort();
    const kings = ["King's College London", "King’s University College"];

    // Before the fix "king's" was read as "king" plus any word starting with "s", so Kingston (Surrey,
    // Sports Science) and King Saud School were listed too.
    for (const typed of ["king's", "King’s", "KING'S"]) assert.deepEqual(await names({ q: typed }), kings, typed);
    // Typed without the apostrophe it is an ordinary start-of-word search, so Kingston is a fair match too.
    assert.deepEqual(await names({ q: "kings" }), [...kings, "Kingston University"].sort());
    assert.deepEqual(await names({ q: "king's college", country: "UK" }), ["King's College London"]);
    assert.deepEqual(await names({ q: "king's", country: "Canada" }), ["King’s University College"]);
    assert.deepEqual(await names({ q: "queen's" }), ["Queen's University Belfast"]);
    assert.deepEqual(await names({ q: "st john's" }), ["St John's College"]);
    // A plain prefix still finds every school that starts with it.
    assert.deepEqual(await names({ q: "king" }), ["King Saud School of Science", "King's College London", "Kingston University", "King’s University College"].sort());
    assert.deepEqual(await names({ q: "kingston" }), ["Kingston University"]);
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});
