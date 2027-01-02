// The list of courses for one student: the same list for the student and for the staff.
import { courseRules } from "./courseRules.mjs";
import { catalogueIndex, levelGroup } from "./publicSearch.mjs";
import { inGroups, inOrder, judge, readStudent } from "../../../src/shared/match.mjs";

const NEAR = { "computer science": ["computer science", "computing", "software", "data science", "computer engineering", "information technology"], "data science": ["data science", "data analytics", "business analytics", "machine learning"],
  "software engineering": ["software", "computer science"], "artificial intelligence": ["artificial intelligence", "machine learning", "data science"], cybersecurity: ["cyber"], "cyber security": ["cyber"],
  business: ["business", "management", "mba"], mba: ["business administration", "mba"], "business administration": ["business administration", "mba", "business management"], "public health": ["public health", "health"],
  "mechanical engineering": ["mechanical"], "civil engineering": ["civil"], "electrical engineering": ["electrical", "electronic"], accounting: ["accounting", "accountancy"] };
const SHORT = { cs: "computer science", cse: "computer science", it: "information technology", ai: "artificial intelligence", ml: "machine learning", ece: "electronic" };
const unsure = (value) => /^(not sure|not decided|undecided|unknown|need guidance|any|other)?$/i.test(String(value || "").trim());
const LIMIT = 6000, SHOWN = 30;

/** "Computer Science, Finance" gives the words to look for, the exact subject first. */
export function subjects(value) {
  return [...new Set(String(value || "").split(/[,/;|\n]|\bor\b/i).map((text) => text.replace(/^\s*other:\s*/i, "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim().toLowerCase()).filter((text) => !unsure(text)).map((text) => SHORT[text] || text))].slice(0, 4);
}
const fitsSubject = (words, wanted) => wanted.reduce((best, name) => (words.includes(` ${name}`) ? 2 : Math.max(best, (NEAR[name] || []).some((near) => words.includes(` ${near}`)) || name.split(" ").every((word) => words.includes(` ${word}`)) ? 1 : 0)), 0);
const COUNTRY = { "united states": "USA", "united states of america": "USA", us: "USA", america: "USA", "united kingdom": "UK", england: "UK", "great britain": "UK" };

/** What the matching needs, in one shape, from the profile and the lead. `known` comes from the first questions. */
export function answersOf(profile, lead, known) {
  const prefs = lead?.preferences || {}, next = known.target_degree;
  const marks = /^bachelor/i.test(next) ? profile?.twelfth_grade_score || prefs.twelfth_grade_score : /^(master|phd)/i.test(next) ? profile?.bachelors_score || prefs.bachelors_score : "";
  return { marks: marks || known.score, test_scores: profile?.test_scores ?? prefs.test_scores ?? lead?.test_scores, english_test: known.english_test, intake: known.intake, budget: known.budget,
    backlogs: profile?.backlogs_history || prefs.backlogs_history, level: next, field: known.field,
    countries: [...new Set(String(known.country || "").split(",").map((name) => name.trim()).filter((name) => !unsure(name)).map((name) => COUNTRY[name.toLowerCase()] || name))] };
}

export async function partnerIds(db) {
  return new Set((await db.query("SELECT id FROM app_records WHERE table_name='partner_universities' AND coalesce(data->>'on','true')='true'")).rows.map((row) => row.id.replace(/^partner:/, "")));
}

/** Courses of this subject, level and country. The last 60 searches are kept, because many students ask for the same. */
const searches = new WeakMap();
function candidates(index, countries, level, wanted) {
  const places = new Set(countries.map((name) => name.toLowerCase())), key = JSON.stringify([[...places].sort(), level, wanted]);
  let done = searches.get(index);
  if (!done) searches.set(index, done = new Map());
  if (done.has(key)) return done.get(key);
  const found = [];
  for (const school of index.schools) {
    if (!places.has(school.country.toLowerCase())) continue;
    for (const course of school.courses) {
      const close = course.level === level || (level.length > 3 && course.level.includes(level)) ? fitsSubject(course.words, wanted) : 0;
      if (close) found.push({ id: course.id, school, close });
    }
  }
  // The exact subject first. Near subjects fill the rest.
  found.sort((a, b) => b.close - a.close);
  done.set(key, found.slice(0, LIMIT));
  if (done.size > 60) done.delete(done.keys().next().value);
  return done.get(key);
}

/** The requirements of a course are read from its words once, and kept until the catalogue changes. So many students together stay fast. */
const kept = new WeakMap();
async function rulesOf(pool, index, some) {
  let known = kept.get(index);
  if (!known) kept.set(index, known = new Map());
  const need = some.filter((row) => !known.has(row.id));
  if (need.length) {
    const country = new Map(need.map((row) => [row.id, row.school.country]));
    const { rows } = await pool.query(`SELECT p.id, p.name, p.level, p.duration, p.fee_text, p.fee_amount, p.fee_currency, p.intakes, p.eligibility, p.ielts, p.ielts_min_band, p.toefl, p.toefl_min_band, p.pte, p.pte_min_band, p.det, p.backlog_range, p.scholarship
      FROM catalog_programs p WHERE p.active AND p.id=ANY($1::text[])`, [need.map((row) => row.id)]);
    for (const row of rows) known.set(row.id, { rules: courseRules(row, country.get(row.id)), row: { id: row.id, name: row.name, level: row.level, duration: row.duration, fee_text: row.fee_text, ielts: row.ielts, intakes: row.intakes } });
  }
  return known;
}

/** `staff` adds the partner mark. A student never gets it. */
export async function matchesFor(pool, answers, { staff = false } = {}) {
  const wanted = subjects(answers.field), level = unsure(answers.level) ? "" : levelGroup(answers.level);
  const ask = [!answers.countries.length && "country", !level && "level", !wanted.length && "subject"].filter(Boolean);
  const student = readStudent(answers);
  if (ask.length) return { ask, missing: student.missing, top: [], medium: [], low: [], later: [], counts: { top: 0, medium: 0, low: 0, later: 0 } };
  const index = await catalogueIndex(pool), some = candidates(index, answers.countries, level, wanted);
  const [known, partners] = await Promise.all([rulesOf(pool, index, some), partnerIds(pool)]);
  const best = new Map();
  for (const { id, school, close } of some) {
    const read = known.get(id);
    if (!read) continue;
    const { row, rules } = read, result = judge(student, rules, school.country);
    // A course of exactly this subject goes before a near one with the same points.
    const item = { ...result, points: result.points + (close === 2 ? 3 : 0), id: row.id, university_id: school.ids[0], rank: school.rank, courses: school.courses.length, course: row.name, university: school.name, city: school.city, country: school.country, partner: school.ids.some((id) => partners.has(id)),
      facts: { id: row.id, name: row.name, level: row.level, duration: row.duration, fee_text: row.fee_text, ielts: row.ielts, intakes: row.intakes, scholarship: result.scholarship } };
    // One course for each university, its best one.
    const now = best.get(school);
    if (!now || inOrder(item, now) < 0) best.set(school, item);
  }
  const groups = inGroups([...best.values()]);
  const clean = (row) => { const { partner, ...rest } = row; return staff ? row : rest; };
  return { ask: [], missing: student.missing, ...Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.slice(0, SHOWN).map(clean)])), counts: Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.length])) };
}
