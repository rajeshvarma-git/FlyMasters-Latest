// BUG-86: one level is written many ways in the import files, so a filter by level missed most courses.
import test from "node:test";
import assert from "node:assert/strict";
import { levelGroup, publicUniversities, readFilters } from "../server/lib/catalog/publicSearch.mjs";

test("the ways an import writes a level are one level", () => {
  for (const text of ["'bachelors'", "bachelors", "Bachelor", "accelerated bachelors", "undergraduate"]) assert.equal(levelGroup(text), "bachelors", text);
  for (const text of ["masters", "postgraduate", "Dual Masters"]) assert.equal(levelGroup(text), "masters", text);
  for (const text of ["phd", "Ph.D", "doctorate"]) assert.equal(levelGroup(text), "phd", text);
  assert.equal(levelGroup("Foundation Program"), "foundation program");
  assert.equal(levelGroup(null), "");
});

test("a level filter finds every spelling, and the list offers each level once", async () => {
  const courses = ["'bachelors'", "bachelors", "postgraduate"].map((level, i) => ({ id: "p" + i, public_id: "u" + i, name: "Robotics", level, course: "", specialization: "", fee: 0, currency: "" }));
  const pool = { async query(sql, values) {
    if (/AS programs/.test(sql)) return { rows: [{}] };
    if (/catalog_records/.test(sql)) return { rows: courses.map((c, i) => ({ id: c.public_id, name: "School " + i, country: "Canada" })) };
    if (/max\(id\)/.test(sql)) return { rows: [{ id: values[0] ? null : "p9" }] };
    if (/fee_amount/.test(sql)) return { rows: values[0] ? [] : courses };
    return { rows: courses.filter((c) => values[0].includes(c.id)) };
  } };
  const find = (level) => publicUniversities(pool, readFilters({ q: "robotics", level }));
  assert.equal((await find("bachelors")).total, 2);
  assert.equal((await find("'bachelors'")).total, 2, "an address saved earlier still works");
  assert.equal((await find("masters")).total, 1);
  assert.deepEqual((await find("")).options.levels, ["bachelors", "masters"]);
});
