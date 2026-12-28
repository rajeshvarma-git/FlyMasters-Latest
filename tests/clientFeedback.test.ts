import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mastersFirst, popularFirst } from "../src/portals/student/redesign/courses.mjs";
import { catalogueAnswer } from "../server/lib/catalog/advisor.mjs";
import { showFor } from "../src/portals/student/hooks/use-toast";
import { oneProfile } from "../server/lib/oneProfile.mjs";
const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("popular countries and Masters come first, the rest keep their order", () => {
  assert.deepEqual(popularFirst(["Austria", "Australia", "Canada", "Germany", "United Kingdom", "USA"]), ["USA", "United Kingdom", "Canada", "Australia", "Austria", "Germany"]);
  assert.deepEqual(popularFirst([{ name: "Ireland" }, { name: "Canada" }], (c: { name: string }) => c.name), [{ name: "Canada" }, { name: "Ireland" }]);
  assert.deepEqual(mastersFirst(["Bachelors", "Diploma", "masters", "PhD"]), ["masters", "Bachelors", "Diploma", "PhD"]);
});
test("a saved message closes after two seconds, a problem stays longer", () => {
  assert.equal(showFor({}), 2000);
  assert.ok(showFor({ variant: "destructive", description: "x" }) >= 6000);
  assert.ok(showFor({ description: "x" }) >= 3000);
});
test("both course searches have a Search button", () => {
  assert.match(read("src/portals/student/components/dashboard/student/StudentUniversities.tsx"), />Search<\/button>/);
  assert.match(read("src/portals/student/pages/Universities.tsx"), /<Search className="w-4 h-4 mr-2" \/>\s*Search\s*<\/Button>/);
});
test("two profiles of one person become one, and the student's own answers win", async () => {
  const rows = [
    { id: "own", data: { user_id: "u", student_self_signup: true, home_city: "Vizag", academic_score: "", target_degree: "PhD" } },
    { id: "staff", data: { user_id: "u", academic_score: "84%", target_degree: "Masters" } }];
  const writes: unknown[][] = [];
  const db = { query: async (sql: string, args: unknown[]) => sql.startsWith("SELECT") ? { rows } : (writes.push(args), { rows: [] }) };
  const kept = await oneProfile(db, "u");
  assert.deepEqual([kept.id, kept.academic_score, kept.target_degree, kept.home_city], ["own", "84%", "PhD", "Vizag"]);
  assert.deepEqual(writes[0], ["staff", "own", "u"]);
});
test("the phone app makes room for the keyboard on every Android version", () => {
  assert.match(read("android/app/src/main/AndroidManifest.xml"), /windowSoftInputMode="adjustResize"/);
  assert.match(read("android/app/src/main/java/com/flymasters/app/MainActivity.java"), /makeRoomForKeyboard\(\);[\s\S]*Type\.ime\(\)/);
});

test("the advisor asks for what is missing and never searches for Not sure", async () => {
  const asked: unknown[] = [];
  const reads = { searchUniversityPrograms: async (q: unknown) => { asked.push(q); return { rows: [] }; } };
  const none = await catalogueAnswer({ target_degree: "Not sure", course_preferences: "Not sure", interested_countries: [] }, reads, "Suggest universities for me");
  assert.match(none.reply, /I need a country, a degree and a subject/);
  assert.doesNotMatch(none.reply, /not sure/i);
  const one = await catalogueAnswer({ target_degree: "Masters", course_preferences: "Computer Science", interested_countries: ["Not sure"] }, reads, "Suggest universities for me");
  assert.match(one.reply, /I need a country\. /);
  assert.equal(asked.length, 0);
});
