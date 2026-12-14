import type { Counselor, Lead } from "./types";
import { canTakeWork } from "./telecallerChoices";

// A calling assignment is never a reason to remove a counselor from this list.
export function counselorChoices(rows: Counselor[], branch?: string | null) {
  return rows.filter(row => canTakeWork(row) && (!branch || row.branch_ids?.includes(branch)));
}

export function caseById(rows: Lead[], key: string) {
  const exact = rows.find(row => row.id === key);
  if (exact) return exact;
  const matches = rows.filter(row => row.user_id === key);
  return matches.length === 1 ? matches[0] : null;
}
