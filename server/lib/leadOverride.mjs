import { staffAuthId } from "./scopeGuards.mjs";

// The primary login role does not change when a counselor works a calling queue.
async function activeStaff(db, id, roles) {
  const login = id && await staffAuthId(db, id);
  if (!login) return null;
  const { rows: [row] } = await db.query(`
    SELECT r.role, r.branch_id,
      ARRAY(SELECT b.branch_id FROM user_branches b WHERE b.user_id=r.user_id) AS branches
    FROM user_roles r WHERE r.user_id=$1 AND r.is_active IS TRUE
      AND NOT EXISTS (SELECT 1 FROM app_records p WHERE p.table_name='profiles'
        AND p.data->>'user_id'=r.user_id AND p.data->>'is_active'='false')
    FOR SHARE OF r`, [login]);
  if (!row || !roles.includes(row.role)) return null;
  return { login, branches: row.branches.length ? row.branches : [row.branch_id].filter(Boolean) };
}

export async function planOverride(db, actor, callerId, counselorId, branchId) {
  if (actor.role !== "super_admin") return { status: 403, error: "Super Admin access required." };
  const caller = await activeStaff(db, callerId, ["telecaller", "counselor"]);
  const counselor = await activeStaff(db, counselorId, ["counselor"]);
  if (!caller || !counselor) return { status: 409, error: "Choose an active caller and counselor." };
  const common = caller.branches.filter(id => counselor.branches.includes(id));
  const branch = branchId || (common.length === 1 ? common[0] : null);
  if (!branch || !common.includes(branch)) {
    return { status: 409, error: "Choose a lead branch shared by the caller and counselor." };
  }
  return { caller: caller.login, branch, pending: {
    counselorId: counselor.login, callerId: caller.login, branchId: branch,
    selectedBy: actor.id, selectedAt: new Date().toISOString(),
  } };
}

export async function eligiblePreselection(db, lead) {
  const pending = lead.pending_counselor;
  if (!pending || pending.branchId !== lead.branch_id || pending.callerId !== lead.assigned_telecaller_id) return null;
  const counselor = await activeStaff(db, pending.counselorId, ["counselor"]);
  return counselor?.branches.includes(lead.branch_id) ? counselor.login : null;
}
