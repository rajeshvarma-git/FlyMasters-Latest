import { normalizePhone, normalizeEmail, validEmail } from "../../src/shared/identity.mjs";
// ACCESS-02D: the only code that writes who an account is.
//
// Role (user_roles), home branch (user_roles.branch_id) and memberships (user_branches) must
// always change together, or the account ends up in a state the audit (02A) reports as a
// discrepancy. Every write here either completes fully or leaves the account untouched.
//
// Rules, each enforced here and covered by tests:
//  - The account must exist. Nothing is written for an unknown id.
//  - No branch is ever assigned by default. A branch is either named by the caller or kept
//    from what the person already has; "Head Office" is never a silent fallback.
//  - Home branch and memberships agree: naming a home branch also makes it a membership, and a
//    role change never papers over a disagreement that was already there.
//  - A branch-scoped role needs a branch, unless the caller says the assignment is pending
//    (allowUnassigned): the person then has no branch access at all until an admin assigns one.
//
// `db` is a pg Pool or an already-open client (for callers that own a transaction).
// `pool` arguments are anything with connect(): they open and finish their own transaction.

import { HOME_BRANCH_ROLES, SCOPED_ROLES } from "./accountConsistency.mjs";

/** Roles whose every query is limited to their branches; they cannot work without one. */
export const needsBranch = (role) => SCOPED_ROLES.includes(String(role));

export class AccountWriteError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "AccountWriteError";
    this.status = status;
  }
}

/** A pool can lend out clients but is not one; a checked-out client can be released. */
const isPool = (db) => typeof db.connect === "function" && typeof db.release !== "function";

async function requireAccount(db, userId) {
  const { rows } = await db.query("SELECT 1 FROM auth_users WHERE id = $1", [String(userId)]);
  if (!rows[0]) throw new AccountWriteError(404, "That account does not exist.");
}

async function addMembership(db, userId, branchId, assignedBy) {
  await db.query(
    `INSERT INTO user_branches (user_id, branch_id, assigned_by) VALUES ($1, $2::uuid, $3) ON CONFLICT DO NOTHING`,
    [String(userId), branchId, assignedBy],
  );
}

/**
 * Inserts or updates the role row for an existing account.
 * - branchId given: becomes the home branch, and (for roles that work at a branch) also a membership.
 * - branchId omitted: an existing home branch is KEPT; a new row simply has none.
 */
export async function upsertUserRole(db, options) {
  // Given a pool, the account check, the role row and the membership run as ONE transaction on one
  // connection; given an open client, they join the caller's transaction.
  if (isPool(db)) return inTransaction(db, (client) => upsertUserRole(client, options));
  const { userId, role, branchId = null, assignedBy = null, syncMembership = true } = options;
  const id = String(userId || "");
  if (!id) throw new AccountWriteError(400, "user_roles requires user_id");
  await requireAccount(db, id);
  const { rows } = await db.query(
    `INSERT INTO user_roles (user_id, role, branch_id, assigned_by)
     VALUES ($1, $2, $3::uuid, $4::text)
     ON CONFLICT (user_id) DO UPDATE
       SET role = EXCLUDED.role,
           branch_id = COALESCE($3::uuid, user_roles.branch_id),
           assigned_by = COALESCE($4::text, user_roles.assigned_by),
           updated_at = now()
     RETURNING user_id, role, branch_id, is_active, created_at`,
    [id, String(role || "student"), branchId || null, assignedBy],
  );
  if (syncMembership && branchId && HOME_BRANCH_ROLES.includes(String(role))) await addMembership(db, id, branchId, assignedBy);
  return rows[0];
}

async function inTransaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function replaceMemberships(db, userId, branchIds, assignedBy) {
  await db.query("DELETE FROM user_branches WHERE user_id = $1", [String(userId)]);
  if (!branchIds.length) return;
  await db.query(
    `INSERT INTO user_branches (user_id, branch_id, assigned_by)
     SELECT $1, unnest($2::uuid[]), $3 ON CONFLICT DO NOTHING`,
    [String(userId), branchIds, assignedBy],
  );
}

const unique = (ids) => [...new Set((ids || []).map(String).filter(Boolean))];
const scopedMessage = (role) => `A ${String(role).replace("_", " ")} must be assigned to at least one branch.`;

/**
 * Changes a role without changing where the person works. Moving into a branch-scoped role
 * needs a branch they already have; this never picks one for them and never widens access:
 *  - no branch at all: refused (assign branches first);
 *  - a home branch but no memberships: the home branch becomes their one membership;
 *  - memberships that do not include the home branch: refused, because choosing between
 *    them is a decision for an admin, not a side effect of a role change.
 */
export async function assignRole(pool, { userId, role, branchId = null, assignedBy = null }) {
  return inTransaction(pool, async (client) => {
    const row = await upsertUserRole(client, { userId, role, branchId, assignedBy });
    if (needsBranch(role)) {
      if (!row.branch_id) {
        throw new AccountWriteError(400, "This person has no branch yet. Assign a branch first, then set the role.");
      }
      const { rows: memberships } = await client.query("SELECT branch_id FROM user_branches WHERE user_id = $1", [String(userId)]);
      const ids = memberships.map((m) => String(m.branch_id));
      if (!ids.length) {
        await addMembership(client, userId, row.branch_id, assignedBy);
      } else if (!ids.includes(String(row.branch_id))) {
        throw new AccountWriteError(409, "This person's home branch is not among their assigned branches. Fix their branches first, then set the role.");
      }
    }
    return row;
  });
}

/**
 * Removes an account that was created a moment ago in this same request, after something that
 * had to be saved with it failed. It removes the login, role, branches and profile rows, so a
 * failure never leaves someone who can sign in but has no profile, and the email is free to
 * try again. For a counselor it also removes the counselor_users row the request created
 * (counselorUserId), or restores the one that already existed (restoreCounselor).
 * Never use it on an account that existed before the request.
 */
export async function discardAccount(pool, { id, counselorUserId = null, restoreCounselor = null }) {
  const key = String(id || "");
  if (!key) throw new AccountWriteError(400, "discardAccount requires an id");
  return inTransaction(pool, async (client) => {
    // counselor_users is the counselor's own login table. A row this request created is removed with
    // the rest; a row that already existed (and was overwritten by the request) is put back as it was.
    if (counselorUserId) await client.query("DELETE FROM counselor_users WHERE id::text = $1", [String(counselorUserId)]);
    if (restoreCounselor) {
      await client.query(
        `UPDATE counselor_users SET password_hash = $2, first_name = $3, last_name = $4, phone = $5, bio = $6, specializations = $7
         WHERE id::text = $1`,
        [String(restoreCounselor.id), restoreCounselor.password_hash, restoreCounselor.first_name, restoreCounselor.last_name,
          restoreCounselor.phone, restoreCounselor.bio, restoreCounselor.specializations],
      );
    }
    await client.query("DELETE FROM user_branches WHERE user_id = $1", [key]);
    await client.query("DELETE FROM user_roles WHERE user_id = $1", [key]);
    await client.query("DELETE FROM app_records WHERE table_name IN ('profiles', 'counselors') AND data->>'user_id' = $1", [key]);
    await client.query("DELETE FROM auth_users WHERE id = $1", [key]);
  });
}

/** Replaces memberships and the home branch (the first one) in one step. */
export async function setAccountBranches(pool, { userId, branchIds, assignedBy = null, beforeChange, afterChange }) {
  const ids = unique(branchIds);
  return inTransaction(pool, async (client) => {
    await requireAccount(client, userId);
    const { rows } = await client.query("SELECT role FROM user_roles WHERE user_id = $1 FOR UPDATE", [String(userId)]);
    if (!rows[0]) throw new AccountWriteError(409, "This account has no role yet. Set its role first.");
    if (needsBranch(rows[0].role) && !ids.length) throw new AccountWriteError(400, scopedMessage(rows[0].role));
    await beforeChange?.(client);
    await replaceMemberships(client, userId, ids, assignedBy);
    await client.query("UPDATE user_roles SET branch_id = $2::uuid, updated_at = now() WHERE user_id = $1", [String(userId), ids[0] || null]);
    await afterChange?.(client);
    return ids;
  });
}

/**
 * Creates the login, its role and its branches together, or nothing.
 * allowUnassigned: for self-registration, where the person cannot choose their own branch. The
 * account exists with its role but no branch and no branch access until an admin assigns one.
 */
/**
 * The address has to be a real one. Until this check existed, `POST /api/users` accepted
 * "not-an-email" and produced a working account that could sign in
 * (found by scripts/acceptance-onboarding.mjs). An account nobody can be reached at cannot have its
 * password reset or be notified, and duplicate detection keys on email, so a typo quietly creates a
 * second parallel account for the same person.
 *
 * Deliberately pragmatic rather than RFC-exact: a local part, an @, and a domain with a dot, none of
 * them containing spaces. It lives here, in the one writer every creation path goes through, so the
 * admin screens, both sign-up routes and the Super Admin bootstrap all get the same rule.
 */
export const isUsableEmail = validEmail;

export async function createAccount(pool, { id, email, passwordHash, metadata = {}, role, branchIds = [], assignedBy = null, allowUnassigned = false }) {
  email = normalizeEmail(email);
  const phone = normalizePhone(metadata.phone);
  if (metadata.phone && !phone) throw new AccountWriteError(400,"Enter a valid mobile number.");
  const ids = unique(branchIds);
  if (!isUsableEmail(email)) throw new AccountWriteError(400, "Give a valid email address.");
  if (needsBranch(role) && !ids.length && !allowUnassigned) throw new AccountWriteError(400, scopedMessage(role));
  try {
    return await inTransaction(pool, async (client) => {
      await client.query(
        "INSERT INTO auth_users (id, email, password, user_metadata, normalized_phone) VALUES ($1,$2,$3,$4::jsonb,$5)",
        [id, email, passwordHash, JSON.stringify(metadata), phone],
      );
      // Memberships are written in full just below, so the single-membership sync is skipped.
      await upsertUserRole(client, { userId: id, role, branchId: ids[0] || null, assignedBy, syncMembership: false });
      await replaceMemberships(client, id, ids, assignedBy);
      return { id, branchIds: ids };
    });
  } catch (error) {
    if (String(error?.code) === "23505") throw new AccountWriteError(400, error.constraint === "auth_mobile_unique" ? "This mobile number is already registered." : "This email is already registered.");
    throw error;
  }
}