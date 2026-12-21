import {databaseBusy,busyResponse} from "./dbCapacity.mjs";
import { appLog } from "./log.mjs";
/**
 * ONE auth realm for every portal.
 *
 * Before the merge there were four:
 *   admin      - jwt, role read from DB per request, requireRole()  (the good one)
 *   counselor  - jwt with its OWN secret, no role check at all, claims trusted
 *   telecaller - no backend; borrowed the admin API
 *   student    - separate opaque session tokens in auth_sessions
 *
 * Everything below is now the single implementation. Adding a role is a line in
 * ROLES; adding a branch-scoped role is a line in BRANCH_SCOPED_ROLES.
 */
import jwt from "jsonwebtoken";
async function studentBlocked(req, id) {
  const access = await studentPortalAccess(pool, id);
  if (!access.required) return false;
  if (access.verified) {
    if ((req.method === "GET" && req.route?.path === "/api/case/me") ||
        (req.method === "POST" && req.route?.path === "/api/case/me/messages")) return false;
    req.studentBlock = ONBOARDING_REQUIRED;
  }
  return true;
}

import { studentPortalAccess, ONBOARDING_REQUIRED, PORTAL_VERIFICATION_REQUIRED } from "./studentChatVerification.mjs";
import { JWT_SECRET } from "./env.mjs";
import { pool } from "./db.mjs";
import { scopeFor } from "./accessScope.mjs";
import { noteWarnings, resolveAccountIdentity } from "./accountIdentity.mjs";
import { issueRefreshToken } from "./refreshTokens.mjs";

export const ROLES = Object.freeze({
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  BRANCH_HEAD: "branch_head",
  COUNSELOR: "counselor",
  TELECALLER: "telecaller",
  ACCOUNTANT: "accountant",
  // Agents and freelancers. One role, one table, two types. They sign in only
  // after a Super Admin activates the account, and they see nothing but the
  // students they themselves referred.
  PARTNER: "partner",
  STUDENT: "student",
});

export const ALL_ROLES = Object.values(ROLES);

/** Roles that manage other people's records. */
export const ADMIN_ROLES = [ROLES.ADMIN, ROLES.SUPER_ADMIN];
/** Admin-equivalent inside one branch only. */
export const BRANCH_ADMIN_ROLES = [...ADMIN_ROLES, ROLES.BRANCH_HEAD];
export const STAFF_ROLES = [...BRANCH_ADMIN_ROLES, ROLES.COUNSELOR, ROLES.TELECALLER, ROLES.ACCOUNTANT];

/**
 * Roles whose every query is restricted to their own branch_id.
 * super_admin is deliberately absent: it sees all branches.
 */
export const BRANCH_SCOPED_ROLES = [
  ROLES.BRANCH_HEAD,
  ROLES.COUNSELOR,
  ROLES.TELECALLER,
  ROLES.ACCOUNTANT,
];

/**
 * How long an access token lives. Minutes, not days: it cannot be revoked, so its lifetime IS the
 * window a copied token stays useful. A refresh token (server/lib/refreshTokens.mjs) issues the next
 * one, and that one CAN be revoked.
 *
 * Overridable for staging and for tests that need to watch one expire. Kept well under an hour: the
 * point of the change is lost if this is raised.
 */
export const ACCESS_TOKEN_TTL = String(process.env.ACCESS_TOKEN_TTL || "15m");

export function signUser(user, { expiresIn = ACCESS_TOKEN_TTL } = {}) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, branch_id: user.branch_id || null },
    JWT_SECRET,
    { expiresIn },
  );
}

/**
 * Everything a signed-in client needs: a short access token and the refresh token that will replace
 * it. Every sign-in path returns this shape, so there is one place to change if the scheme changes.
 *
 * `expiresIn` is reported so the client can refresh BEFORE the access token dies rather than after a
 * request has already failed.
 */
export async function issueSession(user, db = pool) {
  const refresh = await issueRefreshToken(db, { userId: user.id });
  // A separate, single-use browser seed. Signing out its owner retires the seed too.
  const seed = user.role === "student" ? null :
    await issueRefreshToken(db, { userId:user.id, familyId:refresh.familyId });
  return {
    token: signUser(user),
    expiresIn: ACCESS_TOKEN_TTL,
    refreshToken: refresh.token,
    ...(seed ? {tabSeed:seed.token} : {}),
    refreshExpiresAt: refresh.expiresAt.toISOString(),
  };
}

/**
 * Role, enabled state and branches are re-read from SQL on every request through the
 * shared resolver (accountIdentity.mjs), so a demoted, moved or disabled account loses
 * access immediately. Legacy JSON roles are never consulted.
 */
const toRequestUser = (identity) => ({
  id: identity.id,
  email: identity.email,
  role: identity.role,
  branch_id: identity.branch_id,
  branch_ids: identity.branch_ids,
});

const resolveFor = (userId) => resolveAccountIdentity(pool, userId, { knownRoles: ALL_ROLES });

export async function session(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in required" });

  let claims;
  try {
    claims = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Session expired. Sign in again." });
  }

  try {
    const result = await resolveFor(claims.id);
    if (!result.ok) return res.status(result.status).json({ error: result.error, code: result.code });
    noteWarnings(result.identity);
    req.user = toRequestUser(result.identity);
    next();
  } catch (error) {
    // A failed permission lookup is a service error, never a fallback to access.
    if (databaseBusy(error)) return busyResponse(res);
    res.status(500).json({ error: error.message || "Could not verify session" });
  }
}

/**
 * Accepts EITHER realm's token.
 *
 * Staff carry a signed JWT; the student portal still carries an opaque token
 * in `auth_sessions` (see routes/student.mjs — unifying the two is Phase 1
 * work and deliberately not done during the merge). A handful of endpoints
 * are legitimately used by both: a student reading their own status bar, and
 * a student reporting a conversation. Rather than duplicate those routes per
 * realm, this middleware resolves whichever token arrived.
 *
 * It never widens anyone's access: a student resolved this way gets
 * role "student", and every route using it still checks ownership.
 */
export async function anySession(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in required" });

  let claims = null;
  try {
    claims = jwt.verify(token, JWT_SECRET);
  } catch {
    // not a staff JWT: fall through to the student realm
  }

  if (claims) {
    try {
      const result = await resolveFor(claims.id);
      if (result.ok) {
        noteWarnings(result.identity);
        req.user = toRequestUser(result.identity);
        if (req.user.role === ROLES.STUDENT && await studentBlocked(req, req.user.id))
          return res.status(403).json(req.studentBlock || PORTAL_VERIFICATION_REQUIRED);
        return next();
      }
      // A valid JWT for a disabled or misconfigured account is refused outright.
      if (result.status !== 401) return res.status(result.status).json({ error: result.error, code: result.code });
    } catch (error) {
      if (databaseBusy(error)) return busyResponse(res);
      return res.status(500).json({ error: error.message || "Could not verify session" });
    }
  }

  try {
    const { rows } = await pool.query(
      `SELECT s.user_id, s.expires_at, u.email
         FROM auth_sessions s JOIN auth_users u ON u.id = s.user_id
        WHERE s.token = $1 LIMIT 1`,
      [token],
    );
    const row = rows[0];
    if (!row) return res.status(401).json({ error: "Session expired. Sign in again." });
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return res.status(401).json({ error: "Session expired. Sign in again." });
    }
    // Enabled state comes from the same SQL identity as every other path. A failed
    // lookup is a service error, never "not disabled".
    const result = await resolveFor(row.user_id);
    if (!result.ok) return res.status(result.status).json({ error: result.error, code: result.code });
    noteWarnings(result.identity);
    // The opaque student token only ever acts as a student, whatever role the account
    // holds: it is session identity for the student realm, not permission for staff APIs.
    req.user = {
      id: String(row.user_id),
      email: row.email,
      role: ROLES.STUDENT,
      branch_id: null,
      branch_ids: [],
    };
    if (result.identity.role === ROLES.STUDENT && await studentBlocked(req, row.user_id))
      return res.status(403).json(req.studentBlock || PORTAL_VERIFICATION_REQUIRED);
    req.studentRealm = true;
    return next();
  } catch (error) {
    if (databaseBusy(error)) return busyResponse(res);
    return res.status(500).json({ error: error.message || "Could not verify session" });
  }
}

export function requireRole(roles, label = "Authorized") {
  const allowed = Array.isArray(roles) ? roles : [roles];
  return (req, res, next) => {
    if (!allowed.includes(req.user?.role)) {
      return res.status(403).json({ error: `${label} access required.` });
    }
    next();
  };
}

/**
 * Resolves the signed-in partner and their own-records-only scope.
 *
 * This is the narrowest scope in the system and the only one held by someone
 * outside the company. It is keyed to the partner's own id, never to a branch:
 * two agents in the same branch compete with each other, so branch-level
 * visibility would leak one's pipeline to the other.
 */
export async function partnerScope(req, res, next) {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM partners WHERE user_id = $1",
      [String(req.user.id)],
    );
    const partner = rows[0];
    if (!partner) return res.status(403).json({ error: "No partner record for this account." });
    if (!partner.is_active || !partner.login_enabled) {
      return res.status(403).json({ error: "This partner account is not active. Ask the Fly Masters team." });
    }
    if (partner.verification_status === "suspended" || partner.verification_status === "terminated") {
      return res.status(403).json({ error: "This partner account is suspended." });
    }
    req.partner = partner;
    req.scope = { allBranches: false, branchIds: [], branchId: partner.branch_id || null, partnerId: partner.id };
    next();
  } catch (error) {
    if (databaseBusy(error)) return busyResponse(res);
    res.status(500).json({ error: error.message || "Could not verify partner account" });
  }
}

/**
 * Attaches req.scope — the branch filter every data route must apply.
 *   { allBranches: true }                -> super_admin (and admin while ADMIN_ALL_BRANCHES is enabled): no filter
 *   { allBranches: false, branchId: id } -> everyone else: WHERE branch_id = id
 *
 * A branch-scoped user with no branch assigned is refused rather than silently
 * given everything, which is the failure mode that leaks data between branches.
 */
export function branchScope(req, res, next) {
  // The decision lives in accessScope.mjs so the student app's data API applies the same rule.
  const scope = scopeFor(req.user);
  if (!scope.allBranches && !scope.branchIds.length) {
    return res.status(403).json({ error: "No branch assigned to this account. Ask an admin.", code: "NO_BRANCH_SCOPE" });
  }
  // branchId stays as the home branch, used when stamping new records.
  req.scope = scope;
  next();
}

/** Appends a branch predicate to a query. Keeps scoping in SQL, not in JavaScript. */
export function scopeClause(scope, column = "branch_id", params = []) {
  if (!scope || scope.allBranches) return { text: "", params };
  params.push(scope.branchIds);
  return { text: ` AND ${column} = ANY($${params.length}::uuid[])`, params };
}

export function assertInScope(scope, row, column = "branch_id") {
  if (!scope || scope.allBranches) return true;
  const value = String(row?.[column] || "");
  return Boolean(value) && scope.branchIds.map(String).includes(value);
}

/** Filters an already-loaded array of records down to the caller's branches. */
export function filterToScope(scope, rows, column = "branch_id") {
  if (!scope || scope.allBranches) return rows;
  const allowed = new Set(scope.branchIds.map(String));
  return rows.filter((row) => allowed.has(String(row?.[column] || "")));
}

/** Write-side audit trail. Never throws into the request path. */
/**
 * Writes the audit row on a caller-supplied client and lets a failure through.
 *
 * Use this when the audit entry is part of the operation rather than a note about it: pass the
 * transaction's client and the row commits with the work, or the work rolls back with it. A permanent
 * delete is the case that needs this, because audit_log holds the only copy of what was removed.
 */
export async function auditOn(db, req, action, entity, entityId, detail = {}) {
  await db.query(
    `INSERT INTO audit_log (actor_id, actor_role, branch_id, action, entity, entity_id, detail, ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      req.user?.id || null,
      req.user?.role || null,
      req.user?.branch_id || null,
      action,
      entity,
      entityId ? String(entityId) : null,
      JSON.stringify(detail || {}),
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip || null,
    ],
  );
}

/**
 * Best-effort audit for everything else: the action has already happened and a lost audit row must not
 * fail the request, so a failure is logged and swallowed. For an operation whose audit row must not be
 * lost, use auditOn inside that operation's transaction instead.
 */
export async function audit(req, action, entity, entityId, detail = {}) {
  try {
    await auditOn(pool, req, action, entity, entityId, detail);
  } catch (error) {
    appLog.error("audit_log write failed:", error.message || error);
  }
}

// Ready-made middleware stacks, mirroring the old names so ported routes keep working.
// Branch heads use the admin screens, restricted to their own branches by
// branchScope. The CRM document: "Manage daily branch operations ... Only the
// branch or branches assigned to the Branch Head."
export const adminAuth = [session, requireRole(BRANCH_ADMIN_ROLES, "Admin"), branchScope];
export const branchAdminAuth = [session, requireRole(BRANCH_ADMIN_ROLES, "Admin"), branchScope];
export const superAdminAuth = [session, requireRole([ROLES.SUPER_ADMIN], "Super admin"), branchScope];
export const counselorAuth = [session, requireRole([ROLES.COUNSELOR], "Counselor"), branchScope];
export const telecallerAuth = [session, requireRole([ROLES.TELECALLER], "Telecaller"), branchScope];
export const branchHeadAuth = [session, requireRole([ROLES.BRANCH_HEAD, ...ADMIN_ROLES], "Branch head"), branchScope];
export const accountantAuth = [session, requireRole([ROLES.ACCOUNTANT, ...ADMIN_ROLES], "Accountant"), branchScope];
export const studentAuth = [session, requireRole([ROLES.STUDENT], "Student")];
export const partnerAuth = [session, requireRole([ROLES.PARTNER], "Partner"), partnerScope];
export const staffAuth = [session, requireRole(STAFF_ROLES, "Staff"), branchScope];
