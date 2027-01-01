/**
 * What a student can report, and how fast it must be read.
 * private: only a Super Admin reads it, because it is about money or personal details.
 */
export const REPORT_REASONS = [
  { code: "no_answer", label: "Nobody answers me", level: "today" },
  { code: "wrong_information", label: "Wrong information", level: "today" },
  { code: "behaviour", label: "Bad behaviour", level: "now" },
  { code: "money", label: "Asked me for money outside the company", level: "now", private: true },
  { code: "privacy", label: "My personal details were shared", level: "now", private: true },
  { code: "application", label: "Problem with my documents or application", level: "today" },
  { code: "change_counselor", label: "I want another counselor", level: "today" },
  { code: "app", label: "The app does not work", level: "today" },
  { code: "other", label: "Something else", level: "today" },
];
/** Who it is about. The server finds the person, so the student never types a name or an id. */
export const REPORT_ABOUT = [
  { code: "counselor", label: "My counselor" },
  { code: "telecaller", label: "The person who calls me" },
  { code: "branch", label: "The branch office" },
  { code: "company", label: "Fly Masters, or the app" },
];
export const reportReason = (code) => REPORT_REASONS.find((r) => r.code === code) || null;
export const reasonLabel = (code) => reportReason(code)?.label || "Something else";
export const aboutLabel = (code) => REPORT_ABOUT.find((r) => r.code === code)?.label || "";
