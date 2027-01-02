import { callOutcomes } from "./callOutcomes.mjs";

const LONG_ID = /^(?:[a-z]+[-:])?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A stored ID, also with a prefix such as "user-". */
export const isLongId = (text: string) => LONG_ID.test(text);

/** A stored code as words: "not_interested" becomes "Not interested". A long ID becomes nothing. */
export function plainWords(code?: string | null) {
  const text = String(code ?? "").trim();
  if (!text || LONG_ID.test(text)) return "";
  const words = text.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const roles: Record<string, string> = { ai: "AI advisor", system: "Fly Masters", unknown: "" };
/** Who wrote or did something, in words staff use. Nothing when the role was not recorded. */
export function displayRole(role: string) {
  return role in roles ? roles[role] : role.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

const kinds: Record<string, string> = {
  outcome: "Call outcome", conversion: "Converted to student", transfer: "Work moved",
  "caller assigned": "Telecaller assigned",
  details: "Details changed", university: "University saved", "call time": "Chose a call time", "transfer request": "Transfer request",
};
/** The kind of event, as a heading. */
export const displayKind = (kind: string) => kinds[kind] || plainWords(kind);

/**
 * The heading of one event: who, their role, what kind. Each said once.
 * When nobody was recorded, or it was the platform itself, the name is Fly Masters.
 */
export function eventHeading(name: string | null | undefined, role: string, kind: string) {
  const roleLabel = displayRole(role || "");
  const who = String(name || "").trim();
  const nobody = !who || /^(unknown actor|system)$/i.test(who);
  const sameAsRole = who.toLowerCase() === roleLabel.toLowerCase();
  const person = nobody || sameAsRole ? [roleLabel || "Fly Masters"] : [who, roleLabel];
  return [...person, displayKind(kind)].filter(Boolean);
}

// What changed, as staff call it.
const fields: Record<string, string> = {
  status: "Assignment", lead_status: "Lead status", branch: "Branch",
  assigned_telecaller_id: "Telecaller", assigned_counselor_id: "Counselor",
};
const values: Record<string, string> = { unassigned: "Not assigned" };
const channels: Record<string, string> = { app: "Sent in the app", whatsapp: "Sent on WhatsApp", email: "Sent by email", sms: "Sent by SMS" };
const outcome = (code?: string) => callOutcomes.find(([key]) => key === code)?.[1] || plainWords(code);

/** One line about an event: a change of value, or what was said. Typed text is left as typed. */
export function describeEvent(d: Record<string, string>) {
  if (d.from || d.to || d.field) {
    const person = /_id$/.test(d.field || "");
    // A name when there is one. Never the stored ID.
    const side = (name?: string, raw?: string) =>
      name || (!raw ? "" : LONG_ID.test(raw) ? "Someone else" : values[raw] || plainWords(raw));
    const from = side(d.fromName, d.from), to = side(d.toName, d.to);
    const change = !from ? to : `${from} → ${to || (person ? "Nobody" : "None")}`;
    return [fields[d.field] || plainWords(d.field), change].filter(Boolean).join(": ");
  }
  return [d.text, d.document, outcome(d.value), channels[d.channel] || plainWords(d.channel), outcome(d.outcome), d.note].filter(Boolean).join(" · ");
}
