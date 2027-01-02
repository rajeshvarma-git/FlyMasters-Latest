// Every test with its own parts and limits. Checked with ets.org and pearsonpte.com on 2 January 2027.
const four = [["listening", "Listening", "L"], ["reading", "Reading", "R"], ["writing", "Writing", "W"], ["speaking", "Speaking", "S"]];
const same = (min, max, step) => four.map(([key, label, short]) => ({ key, label, short, min, max, step }));
export const TESTS = {
  IELTS: { parts: same(0, 9, 0.5), overall: { min: 0, max: 9, step: 0.5 } },
  TOEFL: { parts: same(0, 30, 1), overall: { min: 0, max: 120, step: 1 }, note: "For a test before 21 January 2026" },
  "TOEFL 2026": { parts: same(1, 6, 0.5), overall: { min: 1, max: 6, step: 0.5 }, note: "For a test from 21 January 2026" },
  PTE: { parts: same(10, 90, 1), overall: { min: 10, max: 90, step: 1 } },
  Duolingo: { parts: same(10, 160, 5), overall: { min: 10, max: 160, step: 5 } },
  GRE: { parts: [{ key: "verbal", label: "Verbal", short: "V", min: 130, max: 170, step: 1 }, { key: "quant", label: "Quantitative", short: "Q", min: 130, max: 170, step: 1 }, { key: "writing", label: "Writing", short: "W", min: 0, max: 6, step: 0.5 }], overall: { min: 260, max: 340, step: 1 } },
  GMAT: { parts: [{ key: "quant", label: "Quantitative", short: "Q", min: 60, max: 90, step: 1 }, { key: "verbal", label: "Verbal", short: "V", min: 60, max: 90, step: 1 }, { key: "data", label: "Data Insights", short: "D", min: 60, max: 90, step: 1 }], overall: { min: 205, max: 805, step: 10 } },
  SAT: { parts: [{ key: "reading", label: "Reading and Writing", short: "R", min: 200, max: 800, step: 10 }, { key: "math", label: "Math", short: "M", min: 200, max: 800, step: 10 }], overall: { min: 400, max: 1600, step: 10 } },
};
export const ENGLISH = ["IELTS", "TOEFL 2026", "TOEFL", "PTE", "Duolingo"];
const number = (value) => (/^\s*\d+(\.\d+)?\s*$/.test(String(value ?? "")) ? Number(value) : NaN);
const fits = (rule, value) => value >= rule.min && value <= rule.max && Number.isInteger(Math.round((value - rule.min) / rule.step * 1e6) / 1e6);

/** The overall score, where the test itself works it out from the parts. Otherwise the student types it. */
export function overallOf(type, parts = {}) {
  const test = TESTS[type], values = test?.parts.map((part) => number(parts[part.key])) || [];
  if (!values.length || values.some(Number.isNaN)) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  if (type === "IELTS" || type === "TOEFL 2026") return Math.floor(sum / 4 * 2 + 0.5) / 2;
  if (type === "TOEFL" || type === "SAT") return sum;
  if (type === "GRE") return values[0] + values[1];
  return null;
}
/** What is wrong, in one line, or nothing. */
export function scoreProblem({ type, score, parts = {} } = {}) {
  const test = TESTS[type];
  if (!test) return "Choose a test from the list.";
  for (const part of test.parts) {
    if (parts[part.key] === undefined || parts[part.key] === "") continue;
    if (!fits(part, number(parts[part.key]))) return `${part.label}: ${part.min} to ${part.max}${part.step === 0.5 ? ", half steps" : part.step > 1 ? `, steps of ${part.step}` : ""}.`;
  }
  const { overall } = test;
  // GMAT totals end in 5 and GRE has no official total, so only the limits are checked there.
  if (!fits(overall, number(score))) return `Overall: ${overall.min} to ${overall.max}${overall.step === 0.5 ? ", half steps" : overall.step > 1 ? `, steps of ${overall.step}` : ""}.`;
  const sum = overallOf(type, parts);
  if (sum !== null && sum !== number(score)) return `These parts make ${sum} overall. Please check the numbers.`;
  return "";
}
/** "IELTS 6.5 (L 7, R 6.5, W 6, S 6.5)" */
export function testLine({ type, score, parts = {} }) {
  const list = (TESTS[type]?.parts || []).filter((part) => parts[part.key] !== undefined && parts[part.key] !== "").map((part) => `${part.short} ${parts[part.key]}`);
  return `${type} ${score}${list.length ? ` (${list.join(", ")})` : ""}`;
}
/** The saved tests, or the one sentence answered in the first questions. */
export function readTests(saved, answer = "") {
  const tests = (Array.isArray(saved) ? saved : []).filter((row) => row?.type && !Number.isNaN(number(row.score)))
    .map((row) => ({ type: /^toefl/i.test(row.type) ? (Number(row.score) <= 6 ? "TOEFL 2026" : "TOEFL") : row.type, score: Number(row.score), parts: Object.fromEntries(Object.entries(row.parts || {}).filter(([, value]) => !Number.isNaN(number(value))).map(([key, value]) => [key, Number(value)])) }));
  const names = [["IELTS", /\bielts\b/i], ["TOEFL", /\btoefl\b/i], ["PTE", /\bpte\b/i], ["Duolingo", /\b(duolingo|det)\b/i]];
  for (const [name, pattern] of names) {
    const at = String(answer || "").search(pattern);
    if (at < 0 || tests.some((row) => row.type.startsWith(name))) continue;
    const rest = String(answer).slice(at).replace(/^\w+( ibt| academic)?/i, "").replace(/^ 2026(?= )/, "");
    const score = Number(rest.match(/^\D{0,12}(\d+(?:\.\d+)?)/)?.[1]);
    const type = name === "TOEFL" && score <= 6 ? "TOEFL 2026" : name;
    if (!(score >= TESTS[type].overall.min && score <= TESTS[type].overall.max)) continue;
    const inside = rest.match(/\(([^)]*)\)/)?.[1] || "";
    const parts = Object.fromEntries(TESTS[type].parts.flatMap((part) => { const hit = inside.match(new RegExp(`\\b${part.short} (\\d+(?:\\.\\d+)?)`)); return hit ? [[part.key, Number(hit[1])]] : []; }));
    tests.push({ type, score, parts });
  }
  return tests;
}
