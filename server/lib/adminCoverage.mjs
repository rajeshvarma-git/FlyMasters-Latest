import {isStrict} from './accountIdentity.mjs';
import {adminScopeEnforced} from './accessScope.mjs';

export async function adminCoverage(pool) {
  const {rows} = await pool.query(`
    SELECT u.id, u.email, r.is_active,
      COALESCE(array_agg(DISTINCT b.name ORDER BY b.name)
        FILTER (WHERE b.id IS NOT NULL), '{}') AS branches,
      count(DISTINCT ub.branch_id)::int AS memberships
    FROM user_roles r JOIN auth_users u ON u.id=r.user_id
    LEFT JOIN user_branches ub ON ub.user_id=r.user_id
    LEFT JOIN branches b ON b.id=ub.branch_id OR (ub.branch_id IS NULL AND b.id=r.branch_id AND NOT $1::boolean)
    WHERE r.role='admin'
    GROUP BY u.id,u.email,r.is_active ORDER BY u.email`,[isStrict()]);
  const summary = {
    scoped: adminScopeEnforced(),
    total: rows.length,
    unassigned: rows.filter(r=>!r.branches.length).length,
    missingMembership: rows.filter(r=>!r.memberships).length
  };
  return {summary, admins:rows};
}
