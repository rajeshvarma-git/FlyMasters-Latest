export function displayName(first?: string, last?: string, fallback = "User") {
  const name = [first, last].filter(Boolean).join(" ").trim();
  return name || fallback;
}

export function initials(first?: string, last?: string, email?: string) {
  const a = first?.[0] || email?.[0] || "U";
  const b = last?.[0] || "";
  return (a + b).toUpperCase();
}

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function counselorLabel(
  counselors: Array<{ id: string; auth_user_id?: string | null; first_name?: string; last_name?: string; email?: string }>,
  id?: string | null,
) {
  if (!id) return "Unassigned";
  const found = counselors.find((row) => row.id === id || row.auth_user_id === id);
  if (!found) return "Counselor";
  return displayName(found.first_name, found.last_name, found.email || "Counselor");
}

/** Counselor on an application: the one who started it, else the one assigned to the student (matched by id or email). */
export function applicationCounselorLabel(
  counselors: Array<{ id: string; auth_user_id?: string | null; first_name?: string; last_name?: string; email?: string }>,
  leads: Array<{ id: string; user_id?: string | null; email?: string | null; assigned_counselor_id?: string | null }>,
  app: { user_id: string; counselor_id?: string | null; student_email?: string | null },
) {
  const email = String(app.student_email || "").trim().toLowerCase();
  const lead = leads.find((row) => row.user_id === app.user_id || row.id === app.user_id)
    || (email ? leads.find((row) => String(row.email || "").trim().toLowerCase() === email) : undefined);
  const known = (id?: string | null) => Boolean(id && counselors.some((row) => row.id === id || row.auth_user_id === id));
  const id = known(app.counselor_id) ? app.counselor_id : known(lead?.assigned_counselor_id) ? lead?.assigned_counselor_id : app.counselor_id || lead?.assigned_counselor_id;
  return counselorLabel(counselors, id);
}

export function telecallerLabel(
  telecallers: Array<{ id: string; auth_user_id?:string|null; user_id?:string|null; first_name?: string; last_name?: string; email?: string }>,
  id?: string | null,
) {
  if (!id) return "Unassigned";
  const found = telecallers.find((row) => row.id === id || row.auth_user_id === id || row.user_id === id);
  if (!found) return "Telecaller";
  return displayName(found.first_name, found.last_name, found.email || "Telecaller");
}

export function formatWhen(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeCountry(value: string) {
  return value.trim().toLowerCase();
}

export function suggestCounselorForCountries(
  counselors: Array<{ id: string; auth_user_id?: string | null; first_name?: string; last_name?: string; email?: string; specializations?: string[]; is_active?: boolean }>,
  countries: string[],
) {
  const targets = countries.map(normalizeCountry).filter(Boolean);
  if (!targets.length) return null;

  let best: (typeof counselors)[number] | null = null;
  let bestScore = 0;

  for (const counselor of counselors.filter((row) => row.is_active !== false)) {
    const specs = (counselor.specializations || []).map(normalizeCountry);
    let score = 0;
    for (const target of targets) {
      if (specs.some((spec) => spec === target || spec.includes(target) || target.includes(spec))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = counselor;
    }
  }

  return best;
}

export function isConvertedStudent(lead: { entity_type?: string; lead_status?: string; lead_stage?: string }) {
  return lead.entity_type === "student" || lead.lead_status === "converted" || lead.lead_stage === "converted";
}

/** Open lead with a telecaller or counselor — either owner satisfies first contact. */
export function openLeadHasOwner(lead: {
  assigned_telecaller_id?: string | null;
  assigned_counselor_id?: string | null;
}) {
  return Boolean(lead.assigned_telecaller_id || lead.assigned_counselor_id);
}

/** Open lead still waiting for a telecaller or counselor. */
export function openLeadNeedsOwner(lead: {
  entity_type?: string;
  lead_status?: string;
  assigned_telecaller_id?: string | null;
  assigned_counselor_id?: string | null;
}) {
  if (isConvertedStudent(lead)) return false;
  return !openLeadHasOwner(lead);
}

/** Whether this record should appear on assignment queues. */
export function leadNeedsAssignment(lead: {
  entity_type?: string;
  lead_status?: string;
  assigned_telecaller_id?: string | null;
  assigned_counselor_id?: string | null;
}) {
  if (isConvertedStudent(lead)) return !lead.assigned_counselor_id;
  return !openLeadHasOwner(lead);
}

const PORTAL_SOURCES = new Set(["student_site", "student_chat"]);

export function isPortalSignup(lead: { lead_source?: string }) {
  return PORTAL_SOURCES.has(String(lead.lead_source || ""));
}

export function isWhatsAppLead(lead: { lead_source?: string; whatsapp_number?: string }) {
  return lead.lead_source === "whatsapp" || Boolean(lead.whatsapp_number);
}

export function leadSourceLabel(lead: { lead_source?: string; user_id?: string }) {
  if (lead.lead_source === "whatsapp") return "WhatsApp";
  if (lead.lead_source === "admin_created") return "Created by admin";
  if (lead.lead_source === "telecaller_manual") return "Created by telecaller";
  if (isPortalSignup(lead)) return "Self sign-up";
  return (lead.lead_source || "Unknown source").replace(/_/g, " ");
}

export function personName(
  people: Array<{ user_id?: string; id?: string; first_name?: string; last_name?: string; email?: string }>,
  id?: string | null,
) {
  if (!id) return "Unknown";
  const found = people.find((row) => row.user_id === id || row.id === id);
  return found ? displayName(found.first_name, found.last_name, found.email || "Student") : "Student";
}

/**
 * A counselor is referenced by either its own id or its auth_user_id, depending on
 * whether the row came from counselor_users or from the auth/roles tables.
 */
export function counselorOwns(
  counselor: { id: string; auth_user_id?: string | null },
  counselorId?: string | null,
) {
  if (!counselorId) return false;
  return counselorId === counselor.id || (counselor.auth_user_id ? counselorId === counselor.auth_user_id : false);
}

/**
 * Documents, applications, shortlists and conversations key off a student id that may
 * be either the lead's user_id or the lead's own id. Always check both.
 */
/** A shortlist belongs to the student by id (user_id or lead id) or, failing that, by email. */
export function ownsShortlist(student: { id: string; user_id?: string; email?: string | null }, row: { student_id?: string | null; student_email?: string | null }) {
  if (studentOwns(student, row.student_id)) return true;
  const a = String(student.email || "").trim().toLowerCase();
  const b = String(row.student_email || "").trim().toLowerCase();
  return Boolean(a && b && a === b);
}

export function studentOwns(student: { id: string; user_id?: string }, ownerId?: string | null) {
  if (!ownerId) return false;
  return ownerId === student.user_id || ownerId === student.id;
}