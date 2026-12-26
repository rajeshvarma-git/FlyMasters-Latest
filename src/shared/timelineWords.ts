import { callOutcomes } from "./callOutcomes.mjs";

const roles: Record<string, string> = { ai: "AI advisor", system: "Fly Masters" };
/** Who wrote or did something, in words staff use. */
export function displayRole(role: string) {
  return roles[role] || role.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
}
const outcome = (code?: string) => callOutcomes.find(([key]) => key === code)?.[1] || code;
/** One line about an event: a change of value, or what was said. */
export function describeEvent(d: Record<string, string>) {
  if (d.from || d.to || d.field) return [d.field?.replaceAll("_", " "), (d.fromName || d.from || "None") + " → " + (d.toName || d.to || "None")].filter(Boolean).join(" · ");
  return [d.text, d.document, d.value, d.channel, outcome(d.outcome), d.note].filter(Boolean).join(" · ");
}
