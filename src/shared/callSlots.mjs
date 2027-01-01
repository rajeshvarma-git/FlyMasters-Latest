import { indiaDay, indiaTime } from "./callRules.mjs";

/** When a person who is not a student yet can choose a call: Monday to Saturday, in office hours, India time. */
export const CALL_HOURS = ["10:00", "11:00", "12:00", "14:00", "15:00", "16:00", "17:00", "18:00"];
const DAYS = 6;

/** The next open days and the times still free to choose on each. Today only offers times at least an hour away. */
export function callDays(now = new Date()) {
  const soon = new Date(now.getTime() + 3600000), out = [];
  for (let plus = 0; out.length < DAYS; plus++) {
    const date = indiaDay(now, plus);
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) continue;
    const times = CALL_HOURS.filter((time) => date > indiaDay(soon) || (date === indiaDay(soon) && time >= indiaTime(soon)));
    if (times.length) out.push({ date, times });
  }
  return out;
}
export const canCall = (date, time, now = new Date()) => callDays(now).some((day) => day.date === date && day.times.includes(time));
/** A planned call the person can still expect. A promise that has passed is never shown as a plan. */
export function plannedCall(lead, now = new Date()) {
  const date = String(lead.next_follow_up_date || "").slice(0, 10), time = lead.next_follow_up_time || "";
  if (!date || lead.closed_at || date < indiaDay(now) || (date === indiaDay(now) && time && time < indiaTime(new Date(now.getTime() - 3600000)))) return null;
  return { date, time };
}
