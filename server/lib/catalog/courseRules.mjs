// What one course asks for, read from the university's own columns and words.
// Only a clear statement counts. Anything else is "not known", and a counselor checks it.
const inside = (value, min, max) => { const n = Number(String(value ?? "").replace(/[^\d.]/g, "")); return n >= min && n <= max ? Math.round(n * 100) / 100 : null; };
const first = (text, patterns, min, max) => {
  for (const pattern of patterns) for (const hit of text.matchAll(pattern)) { const value = inside(hit[1], min, max); if (value !== null) return value; }
  return null;
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SEASON = { fall: [8, 9], autumn: [9], spring: [1], winter: [1], summer: [5, 6] };
export function monthsOf(intakes) {
  const out = new Set();
  for (const entry of (Array.isArray(intakes) ? intakes : []).flatMap((value) => String(value).toLowerCase().split(/[/,;]/))) {
    const named = [...entry.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/g)].map((hit) => MONTHS.indexOf(hit[1]) + 1);
    for (const month of named.length ? named : Object.entries(SEASON).flatMap(([word, list]) => (entry.includes(word) ? list : []))) out.add(month);
  }
  return [...out].sort((a, b) => a - b);
}

const CURRENCY = { usa: "USD", uk: "GBP", canada: "CAD", australia: "AUD", "new zealand": "NZD", ireland: "EUR", germany: "EUR", france: "EUR", italy: "EUR", netherlands: "EUR", spain: "EUR", finland: "EUR" };
/** Rupees for one unit, rounded, November 2026. Used only to put courses in order, never shown as a price. */
const RUPEES = { USD: 94, GBP: 126, EUR: 105, CAD: 67, AUD: 65, INR: 1 };
export function feeInRupees(course, country) {
  const text = String(course.fee_text || "");
  if (/per\s+(credit|unit|semester|term|trimester|month|hour)/i.test(text)) return null;
  const currency = /£/.test(text) ? "GBP" : /€/.test(text) ? "EUR" : course.fee_currency || text.match(/\b(USD|GBP|EUR|CAD|AUD|NZD|INR)\b/)?.[1] || CURRENCY[String(country || "").toLowerCase()];
  const amount = Number(course.fee_amount) || Number(text.replace(/,/g, "").match(/\d+(?:\.\d+)?/)?.[0]);
  return RUPEES[currency] && amount >= 500 && amount < 1e6 ? Math.round(amount * RUPEES[currency]) : null;
}

export function courseRules(course, country) {
  const text = String(course.eligibility || "").replace(/\s+/g, " ");
  const english = (column, band, words, min, max, low = min) => {
    const need = inside(column, min, max) ?? first(text, words.map((word) => new RegExp(`\\b${word}\\b[^.;,\\d]{0,40}(\\d{1,3}(?:\\.\\d)?)(?!\\d|\\s*%)`, "gi")), min, max);
    if (need === null) return null;
    const part = inside(band, low, max);
    return { need, part: part !== null && part <= need ? part : null };
  };
  const ielts = english(course.ielts, course.ielts_min_band, ["ielts"], 4, 9);
  if (ielts && ielts.part === null) {
    const near = text.slice(Math.max(0, text.search(/ielts/i))).slice(0, 170).replace(/(?<=.{6})\b(?:toefl|pte|cael|melab|duolingo|det|gpa|sat|cae|cpe|cambridge|pearson)\b.*/i, "");
    const part = first(near, [/\b(?:no|any|each|every|all)\s+(?:individual\s+|other\s+|single\s+|test\s+|sub-?)*(?:band(?:ing)?|component|element|section|skill|subtest|module|part|area|score|grade)s?\D{0,40}(\d(?:\.\d)?)/gi, /(\d(?:\.\d)?)\s*(?:bands?\s*)?(?:in\s+|for\s+)?(?:each|any|every|all)\b/gi], 4, 9);
    if (part !== null && part <= ielts.need) ielts.part = part;
    // It says something about the parts, but not clearly. Then nobody is told "enough".
    else if (/\b(each|every|any|reading|writing|speaking|listening|sub-?score|lower than|less than)\b/i.test(near.slice(0, 110))) ielts.unclear = true;
  }
  const masters = !/bachelor|under|associate|foundation|level/i.test(String(course.level || ""));
  const percent = first(text.replace(/\d{2}\s*%?\s*(?:-|–|to)\s*\d{2}\s*%/g, "").replace(/\d{2}\s*%\s*(?:\([^)]*\)\s*)?in\s+(?!any|best|graduation|bachelor|your|under|relevant|their|a |an |the )/gi, ""), [/(?:minimum|min\.?|at least|average of|overall of|with)\s*(?:an?\s+)?(?:overall\s+|aggregate\s+|average\s+|score\s+|of\s+)*(\d{2}(?:\.\d)?)\s*%/gi,
    /(\d{2}(?:\.\d)?)\s*%\s*(?:\([^)]{0,12}\)\s*)?(?:or\s+(?:above|higher|more)|and above|overall|average|aggregate|marks)/gi], 45, 90);
  // Other countries count a GPA out of 5, 7 or 9, so only the USA and Canada are read as "of 4".
  const gpa = percent === null && /^(usa|canada)$/i.test(country) ? first(text.replace(/average gpa\D{0,8}[\d.]+/gi, ""), [/\bgpa\b\D{0,32}([1-4](?:\.\d{1,2})?)(?![\d.%])/gi, /([1-4]\.\d{1,2})\s*(?:cumulative\s+)?gpa\b/gi], 1.5, 3.99) : null;
  const backlogs = String(course.backlog_range || "").match(/^\s*\d+\s*(?:-|to)\s*(\d+)/)?.[1] ?? (/no backlogs (?:are )?(?:accepted|allowed)/i.test(text) ? 0 : text.match(/(?:no more than|maximum(?: of)?|up to)\s*(\d+)\s*backlogs?/i)?.[1] ?? text.match(/backlogs?\W{0,4}no more than\s*(\d+)/i)?.[1]);
  const scholarship = String(course.scholarship || "").trim();
  return {
    tests: Object.fromEntries(Object.entries({
      IELTS: ielts,
      TOEFL: english(course.toefl, course.toefl_min_band, ["toefl ?ibt", "ibt toefl", "ibt"], 45, 120, 10),
      PTE: english(course.pte, course.pte_min_band, ["pte(?: academic)?"], 30, 90, 30),
      Duolingo: english(course.det, null, ["duolingo", "det"], 70, 160),
    }).filter(([, rule]) => rule)),
    percent, gpa, backlogs: backlogs === undefined ? null : Number(backlogs),
    gre: masters && /\bGRE\b/.test(text) && !/(?:not require|no|without|waive|optional)[^.;]{0,30}\bGRE\b|\bGRE\b[^.;]{0,40}(?:not required|waive|optional|not needed)/i.test(text),
    months: monthsOf(course.intakes), fee: feeInRupees(course, country),
    scholarship: /^(no|n|0)$/i.test(scholarship) ? false : scholarship ? true : null,
  };
}
