/** What a call result does to a lead. Used by the server to save it and by the screens to sort the list. */
export const CLOSING = ["wrong_number", "not_interested"];
/** Days until the next call, filled in for the telecaller. They can change it. */
export const NEXT_DAYS = { no_answer: 1, busy: 1, callback: 1, connected: 3, other: 1 };
export const UNDO_MINUTES = 10;
const indiaNow = (now) => new Date(now.getTime() + 330 * 60000).toISOString();
export const indiaDay = (now = new Date(), plus = 0) => indiaNow(new Date(now.getTime() + plus * 86400000)).slice(0, 10);
export const indiaTime = (now = new Date()) => indiaNow(now).slice(11, 16);
export const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ""));
const day = (value) => (value ? String(value).slice(0, 10) : "");

/** Closed means nobody has to call. With a date, it opens again by itself on that day. */
export const isClosed = (lead, now = new Date()) =>
  Boolean(lead.closed_at) && !(day(lead.next_follow_up_date) && day(lead.next_follow_up_date) <= indiaDay(now));

/**
 * Where a lead stands today. "call" groups: promised, active, late, new, today.
 * A lead called today waits until its next date, except when the promised time today has come.
 */
export function leadGroup(lead, now = new Date()) {
  const today = indiaDay(now), due = day(lead.next_follow_up_date);
  if (isClosed(lead, now)) return "closed";
  const promised = due === today && lead.next_follow_up_time && lead.next_follow_up_time <= indiaTime(now);
  // The person uploaded, saved or wrote something after the last call: the best moment to call.
  if (!promised && lead.last_contact_date && lead.step_at && new Date(lead.step_at) > new Date(lead.last_contact_date)) return "active";
  const calledToday = lead.last_contact_date && indiaDay(new Date(lead.last_contact_date)) === today;
  if (due) {
    if (due < today) return "late";
    if (due > today) return "later";
    if (lead.next_follow_up_time) return calledToday && lead.next_follow_up_time > indiaTime(now) ? "later" : "promised";
    return calledToday ? "later" : "today";
  }
  if (!lead.last_contact_date) return "new";
  // Called once, and nobody wrote when to call again.
  return calledToday ? "later" : "late";
}
export const CALL_GROUPS = ["promised", "active", "late", "new", "today"];
export const GROUP_NAMES = { promised: "Promised a callback today", active: "Did something since your last call", late: "Late", new: "New, nobody has called", today: "Due today" };
const HEAT = { hot: 0, warm: 1, cold: 2 };

/** The order in which to call people: the promise first, then the longest late, then the newest hope. */
export function callOrder(a, b, now = new Date()) {
  const ga = CALL_GROUPS.indexOf(leadGroup(a, now)), gb = CALL_GROUPS.indexOf(leadGroup(b, now));
  if (ga !== gb) return (ga < 0 ? 9 : ga) - (gb < 0 ? 9 : gb);
  return String(a.next_follow_up_time || "").localeCompare(String(b.next_follow_up_time || ""))
    || (HEAT[a.lead_status] ?? 1) - (HEAT[b.lead_status] ?? 1)
    || String(a.next_follow_up_date || a.created_at || "").localeCompare(String(b.next_follow_up_date || b.created_at || ""))
    || String(a.id).localeCompare(String(b.id));
}

const KEPT = ["last_contact_date", "next_follow_up_date", "next_follow_up_time", "lead_status", "lead_stage", "notes",
  "last_call_outcome", "last_note", "no_answer_count", "closed_at", "closed_reason"];
/** The fields a saved call changes. `call_undo` holds how they were, so one tap can take the call back. */
export function callPatch(before, { outcome, date, time, stamp, by, note }) {
  const closing = CLOSING.includes(outcome);
  return {
    last_contact_date: stamp,
    next_follow_up_date: date || null,
    next_follow_up_time: date && time ? time : null,
    last_call_outcome: outcome,
    last_note: String(note || "").trim() || before.last_note || null,
    no_answer_count: outcome === "no_answer" ? Number(before.no_answer_count || 0) + 1 : 0,
    closed_at: closing ? stamp : null,
    closed_reason: closing ? outcome : null,
    call_undo: { at: stamp, by: String(by), before: Object.fromEntries(KEPT.map((key) => [key, before[key] ?? null])) },
  };
}
export function undoProblem(lead, by, now = new Date()) {
  const undo = lead.call_undo;
  if (!undo || String(undo.by) !== String(by)) return "There is no call of yours to take back.";
  if (now.getTime() - new Date(undo.at).getTime() > UNDO_MINUTES * 60000) return `A call can be taken back for ${UNDO_MINUTES} minutes only.`;
  if (lead.last_contact_date !== undo.at) return "This lead changed after the call. Open it to correct it.";
  return "";
}
