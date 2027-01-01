/** A reason that explains something: for a rejection, a report or a transfer. */
export const MIN_REASON = 20;
export const reasonLength = (text) => String(text ?? "").trim().replace(/\s+/g, " ").length;
/** What is wrong with this reason, or "" when it is fine. */
export const reasonProblem = (text, what = "reason") =>
  reasonLength(text) < MIN_REASON ? `Write a ${what} of at least ${MIN_REASON} letters.` : "";
