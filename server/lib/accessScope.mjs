import { switchCached } from "./switches.mjs";
import { pool } from "./db.mjs";
// ACCESS-03B: who is limited to which branches.
//
// One pure decision shared by the staff API (branchScope middleware) and the student app's
// generic data API, so the two cannot disagree.
//
// Only an explicit all-branches opt-in widens Admin access. Super Admin stays global.
const SCOPED_ALWAYS = ["branch_head", "counselor", "telecaller", "accountant"];

// Super Admin switch "admin_all_branches" (Controls & activity). Until it is flipped once, the old
// ADMIN_ALL_BRANCHES Railway variable is its default.
export const adminScopeEnforced = () => !switchCached("admin_all_branches", pool);

/** Is this role limited to assigned branches? */
export function isBranchLimited(role, { enforced = adminScopeEnforced() } = {}) {
  if (SCOPED_ALWAYS.includes(role)) return true;
  return role === "admin" && enforced;
}

/**
 * Returns { allBranches:true } for unrestricted roles, otherwise { allBranches:false, branchIds, branchId }.
 * `branchIds` may be empty; the caller must then refuse access rather than widen it.
 */
export function scopeFor(user, options = {}) {
  if (!isBranchLimited(user?.role, options)) return { allBranches: true, branchIds: [], branchId: null };
  const branchIds = [...new Set((user?.branch_ids || []).map(String))];
  return { allBranches: false, branchIds, branchId: user?.branch_id ? String(user.branch_id) : branchIds[0] || null };
}