import { leadsCalledBy, studentsCounseledBy, type WorkLead } from "../../../shared/workload";
import { displayName } from "./utils";

/**
 * The Dashboard's "Employees" card: one row per person, with the open leads and the converted students
 * they hold. Counts come ONLY from @shared/workload, so they match the Transfer work screen.
 *
 * `store.telecallers` already lists counselors who can telecall, so the two lists are merged by person:
 * a counselor and a telecaller row are the same person when telecaller.id is the counselor's id or login
 * id (auth_user_id). A counselor holding an open lead holds it as its telecaller, under their login id,
 * which is why every id the person carries is counted.
 */
export interface EmployeeCounselor {
  id: string;
  auth_user_id?: string | null;
  first_name?: string;
  last_name?: string;
  email?: string;
  specializations?: string[] | null;
  suspended?: boolean;
}

export interface EmployeeTelecaller {
  id: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  is_active?: boolean;
  can_telecall?: boolean;
}

export interface EmployeeRow {
  id: string;
  name: string;
  /** "Telecaller", "Counselor · General", or "Counselor · also telecalls · UK, Canada" (holds open leads). */
  details: string;
  leads: number;
  /** Converted students they counsel. Only a counselor holds students; a telecaller only handles leads. */
  students: number;
  /** A counselor (shows a student count); false for a telecaller (leads only). */
  isCounselor: boolean;
  /** Access suspended. Shown only while they still hold work. */
  suspended: boolean;
}

/** "lead" / "leads": the word that goes after a count. */
export const unit = (n: number, word: string) => `${word}${n === 1 ? "" : "s"}`;

export function buildEmployeeRows(input: {
  counselors: EmployeeCounselor[];
  telecallers: EmployeeTelecaller[];
  leads: WorkLead[];
}): EmployeeRow[] {
  const { counselors, telecallers, leads } = input;
  const matched = new Set<string>();
  const rows: EmployeeRow[] = [];

  const row = (counselor: EmployeeCounselor | null, telecaller: EmployeeTelecaller | null): EmployeeRow => {
    const ids = [counselor?.id, counselor?.auth_user_id, telecaller?.id].filter(
      (value): value is string => value != null && value !== "",
    );
    const person = counselor || telecaller!;
    const isCounselor = Boolean(counselor) || Boolean(telecaller?.can_telecall);
    const leadCount = leadsCalledBy(leads, ids).length;
    const specs = (counselor?.specializations || []).filter(Boolean).join(", ") || "General";
    // The server lists EVERY active counselor among the telecallers (any of them may be given a lead), so
    // being on that list says nothing. "Also telecalls" means they hold open leads right now.
    const role = !isCounselor ? "Telecaller" : leadCount > 0 ? "Counselor · also telecalls" : "Counselor";
    return {
      id: String(counselor?.id ?? telecaller?.id),
      name: displayName(person.first_name, person.last_name, person.email || "User"),
      details: isCounselor ? `${role} · ${specs}` : role,
      leads: leadCount,
      students: isCounselor ? studentsCounseledBy(leads, ids).length : 0,
      isCounselor,
      suspended: Boolean(counselor?.suspended) || telecaller?.is_active === false,
    };
  };

  for (const counselor of counselors) {
    const own = new Set([counselor.id, counselor.auth_user_id].filter(Boolean).map(String));
    const telecaller = telecallers.find((t) => !matched.has(String(t.id)) && own.has(String(t.id))) || null;
    if (telecaller) matched.add(String(telecaller.id));
    rows.push(row(counselor, telecaller));
  }
  for (const telecaller of telecallers) {
    if (!matched.has(String(telecaller.id))) rows.push(row(null, telecaller));
  }

  return rows
    // A suspended person is hidden, unless they still hold work (then they are shown, marked).
    .filter((r) => !r.suspended || r.leads + r.students > 0)
    .sort((a, b) => b.leads + b.students - (a.leads + a.students) || a.name.localeCompare(b.name));
}
