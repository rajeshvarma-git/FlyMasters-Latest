import { appLog } from "./log.mjs";
import { timePool } from "../lib/requestTiming.mjs";
import pg from "pg";
import { upsertUserRole } from "./accountWrites.mjs";
import { DATABASE_URL, IS_PRODUCTION } from "./env.mjs";

export const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  ssl:
    IS_PRODUCTION && !/127\.0\.0\.1|localhost/.test(DATABASE_URL)
      ? { rejectUnauthorized: false }
      : undefined,
  max: Number(process.env.PG_POOL_MAX || 10),
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
});

timePool(pool);
pool.on("error", (error) => {
  appLog.error("Postgres pool error:", error.message || error);
});

/**
 * The legacy portals stored most domain data as JSONB blobs in `app_records`
 * (table_name, data) and then filtered in JavaScript. That is kept here for
 * compatibility, but reads are now scoped in SQL rather than by loading the
 * whole table into memory on every request.
 */

/**
 * user_roles moved out of the JSONB blob store into a real table in migration
 * 002, because `session` reads it on every request and the old path loaded the
 * whole table and searched it in JavaScript.
 *
 * Seventeen call sites across the ported routes still read and write it through
 * jsonTable/jsonUpsert, so those two functions redirect for this one table name
 * instead of every caller being rewritten. Same API, indexed lookup, one source
 * of truth for authorisation.
 */
async function readUserRoles() {
  const result = await pool.query(
    "SELECT user_id, role, branch_id, is_active, created_at FROM user_roles ORDER BY created_at DESC",
  );
  return result.rows.map((row) => ({
    id: `role-${row.user_id}`,
    user_id: row.user_id,
    role: row.role,
    branch_id: row.branch_id,
    is_active: row.is_active,
    created_at: row.created_at,
  }));
}

async function writeUserRole(data) {
  const userId = String(data.user_id || "");
  if (!userId) throw new Error("user_roles requires user_id");
  // An existing home branch is kept when none is given (see accountWrites.mjs).
  const row = await upsertUserRole(pool, { userId, role: String(data.role || "student"), branchId: data.branch_id || null });
  return { id: `role-${row.user_id}`, ...row };
}

/**
 * Record types that belong to a branch. Everything else in app_records is
 * shared reference data — the university catalogue, document checklists,
 * message templates — and must NOT be scoped, or courses would disappear for
 * branch staff.
 *
 * Adding a new branch-owned record type means adding it here AND to the
 * backfill list in migration 004.
 */
export const BRANCH_OWNED_TABLES = new Set([
  "student_leads",
  "documents",
  "applications",
  "document_requests",
  "user_favorites",
  "document_versions",
  "document_notifications",
  "university_shortlists",
  "private_conversations",
  "private_messages",
  "notifications",
  "telecaller_conversations",
  "telecaller_messages",
  "whatsapp_conversations",
  "whatsapp_messages",
  "counselors",
  "profiles",
]);

export function isBranchOwned(tableName) {
  return BRANCH_OWNED_TABLES.has(tableName);
}

/**
 * Reads a JSONB-backed record type.
 *
 * Pass `scope` (from req.scope) to restrict the read to the caller's branches.
 * Without it the read is unscoped, which is correct for super admins and for
 * the shared reference data, and is what every pre-existing call site expects.
 */
export async function jsonTable(tableName, { limit = null, scope = null, dashboard = false } = {}) {
  if (tableName === "user_roles") return readUserRoles();

  const params = [tableName];
  let where = "WHERE table_name = $1";

  if (scope && !scope.allBranches && isBranchOwned(tableName)) {
    const ids = scope.branchIds || [];
    if (!ids.length) return [];
    params.push(ids);
    where += ` AND branch_id = ANY($${params.length}::uuid[])`;
  }

  const source = ["universities","university_programs"].includes(tableName) ? "catalog_records" : "app_records";
  // Only these fixed fields can be selected by the staff dashboard.
  const columns = dashboard && ({
    student_leads: ['id','user_id','first_name','last_name','email','lead_source','entity_type','lead_status','lead_stage','assigned_telecaller_id','assigned_counselor_id','merged_into','preferred_countries','conversion_date'],
    applications: ['id','user_id','status'],
    documents: ['id','user_id','status','archived']
  })[tableName];
  const projection = Array.isArray(columns)
    ? "jsonb_strip_nulls(jsonb_build_object("+columns.map(k=>"'"+k+"',data->'"+k+"'").join(",")+")) AS data"
    : "data";
  let sql = `SELECT id, ${projection}, branch_id, created_at FROM ${source} ${where} ORDER BY created_at DESC`;
  if (limit) {
    params.push(limit);
    sql += ` LIMIT $${params.length}`;
  }

  const result = await pool.query(sql, params);
  return result.rows.map((row) => ({
    id: row.id,
    ...row.data,
    branch_id: row.branch_id,
    created_at: row.created_at,
  }));
}

export async function jsonFind(tableName, field, value) {
  const result = await pool.query(
    "SELECT id, data, created_at FROM app_records WHERE table_name = $1 AND data->>$2 = $3 LIMIT 1",
    [tableName, field, String(value)],
  );
  const row = result.rows[0];
  return row ? { id: row.id, ...row.data, created_at: row.created_at } : null;
}

/**
 * Writes a JSONB-backed record.
 *
 * `branchId` stamps the owning branch. For a branch-owned record type it is
 * required on creation — an untagged lead is invisible to every branch-scoped
 * user, which is the failure mode that makes leads quietly disappear.
 * On update, omitting it leaves the existing branch untouched.
 */
export async function jsonUpsert(tableName, data, { branchId = null, client = pool, preserveBranch = false } = {}) {
  if (tableName === "user_roles") return writeUserRole(data);

  const id = String(data.id || "");
  const payload = { ...data };
  delete payload.created_at;
  delete payload.branch_id;

  const result = await client.query(
    `INSERT INTO app_records (id, table_name, data, branch_id)
     VALUES (COALESCE(NULLIF($1, ''), gen_random_uuid()::text), $2, $3::jsonb,
             COALESCE($4::uuid, CASE WHEN $5 THEN (SELECT id FROM branches WHERE is_head_office LIMIT 1) END))
     ON CONFLICT (id) DO UPDATE
       SET data = app_records.data || CASE WHEN $2='student_leads' AND $6
             THEN EXCLUDED.data - 'branch_source' - 'branch_confirmed_at' - 'branch_confirmed_by'
             ELSE EXCLUDED.data END,
           branch_id = CASE WHEN $6 THEN app_records.branch_id ELSE COALESCE(EXCLUDED.branch_id, app_records.branch_id) END,
           updated_at = now()
     RETURNING id, data, branch_id, created_at`,
    [id, tableName, JSON.stringify(payload), branchId || data.branch_id || null, tableName === "counselors", preserveBranch || (tableName === "student_leads" && !branchId && !data.branch_id)],
  );
  const row = result.rows[0];
  return { id: row.id, ...row.data, branch_id: row.branch_id, created_at: row.created_at };
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// Actor settings are transaction-local. A pooled connection never carries a previous request's actor.
export function activityActor(client,req,call=false){
  return client.query("SELECT set_config('fm.actor',$1,true),set_config('fm.role',$2,true),set_config('fm.call',$3,true)",
    [req?.user?.id||'',req?.user?.role||'',call?'yes':'no']);
}
