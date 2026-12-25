import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { searchWords, readFilters, catalogueIndex, publicUniversities, publicCourses } from "../server/lib/catalog/publicSearch.mjs";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `pus_${randomBytes(4).toString("hex")}`;
let pool;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  await pool.query(`INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,priority,city) VALUES
    ('tor','CA','Canada','University of Toronto','toronto','tor',30,'Toronto'),
    ('torq','CA','Canada','''University of Toronto''','toronto q','torq',30,'''Toronto'''),
    ('york','CA','Canada','York University','york','york',30,'Toronto'),
    ('mb','AU','Australia','University of Melbourne','melbourne','mb',30,NULL),
    ('lse','GB','United Kingdom','London School','london','lse',30,'London'),
    ('off','CA','Canada','Hidden School','hidden','off',30,'Toronto')`);
  await pool.query("UPDATE catalog_universities SET active=false WHERE id='off'");
  await pool.query(`WITH job AS (INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority) VALUES('qa.csv','qa','test',30) RETURNING id)
    INSERT INTO catalog_programs(id,university_id,name,normalized,level,course,fee_amount,fee_currency,fee_text,remarks,active,source_file,source_sheet,source_row,import_id,priority,fingerprint)
    SELECT v.id,v.u,v.n,v.id,v.l,v.c,v.f,v.m,v.m||' '||v.f,'INTERNAL REMARK',v.a,'SECRET.xlsx','d',1,job.id,30,'t' FROM job,(VALUES
      ('t1','tor','MSc Applied Computing','masters','Computing',30000,'CAD',true),('t2','torq','Master of Data Science','masters','Data Science',20000,'CAD',true),
      ('t3','tor','BA History','bachelors','Arts',15000,'CAD',true),('t4','tor','MEng Robotics (Advanced)','masters','Engineering',NULL,'CAD',true),
      ('t5','tor','Withdrawn Data Course','masters','Data Science',1000,'CAD',false),
      ('y1','york','BSc Computer Science','bachelors','Computing',18000,'CAD',true),
      ('m1','mb','Master of Nursing','masters','Health',NULL,NULL,true),
      ('h1','off','Data Science','masters','Data Science',10,'CAD',true)) v(id,u,n,l,c,f,m,a)`);
}
test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});
const find = (query) => publicUniversities(pool, readFilters(query));
const names = (page) => page.rows.map((row) => row.name);

test("search text becomes useful words, whatever is typed", () => {
  assert.deepEqual(searchWords("University of Toronto"), ["toronto"]);
  assert.deepEqual(searchWords("CS in United Kingdom"), ["computer", "science", "uk"]);
  assert.deepEqual(searchWords("university"), ["university"]);
  assert.deepEqual(searchWords("  '; -- % "), []);
  assert.deepEqual(searchWords(undefined), []);
  assert.throws(() => readFilters({ offset: "-1" }), /Invalid page/);
  assert.equal(readFilters({ max_fee: "abc" }).maxFee, null);
  assert.equal(readFilters({ q: ["a", "b"] }).q, "");
});

test("a school is shown once, hidden schools never, and only published facts leave the server", { skip }, async () => {
  const all = await find({});
  assert.equal(all.total, 4);
  assert.deepEqual(names(all).sort(), ["London School", "University of Melbourne", "University of Toronto", "York University"]);
  const toronto = all.rows.find((row) => row.name === "University of Toronto");
  assert.deepEqual(toronto.ids, ["tor", "torq"]);
  assert.equal(toronto.programs_total, 4, "the courses of both copies, without the withdrawn one");
  assert.doesNotMatch(JSON.stringify(all), /INTERNAL|SECRET|fingerprint|import|Hidden|Withdrawn/);
  assert.deepEqual(all.options.countries, [{ name: "Australia", n: 1 }, { name: "Canada", n: 2 }, { name: "UK", n: 1 }]);
});

test("one letter, a school with no city, and any word order all work", { skip }, async () => {
  assert.ok((await find({ q: "m" })).rows.some((row) => row.name === "University of Melbourne"));
  assert.equal(names(await find({ q: "toronto" }))[0], "University of Toronto", "the name comes before the city");
  const mixed = await find({ q: "science data toronto" });
  assert.deepEqual(names(mixed), ["University of Toronto"]);
  assert.equal(mixed.rows[0].programs_total, 1);
  assert.deepEqual(mixed.rows[0].programs.map((course) => course.name), ["Master of Data Science"]);
  assert.deepEqual(names(await find({ q: "advanced" })), ["University of Toronto"], "a word after a bracket");
  assert.deepEqual(names(await find({ q: "united kingdom" })), ["London School"]);
  assert.equal((await find({ q: "zzzz" })).total, 0);
});

test("filters work together, and a fee limit uses the currency of the chosen country", { skip }, async () => {
  assert.deepEqual(names(await find({ country: "Canada", level: "bachelors" })), ["University of Toronto", "York University"]);
  assert.deepEqual(names(await find({ field: "Health" })), ["University of Melbourne"]);
  const cheap = await find({ country: "Canada", max_fee: "19000" });
  assert.equal(cheap.currency, "CAD");
  assert.deepEqual(cheap.rows.map((row) => row.programs_total), [1, 1]);
  assert.equal((await find({ max_fee: "19000" })).total, 4, "no country, no fee limit");
});

test("view more lists exactly the counted courses", { skip }, async () => {
  const filters = { q: "toronto", level: "masters" };
  const row = (await find(filters)).rows[0];
  const courses = await publicCourses(pool, row.ids, readFilters(filters));
  assert.equal(courses.rows.length, row.programs_total);
  assert.equal(courses.more, false);
  assert.deepEqual(await publicCourses(pool, ["off"], readFilters({})), { rows: [], more: false });
  assert.deepEqual(await publicCourses(pool, undefined, readFilters({})), { rows: [], more: false });
});

test("a course switched off is gone at once, and a rebuilt index sees new courses", { skip }, async () => {
  await pool.query("UPDATE catalog_programs SET active=false, updated_at=now() WHERE id='m1'");
  assert.deepEqual((await find({ q: "melbourne" })).rows[0].programs, []);
  await pool.query("UPDATE catalog_programs SET active=true, name='Master of Midwifery', updated_at=now() WHERE id='m1'");
  await catalogueIndex(pool, { fresh: true });
  assert.deepEqual(names(await find({ q: "midwifery" })), ["University of Melbourne"]);
});
