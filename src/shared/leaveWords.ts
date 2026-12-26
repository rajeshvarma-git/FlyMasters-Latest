/** Why these leave dates cannot be sent, or an empty text. Dates are YYYY-MM-DD, so they compare as text. */
export function leaveProblem(from: string, to: string) {
  if (!from || !to) return "Choose the first and the last day.";
  return to < from ? "The last day is before the first day. Check the dates." : "";
}
export const countDays = (days: number | null | undefined) => days == null ? "days not recorded" : `${days} day${Number(days) === 1 ? "" : "s"}`;
