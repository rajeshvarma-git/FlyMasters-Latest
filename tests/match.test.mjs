import test from "node:test";
import assert from "node:assert/strict";
import { courseRules } from "../server/lib/catalog/courseRules.mjs";
import { subjects } from "../server/lib/catalog/matching.mjs";
import { inGroups, judge, readBacklogs, readBudget, readMarks, readStudent } from "../src/shared/match.mjs";
import { overallOf, readTests, scoreProblem, testLine } from "../src/shared/testScores.mjs";

const four = (l, r, w, s) => ({ listening: l, reading: r, writing: w, speaking: s });
test("each test has its own parts and limits", () => {
  assert.equal(overallOf("IELTS", four("7", "6.5", "6", "6.5")), 6.5);
  assert.equal(overallOf("IELTS", four(6.5, 6.5, 5, 7)), 6.5, "6.25 goes up");
  assert.equal(overallOf("TOEFL", four(25, 25, 25, 25)), 100);
  assert.equal(overallOf("PTE", four(60, 60, 60, 60)), null, "PTE prints its own overall");
  assert.equal(scoreProblem({ type: "IELTS", score: "6.5", parts: four("7", "6.5", "6", "6.5") }), "");
  assert.match(scoreProblem({ type: "IELTS", score: "9.5" }), /0 to 9/);
  assert.match(scoreProblem({ type: "IELTS", score: "6.3" }), /half steps/);
  assert.match(scoreProblem({ type: "IELTS", score: "8", parts: four("6", "6", "6", "6") }), /make 6/);
  assert.match(scoreProblem({ type: "PTE", score: "95" }), /10 to 90/);
  assert.match(scoreProblem({ type: "GRE", score: "310", parts: { verbal: "180" } }), /130 to 170/);
  assert.equal(scoreProblem({ type: "GMAT", score: "655" }), "");
  const line = testLine({ type: "TOEFL 2026", score: "4.5", parts: four("5", "4.5", "4", "4.5") });
  assert.deepEqual(readTests([], line), [{ type: "TOEFL 2026", score: 4.5, parts: four(5, 4.5, 4, 4.5) }], "what is written is read back the same");
  assert.deepEqual(readTests([], "IELTS 7")[0], { type: "IELTS", score: 7, parts: {} });
  assert.deepEqual(readTests([], "Not taken"), []);
});

test("what a course asks is read from clear words only", () => {
  const rules = (eligibility, rest = {}, country = "UK") => courseRules({ level: "masters", eligibility, ...rest }, country);
  assert.deepEqual(rules("Bachelor with minimum 60%. IELTS 6.5 with no band less than 6.0, PTE 62").tests, { IELTS: { need: 6.5, part: 6 }, PTE: { need: 62, part: null } });
  assert.equal(rules("Bachelor with minimum 60%").percent, 60);
  assert.equal(rules("55% to 60% or above").percent, null, "a range is not one number");
  assert.equal(rules("a minimum of 50% in Senior Mathematics").percent, null, "one subject is not the marks");
  assert.equal(rules("Average GPA 3.49", {}, "USA").gpa, null, "an average is not a minimum");
  assert.equal(rules("GPA: 3.0", {}, "USA").gpa, 3);
  assert.equal(rules("GPA of 4.0 on a 7 point scale", {}, "Australia").gpa, null);
  assert.equal(rules("Transcripts, IELTS, TOEFL, PTE scores").tests.IELTS, undefined);
  assert.equal(rules("", { ielts: "79" }).tests.IELTS, undefined, "a wrong number in the file is left out");
  assert.equal(rules("IELTS 6.5, 7.0 in writing").tests.IELTS.unclear, true);
  assert.equal(rules("Test scores: GRE, TOEFL").gre, true);
  assert.equal(rules("GRE is not required").gre, false);
  assert.equal(rules("", { backlog_range: "0 - 15" }).backlogs, 15);
  assert.deepEqual(rules("", { intakes: ["Fall (Aug)", "Spring (Jan)"] }).months, [1, 8]);
  assert.equal(rules("", { fee_text: "£20000 (Annual cost)" }).fee, 20000 * 126);
  assert.equal(rules("", { fee_text: "$916 (Per Credit Hour)" }, "USA").fee, null);
});

const answers = { marks: "72%", english_test: "IELTS 6.5 (L 7, R 6.5, W 6, S 6.5)", intake: "September 2027", budget: "25 lakh rupees", backlogs: "None", countries: ["UK"] };
const course = (over = {}) => ({ tests: { IELTS: { need: 6.5, part: 6 } }, percent: 60, gpa: null, backlogs: null, gre: false, months: [9], fee: 2000000, scholarship: true, ...over });
test("met, not met or not known, and never a guess", () => {
  const me = readStudent(answers), look = (over, who = me) => judge(who, course(over), "UK");
  assert.equal(look().group, "top");
  assert.equal(look().points, 100);
  assert.equal(look({ percent: null }).group, "medium", "an unknown condition is not met");
  const low = look({ tests: { IELTS: { need: 7, part: 6 } } });
  assert.deepEqual([low.group, low.no], ["low", ["You need IELTS 7, you have 6.5"]]);
  assert.deepEqual(look({ tests: { IELTS: { need: 6.5, part: 6.5 } } }).no, ["You need 6.5 in writing, you have 6"]);
  assert.equal(look({ tests: { IELTS: { need: 7, part: 6 } }, percent: 80 }).group, "later");
  assert.equal(look({ tests: { PTE: { need: 60, part: null } } }).group, "medium", "one test is never turned into another");
  assert.equal(look({ fee: 9000000 }).group, "top", "the budget never removes a course");
  assert.ok(look({ fee: 9000000 }).points < look().points);
  assert.equal(look({ months: [8] }).group, "top", "August and September are one intake");
  assert.equal(look({ months: [1] }).group, "low");
  assert.equal(look({}, readStudent({ ...answers, english_test: "IELTS 6.5" })).group, "medium", "the parts are asked and not known");
  assert.equal(look({}, readStudent({ ...answers, marks: "6.4 CGPA" })).group, "medium", "a CGPA near the line is for the counselor");
  assert.equal(look({}, readStudent({ ...answers, marks: "7.8 CGPA" })).group, "top");
  assert.equal(look({}, readStudent({ ...answers, marks: "5.5 CGPA" })).group, "low");
  assert.equal(look({ backlogs: 5 }, readStudent({ ...answers, backlogs: "7" })).group, "low");
  assert.deepEqual(readStudent({ countries: ["UK"] }).missing, ["marks", "test", "intake", "budget"]);
});
test("answers are read as people write them", () => {
  assert.equal(readMarks("78%").low, 78); assert.equal(readMarks("78").low, 78); assert.equal(readMarks("3.2/4").gpa, 3.2); assert.equal(readMarks("Results pending"), null);
  assert.equal(readBudget("25 lakh rupees"), 2500000); assert.equal(readBudget("20-25 lakhs"), 2500000); assert.equal(readBudget("$30000"), null); assert.equal(readBudget("25"), null);
  assert.equal(readBacklogs("None"), 0); assert.equal(readBacklogs(""), null);
  assert.deepEqual(subjects("CSE, Not sure"), ["computer science"]);
});
test("the group comes first, then the points, and a partner only decides between two equal ones", () => {
  const row = (university, group, points, partner = false) => ({ university, course: "MSc", group, points, partner });
  const names = (rows) => rows.map((item) => item.university);
  const groups = inGroups([row("B", "top", 80), row("A", "top", 80), row("C", "top", 80, true), row("D", "top", 90), row("E", "low", 99)]);
  assert.deepEqual(names(groups.top), ["D", "C", "A", "B"]);
  assert.deepEqual(names(groups.low), ["E"]);
  const many = inGroups(Array.from({ length: 12 }, (_, n) => row(String.fromCharCode(65 + n), "top", 50)));
  assert.deepEqual([many.top.length, names(many.medium)], [10, ["K", "L"]]);
});
