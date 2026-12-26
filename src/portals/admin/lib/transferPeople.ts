import { displayName, isConvertedStudent } from "@admin/lib/utils";

type LeadLike = { id: string; first_name?: string; last_name?: string; email?: string; entity_type?: string; lead_status?: string; lead_stage?: string };
type UserLike = { id: string; first_name?: string; last_name?: string; email?: string };
export type TransferLike = { lead_ids?: string[]; requested_by?: string; requested_by_name?: string | null };

/** The students or leads a transfer request is about: a name for each, and its record page when the approver can see it. */
export function transferRecords(request: TransferLike, leads: LeadLike[]) {
  return (request.lead_ids ?? []).map((id) => {
    const lead = leads.find((row) => String(row.id) === String(id));
    if (!lead) return { id, name: "A record outside your view", href: null as string | null, student: false };
    const student = isConvertedStudent(lead);
    return { id, name: displayName(lead.first_name, lead.last_name, lead.email || "Unnamed record"), href: (student ? "/students/" : "/leads/") + encodeURIComponent(lead.id), student };
  });
}

const ROLE_WORDS = new Set(["super_admin", "admin", "branch_head", "counselor", "telecaller", "accountant", "partner", "student"]);

/** Who asked for the transfer, as a person: their name, else their email. Never a role word or an ID. */
export function askedBy(request: TransferLike, users: UserLike[]) {
  const person = users.find((row) => String(row.id) === String(request.requested_by));
  const named = person && displayName(person.first_name, person.last_name, person.email || "");
  if (named) return named;
  const saved = String(request.requested_by_name ?? "").trim();
  return saved && !ROLE_WORDS.has(saved.toLowerCase()) ? saved : "a staff member";
}
