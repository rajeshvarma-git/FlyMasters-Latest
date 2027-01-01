// The server makes staff reminders itself, every minute. Before, they were made only when the person had the app open.
import { pool } from "./db.mjs";
import { dailyTransferList } from "./transferFlow.mjs";
import { refreshReminders, missedCallbackAlerts } from "./alerts.mjs";

const EVERY = 60000;
let lastRun = null, startedAt = null;
export const clockState = (now = new Date()) => ({ lastRun, stopped: Boolean(startedAt) && now - new Date(lastRun || startedAt) > 5 * EVERY });

/** One pass over all active staff. One server at a time does it; one person's error does not stop the others. */
export async function makeReminders({ aliasesOf = async (id) => [id], onError = () => undefined } = {}) {
  const client = await pool.connect();
  try {
    const { rows: [lock] } = await client.query("SELECT pg_try_advisory_lock(hashtext('staff_reminders')) AS mine");
    if (!lock.mine) return 0;
    try {
      const { rows: staff } = await client.query(`SELECT r.user_id::text AS id, r.role, array_agg(DISTINCT b.branch_id) FILTER (WHERE b.branch_id IS NOT NULL) AS branches
        FROM user_roles r LEFT JOIN user_branches b ON b.user_id::text=r.user_id::text
        WHERE r.is_active AND r.role IN ('telecaller','counselor','branch_head') GROUP BY 1,2`);
      for (const person of staff) {
        const scope = { allBranches: false, branchIds: person.branches || [] };
        try {
          if (person.role === "branch_head") await missedCallbackAlerts(person, scope);
          else await refreshReminders(person, scope, person.role === "counselor" ? await aliasesOf(person.id) : [person.id]);
        } catch (error) { onError(error); }
      }
      try { await dailyTransferList(client); } catch (error) { onError(error); }
      lastRun = new Date().toISOString();
      return staff.length;
    } finally { await client.query("SELECT pg_advisory_unlock(hashtext('staff_reminders'))"); }
  } finally { client.release(); }
}

export function startReminderClock(options) {
  startedAt = new Date().toISOString();
  return { every: EVERY, run: () => makeReminders(options) };
}

/** How late the reminders of the last day were made. */
export async function reminderTiming(db = pool) {
  const { rows: [row] } = await db.query(`SELECT count(*)::int AS made,
      coalesce(round(percentile_cont(0.5) WITHIN GROUP (ORDER BY greatest(0,extract(epoch FROM created_at-due_at)))),0)::int AS usual,
      coalesce(round(max(greatest(0,extract(epoch FROM created_at-due_at)))),0)::int AS slowest
    FROM alert_queue WHERE due_at IS NOT NULL AND created_at>now()-interval '1 day'`);
  return { ...row, ...clockState() };
}
