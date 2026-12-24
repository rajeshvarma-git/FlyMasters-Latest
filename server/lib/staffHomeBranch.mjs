import { pool } from "./db.mjs";
/** The branch to file a staff member's HR rows under, so their branch head can see them. */
export async function staffHomeBranch(userId) {
  const home = await pool.query("SELECT branch_id FROM user_roles WHERE user_id = $1", [String(userId)]);
  if (home.rows[0]?.branch_id) return String(home.rows[0].branch_id);
  const member = await pool
    .query("SELECT branch_id FROM user_branches WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1", [String(userId)]);
  return member.rows[0]?.branch_id ? String(member.rows[0].branch_id) : null;
}
