// Leads from an Excel or CSV file. The browser reads the file; this checks each row and saves it.
// Every row stands alone: one bad row never stops the others, and a phone that is already known is never added twice.
import crypto from "crypto";
import { leadError, destinationsFor } from "../../src/shared/leadFields.mjs";
import { normalizePhone } from "../../src/shared/identity.mjs";
import { personMatch } from "./personMatch.mjs";

export const IMPORT_ROWS = 200;
const text = (value, max) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** One row of the file as a lead, or what is wrong with it. */
export function importRow(raw) {
  const row = {
    first_name: text(raw?.first_name, 80), last_name: text(raw?.last_name, 80), email: text(raw?.email, 200).toLowerCase(),
    field_of_interest: text(raw?.field_of_interest, 200), academic_score: text(raw?.academic_score, 60), notes: text(raw?.notes, 1000),
    preferred_countries: text(raw?.preferred_countries, 200).split(/[,;/]/).map((c) => c.trim()).filter(Boolean),
  };
  const phone = normalizePhone(text(raw?.phone, 40).replace(/\.0$/, ""));
  if (!phone) return { row, problem: "The phone number is missing or wrong." };
  row.phone = phone;
  const problem = leadError(row, true);
  // A country the app does not know must not lose the lead. It stays readable in the notes.
  if (problem && /countries/.test(problem)) {
    row.notes = [row.notes, `Country in the file: ${row.preferred_countries.join(", ")}`].filter(Boolean).join(". ");
    row.preferred_countries = [];
  } else if (problem) return { row, problem };
  if (row.email && !/^\S+@\S+\.\S+$/.test(row.email)) return { row, problem: "The email is not correct." };
  return { row };
}

/** Is this person already in the system? `seen` keeps the numbers of the file itself. */
export async function rowState(db, raw, seen) {
  const { row, problem } = importRow(raw);
  if (problem) return { state: "wrong", problem, row };
  if (seen.has(row.phone)) return { state: "repeat", problem: "This number is twice in the file.", row };
  seen.add(row.phone);
  const match = await personMatch(db, { email: row.email || null, phone: row.phone });
  return match ? { state: "known", problem: "This person is already in the app.", row } : { state: "new", row };
}

export function importedLead(row, { routing, telecallerId, source, now }) {
  return {
    ...routing, id: crypto.randomUUID(), user_id: crypto.randomUUID(), ...row, preferred_countries: destinationsFor(row),
    lead_status: "warm", lead_stage: "warm", lead_source: source, priority: "medium",
    assigned_telecaller_id: telecallerId || null, assigned_counselor_id: null,
    assigned_telecaller_at: telecallerId ? now : null, assigned_counselor_at: null,
    entity_type: "lead", status: telecallerId ? "assigned" : "new", created_at: now, updated_at: now,
  };
}
