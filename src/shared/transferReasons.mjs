import { MIN_REASON, reasonProblem } from "./reasonRule.mjs";

/** Why work moves. Every request, approval and "no" needs one of these and a note in the person's own words. */
export const PRIVATE_REASON = "complaint";
export const ASK_REASONS = [
  { key: "student_asked", label: "Student asked for it", for: ["telecalling", "counseling", "branch"] },
  { key: "language", label: "Language", for: ["telecalling", "counseling"] },
  { key: "knows_better", label: "Knows this country or subject better", for: ["counseling"] },
  { key: "too_much_work", label: "Too much work", for: ["telecalling", "counseling"] },
  { key: "leave", label: "Leave or absent", for: ["telecalling", "counseling"] },
  { key: "lives_near", label: "Student lives near another branch", for: ["branch"] },
  { key: "left_company", label: "Left the company", for: ["telecalling", "counseling"], managers: true },
  { key: PRIVATE_REASON, label: "Complaint (private)", short: "Private reason", for: ["telecalling", "counseling", "branch"] },
  { key: "other", label: "Other", for: ["telecalling", "counseling", "branch"] },
];
export const YES_REASONS = [
  { key: "have_time", label: "We have time for this" },
  { key: "right_person", label: "Right person or branch" },
  { key: "yes_other", label: "Other" },
];
export const NO_REASONS = [
  { key: "no_time", label: "No time now" },
  { key: "better_stay", label: "Better with the present person" },
  { key: "wrong_choice", label: "Wrong person or branch" },
  { key: "no_other", label: "Other" },
];
const ALL = [...ASK_REASONS, ...YES_REASONS, ...NO_REASONS];
export const reasonsFor = (use, manager = false) => ASK_REASONS.filter((row) => row.for.includes(use) && (manager || !row.managers));
export const reasonLabel = (key) => { const row = ALL.find((item) => item.key === key); return row?.short || row?.label || ""; };

/** What is missing, or "". `list` is the reasons that fit this step. */
export function reasonMissing(code, note, list = ASK_REASONS) {
  if (!list.some((row) => row.key === code)) return "Choose a reason.";
  if (String(note ?? "").trim().length > 500) return "The note can have up to 500 letters.";
  return reasonProblem(note, "note");
}
/** The reason as one text for histories and alerts. The note of a complaint is never in it. */
export const reasonText = (code, note) => code === PRIVATE_REASON ? reasonLabel(code) : `${reasonLabel(code)}: ${String(note || "").trim()}`;
export { MIN_REASON };
