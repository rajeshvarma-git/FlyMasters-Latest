// Puts courses in order for one student. The same rules for the student, the counselor and the telecaller.
// A condition is met, not met or not known. One test is never turned into another, and nothing is guessed.
import { readTests, testLine } from "./testScores.mjs";

export const POINTS = { marks: 25, test: 25, budget: 20, place: 15, scholarship: 15 };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PARTS = { listening: "listening", reading: "reading", writing: "writing", speaking: "speaking" };

/** 78%, 7.8 CGPA (of 10) or 3.2 of 4. A CGPA gives a range, because every university changes it to percent in its own way. */
export function readMarks(value) {
  const text = String(value || "").replace(/,/g, "."), n = Number(text.match(/\d+(?:\.\d+)?/)?.[0]);
  if (!(n > 0)) return null;
  if (/%|percent/i.test(text) || (n > 10 && n <= 100)) return n <= 100 ? { text: `${n}%`, low: n, high: n } : null;
  if (/\/\s*4\b|of 4\b|4\.0 scale/i.test(text)) return n <= 4 ? { text: `${n} of 4`, gpa: n } : null;
  return n > 4 && n <= 10 ? { text: `${n} CGPA`, low: n * 9, high: n * 10 } : null;
}
export function readBudget(value) {
  const hit = String(value || "").toLowerCase().replace(/,/g, "").match(/(\d+(?:\.\d+)?)(?:\s*(?:-|to)\s*(\d+(?:\.\d+)?))?\s*(lakhs?|lacs?|l\b|crores?|cr\b)?/);
  if (!hit || /[$£€]|usd|gbp|eur|cad|aud|dollar|pound|euro/i.test(String(value))) return null;
  const n = Number(hit[2] || hit[1]) * (/^cr/.test(hit[3] || "") ? 1e7 : hit[3] ? 1e5 : 1);
  return n >= 1e5 ? n : null;
}
export function readMonth(value) {
  const at = MONTHS.findIndex((name) => new RegExp(`\\b${name.slice(0, 3)}`, "i").test(String(value || "")));
  return at < 0 ? null : at + 1;
}
export function readBacklogs(value) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (/^(none|no|nil|zero|na|n\/a)\b/i.test(text)) return 0;
  const n = text.match(/\d+/)?.[0];
  return n === undefined ? null : Number(n);
}

/** The answers the matching uses. `missing` is what we should ask next, most useful first. */
export function readStudent(answers) {
  const tests = readTests(answers.test_scores, answers.english_test);
  const student = { marks: readMarks(answers.marks), tests: tests.filter((row) => !["GRE", "GMAT", "SAT"].includes(row.type)), exams: tests.filter((row) => ["GRE", "GMAT"].includes(row.type)).map((row) => row.type),
    month: readMonth(answers.intake), budget: readBudget(answers.budget), backlogs: readBacklogs(answers.backlogs), countries: answers.countries || [] };
  const missing = [!student.marks && "marks", !student.tests.length && "test", !student.month && "intake", !student.budget && "budget"].filter(Boolean);
  return { ...student, missing };
}

function testResult(student, rules) {
  const asked = Object.entries(rules.tests);
  if (!asked.length) return { state: "unknown", say: "We are checking the English score asked", who: "course" };
  const [name, rule] = asked[0], wants = (type, row) => `${type} ${row.need}${row.part ? `, no part below ${row.part}` : ""}`;
  if (!student.tests.length) return { state: "unknown", say: `Asks ${wants(name, rule)}. Add your score`, who: "student" };
  let worst = null;
  for (const mine of student.tests) {
    const need = rules.tests[mine.type];
    if (!need) continue;
    const parts = Object.entries(mine.parts).filter(([key]) => PARTS[key]);
    const weak = need.part ? parts.filter(([, value]) => value < need.part) : [];
    if (mine.score < need.need) worst ||= { state: "no", say: `You need ${mine.type} ${need.need}, you have ${mine.score}` };
    else if (weak.length) worst ||= { state: "no", say: `You need ${need.part} in ${PARTS[weak[0][0]]}, you have ${weak[0][1]}` };
    else if (need.unclear) worst ||= { state: "unknown", say: `Asks ${mine.type} ${need.need} and a lowest score for each part`, who: "course" };
    else if (need.part && parts.length < 4) worst ||= { state: "unknown", say: `Asks ${wants(mine.type, need)}. Add your score for each part`, who: "student" };
    else return { state: "yes", say: `${testLine({ type: mine.type, score: mine.score })} is enough` };
  }
  return worst || { state: "unknown", say: `Asks ${wants(name, rule)}. You have ${student.tests[0].type}`, who: "course" };
}
function marksResult({ marks }, { percent, gpa }) {
  if (!percent && !gpa) return { state: "unknown", say: "We are checking the marks asked", who: "course" };
  const asked = percent ? `${percent}%` : `GPA ${gpa} of 4`;
  if (!marks) return { state: "unknown", say: `Asks ${asked}. Add your marks`, who: "student" };
  if (percent && marks.low !== undefined) {
    if (marks.low >= percent) return { state: "yes", say: `${marks.text} is enough, ${percent}% asked` };
    if (marks.high < percent) return { state: "no", say: `You need ${percent}%, you have ${marks.text}` };
  }
  if (gpa && marks.gpa) return marks.gpa >= gpa ? { state: "yes", say: `${marks.text} is enough` } : { state: "no", say: `You need GPA ${gpa}, you have ${marks.gpa}` };
  return { state: "unknown", say: `${marks.text} against ${asked}`, who: "course" };
}
function monthResult({ month }, { months }) {
  if (!month) return null;
  if (!months.length) return { state: "unknown", say: "We are checking the start month", who: "course" };
  // August and September, or January and February, are one intake.
  const near = months.some((value) => value === month || (Math.min(value, month) % 7 === 1 && Math.abs(value - month) === 1));
  return near ? { state: "yes", say: `Starts in ${MONTHS[months.find((value) => Math.abs(value - month) <= 1) - 1]}` } : { state: "no", say: `Starts in ${months.map((value) => MONTHS[value - 1]).join(" or ")}, not in ${MONTHS[month - 1]}` };
}

/** One course for one student. */
export function judge(student, rules, country) {
  const marks = marksResult(student, rules), test = testResult(student, rules);
  const all = [marks, test, monthResult(student, rules)];
  if (rules.backlogs !== null) all.push(student.backlogs === null ? { state: "unknown", say: `Takes up to ${rules.backlogs} backlogs. Add your answer`, who: "student" }
    : student.backlogs <= rules.backlogs ? { state: "yes", say: "Your backlogs are accepted" } : { state: "no", say: `Takes up to ${rules.backlogs} backlogs, you have ${student.backlogs}` });
  if (rules.gre) all.push(student.exams.length ? { state: "yes", say: `You have ${student.exams[0]}` } : { state: "unknown", say: "We are checking if GRE is asked", who: "course" });
  const list = all.filter(Boolean), of = (state) => list.filter((row) => row.state === state);
  const give = (state, max) => (state === "yes" ? max : state === "no" ? 0 : max / 2);
  const budget = !student.budget || !rules.fee ? "unknown" : rules.fee <= student.budget ? "yes" : "no";
  const at = student.countries.indexOf(country);
  const points = give(marks.state, POINTS.marks) + give(test.state, POINTS.test) + give(budget, POINTS.budget)
    + (at === 0 || !student.countries.length ? POINTS.place : at > 0 ? POINTS.place / 2 : 0) + give(rules.scholarship === null ? "unknown" : rules.scholarship ? "yes" : "no", POINTS.scholarship);
  const no = of("no"), unknown = of("unknown");
  return { group: no.length > 1 ? "later" : no.length ? "low" : unknown.length ? "medium" : "top", points: Math.round(points),
    yes: of("yes").map((row) => row.say), no: no.map((row) => row.say), ask: unknown.filter((row) => row.who === "student").map((row) => row.say), check: unknown.filter((row) => row.who === "course").map((row) => row.say),
    budget, scholarship: rules.scholarship === true };
}

const ORDER = ["top", "medium", "low", "later"];
/** Best first: the group, then the points. A partner only decides between two equal ones. Then the name, so the list never jumps. */
export const inOrder = (a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || b.points - a.points || Number(Boolean(b.partner)) - Number(Boolean(a.partner))
  || a.university.localeCompare(b.university) || a.course.localeCompare(b.course);
/** Ten in "You are eligible". The other eligible ones come first in the next group. */
export function inGroups(rows) {
  const sorted = [...rows].sort(inOrder), top = sorted.filter((row) => row.group === "top");
  return { top: top.slice(0, 10), medium: [...top.slice(10), ...sorted.filter((row) => row.group === "medium")], low: sorted.filter((row) => row.group === "low"), later: sorted.filter((row) => row.group === "later") };
}
