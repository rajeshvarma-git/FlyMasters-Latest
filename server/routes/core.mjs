import { leadDocuments, leadProfile, leadSteps } from "../lib/leadProfile.mjs";
import { IMPORT_ROWS, importedLead, rowState } from "../lib/leadImport.mjs";
import { callPatch, indiaDay, undoProblem, validTime } from "../../src/shared/callRules.mjs";
import {UserFacingError} from "../lib/UserFacingError.mjs";
import { fail as failRequest, readOr, reportFailure } from "../lib/operations.mjs";
import { databaseBusy, busyResponse } from "../lib/dbCapacity.mjs";
import { allowedAttempt, creditSuccess } from "../lib/authAttempts.mjs";
import { appLog } from "../lib/log.mjs";
import {enrichAdminActivity,timeline} from "../lib/leadActivity.mjs";
import {catalogReads} from "../lib/catalog/reads.mjs";
import { strongPassword, passwordMessage } from "../../src/shared/identity.mjs";
import { personMatch, duplicateResponse } from "../lib/personMatch.mjs";
import { reviewDocument } from "../lib/documentReview.mjs";
import { checkDocumentName } from "../lib/documentName.mjs";
import { staffRequirements } from "../lib/studentRequirements.mjs";
import { registerCoverage, coverScope } from "../lib/branchCoverage.mjs";
import { checkedStaff, recordDecision, moveFormal, requireTransfer, transferNotice } from "../lib/formalTransfer.mjs";
import { registerCaseAccess } from "../lib/caseAccess.mjs";
import { actorName, closeAsks, fail as stop, finish, forReader, historyLine, leadName, lockRecord, managersOf, openRequest, readAnswer, readReason, step, tell, tellResult, askApproval } from "../lib/transferFlow.mjs";
import { callingHistory, recordCallingEvent, transferCategory } from "../lib/callingHistory.mjs";
import { callOutcomes } from "../../src/shared/callOutcomes.mjs";
import { commitApplicationChange } from "../lib/applicationWrites.mjs";
import { staffSqlKey } from "../lib/staffSqlKey.mjs";
import { planOverride } from "../lib/leadOverride.mjs";
/**
 * Admin + telecaller + shared staff API.
 *
 * Ported from flymaster-admin-portal/server/index.mjs. That file was 9,883 lines,
 * of which 6,090 were four older copies of itself commented out; only the last
 * 3,397 lines ever ran. Only the live code is here.
 *
 * Auth, config, the pool and the JSON-record helpers now come from ../lib.
 */
import express from "express";
import { saveCallerDetails } from "../lib/callerDetails.mjs";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto, { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { hashPassword, verifyPassword } from "../lib/password.mjs";
import { readFileSync, existsSync } from "fs";
import path from "path";
import { createWhatsAppService } from "../lib/whatsappService.mjs";
import { runEvent as runCommsEvent } from "../lib/automation.mjs";
import { announceCaseOwner } from "./cases.mjs";
import { raiseAlert } from "../lib/alerts.mjs";
import { convertOwnedLead, staffBranches, closeLeadNotices } from "../lib/studentConversion.mjs";
import { leadError, destinationsFor } from "../../src/shared/leadFields.mjs";
import { pool, jsonTable, jsonUpsert, withTransaction, activityActor } from "../lib/db.mjs";
import { documentAppliesToStudent, studentForTargeting } from "../lib/documentTargeting.mjs";
import { applyRoleChange } from "../lib/roleChange.mjs";
import { staffOnlyForStudentRef } from "../lib/staffOnlyDocuments.mjs";
import { applyApplicationStatus, buildApplicationEvent } from "../lib/applicationWorkflow.mjs";
import { STATUS_INFO, decisionNeedsReason } from "../../src/shared/applicationJourney.ts";
import { leadsCalledBy, studentsCounseledBy } from "../../src/shared/workload.ts";
import {
  ROOT as root,
  IS_PRODUCTION,
  JWT_SECRET,
  ADMIN_SIGNUP_CODE,
  ADMIN_SIGNUP_OPEN,
  TELECALLER_SIGNUP_CODE,
  WHATSAPP,
} from "../lib/env.mjs";
import { assignRole, setAccountBranches, createAccount, discardAccount, AccountWriteError } from "../lib/accountWrites.mjs";
import { hrEnabled, hrOff, telecallerHrEnabled } from "../lib/hrSwitch.mjs";
import { decideAccountAction } from "../lib/accessPolicy.mjs";
import { loadAccountTarget } from "../lib/accountTargets.mjs";
import { studentCaseEvents, createStateCache, scopeKey } from "../lib/stateCache.mjs";
import { planWorkTransfer, SKIP_REASONS } from "../lib/workTransfer.mjs";
import { allow, branchInScope, checkLeadInScope, checkRecipientInScope, checkStaffInScope, managerSeesConversation, requireGlobalScope, checkRowInScope, checkLeaveInScope, staffAuthId } from "../lib/scopeGuards.mjs";
import { noteWarnings, resolveAccountIdentity } from "../lib/accountIdentity.mjs";
import { beginLoginMfa, checkLoginCode, resendLoginCode } from "../lib/loginMfa.mjs";
import { setSwitch, switchOn } from "../lib/switches.mjs";
import { sendWhatsAppOtpTemplate } from "../student/whatsapp.ts";
import { rotateRefreshToken, revokeFamily, revokeAllForUser, RefreshRejected } from "../lib/refreshTokens.mjs";
import { adminScopeEnforced } from "../lib/accessScope.mjs";
import { leaveDates, LEAVE_DAYS } from "../lib/leaveDates.mjs";
import { branchExists, listBranches, allocateBranchCode, suggestBranchCode } from "../lib/branches.mjs";
import {
  allocateReferralCode,
  attachReferral,
  recoverPendingReferrals,
  listPartners,
  partnerByCode,
  raiseCommissionForLead,
} from "../lib/partners.mjs";
import { runDelete, DeleteRefused, DELETE_KINDS } from "../lib/deletion.mjs";
import { buildEmployees, employeeVisible, teamRow, workingStatus, buildTeamList } from "../lib/teamStatus.mjs";
import {
  ROLES,
  ADMIN_ROLES,
  BRANCH_ADMIN_ROLES,
  BRANCH_SCOPED_ROLES,
  STAFF_ROLES,
  ACCESS_TOKEN_TTL,
  signUser,
  issueSession,
  session,
  requireRole,
  branchScope,
  audit,
  auditOn,
  adminAuth as auth,
  telecallerAuth,
  counselorAuth,
  studentAuth,
  staffAuth as staffChatAuth,
  superAdminAuth,
} from "../lib/auth.mjs";

/**
 * Roles an admin can assign from the dashboard.
 *
 * Straight from the CRM document: Super Admin, Admin, Branch Head, Counsellor,
 * Tele caller, Accountant, Student. Agents and freelancers are deliberately
 * NOT here — they are rows in `partners`, not accounts, because they never
 * sign in.
 */
const ASSIGNABLE_ROLES = [
  "super_admin",
  "admin",
  "branch_head",
  "counselor",
  "telecaller",
  "accountant",
  "student",
];
// "partner" is absent here on purpose. An agent account is not created from
// the Users screen; it is created from the Partners screen and only a Super
// Admin can attach the login — "upon activation from super admin only".

const WHATSAPP_VERIFY_TOKEN = WHATSAPP.verifyToken;
const WHATSAPP_ACCESS_TOKEN = WHATSAPP.accessToken;
const WHATSAPP_PHONE_NUMBER_ID = WHATSAPP.phoneNumberId;
const WHATSAPP_OTP_TEMPLATE_NAME = WHATSAPP.otpTemplate;
const WHATSAPP_OUTREACH_TEMPLATE_NAME = WHATSAPP.outreachTemplate;

const ADMIN_ID = "local-admin-1";

// Express 4 does not catch an error thrown inside an async handler: the request just hangs.
// Wrap a handler that has no try/catch of its own so any failure answers with a clean 500.
const safely = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch((error) => {
    appLog.error(`${req.method} ${req.route?.path || 'unknown'} failed:`, error);
    if (!res.headersSent) failRequest(res,error.status || 500,"request",error);
  });

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

// hashPassword / verifyPassword now live in server/lib/password.mjs, so the Super Admin bootstrap
// writes passwords through the same implementation this route verifies them with.

async function ensureCounselorLogin(authId, passwordPlain) {
  const found = await pool.query("SELECT * FROM auth_users WHERE id = $1", [authId]);
  const auth = found.rows[0];
  if (!auth) return null;
  const profiles = await jsonTable("profiles");
  const profile = profiles.find((item) => String(item.user_id) === String(authId));
  const meta = auth.user_metadata || {};
  const email = String(auth.email || "").trim().toLowerCase();
  const hash = passwordPlain ? await bcrypt.hash(passwordPlain, 10) : auth.password;
  const id = isUuid(auth.id) ? auth.id : crypto.randomUUID();
  const created = await pool.query(
    `INSERT INTO counselor_users (id, email, password_hash, first_name, last_name, phone)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (email) DO UPDATE SET
       password_hash = CASE WHEN $7 THEN EXCLUDED.password_hash ELSE counselor_users.password_hash END,
       first_name = COALESCE(NULLIF(EXCLUDED.first_name, ''), counselor_users.first_name),
       last_name = COALESCE(NULLIF(EXCLUDED.last_name, ''), counselor_users.last_name),
       phone = COALESCE(NULLIF(EXCLUDED.phone, ''), counselor_users.phone)
     RETURNING *`,
    [
      id,
      email,
      hash,
      profile?.first_name || meta.first_name || "",
      profile?.last_name || meta.last_name || "",
      profile?.phone || "",
      Boolean(passwordPlain),
    ],
  );
  return created.rows[0];
}

// Two addresses are the same person only if they are the same mailbox:
// exact match, except Gmail ignores dots and "+tags". (Matching on the part
// before "@" alone used to join different people across domains.)
function sameMailbox(value) {
  const email = String(value || "").trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return "";
  let local = email.slice(0, at);
  let domain = email.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.split("+")[0].replace(/\./g, "");
  return `${local}@${domain}`;
}

function emailsMatch(left, right) {
  const a = sameMailbox(left);
  const b = sameMailbox(right);
  return Boolean(a && b && a === b);
}

function coalesceLeadRow(a, b) {
  if (!a) return { ...b };
  if (!b) return { ...a };
  return {
    ...a,
    ...b,
    // A JSON record written for a SQL-only sign-up may carry no user_id; it must not blank the SQL one,
    // or the lead can no longer be found by its portal user id.
    user_id: b.user_id || a.user_id || b.user_id,
    assigned_counselor_id: b.assigned_counselor_id || a.assigned_counselor_id || null,
    assigned_telecaller_id: b.assigned_telecaller_id || a.assigned_telecaller_id || null,
    assigned_counselor_at: (b.assigned_counselor_id ? b.assigned_counselor_at : null)
      || (a.assigned_counselor_id ? a.assigned_counselor_at : null)
      || null,
    assigned_telecaller_at: (b.assigned_telecaller_id ? b.assigned_telecaller_at : null)
      || (a.assigned_telecaller_id ? a.assigned_telecaller_at : null)
      || null,
    preferred_countries: (Array.isArray(b.preferred_countries) && b.preferred_countries.length
      ? b.preferred_countries
      : a.preferred_countries) || [],
    first_name: b.first_name || a.first_name || "",
    last_name: b.last_name || a.last_name || "",
    email: b.email || a.email || "",
    phone: b.phone || a.phone || "",
    notes: b.notes || a.notes || "",
  };
}

/** Merge SQL + JSON lead rows and dedupe portal duplicates keyed by user_id or email. */
function mergeLeadSources(sqlRows, jsonRows) {
  // Preserve the first matching row across all three identities, including
  // when a later coalesce replaces an earlier email or id.
  const combined = [];
  const index = new Map();
  const keys = row => ['id:'+row.id, row.user_id && 'user:'+row.user_id,
    sameMailbox(row.email) && 'mail:'+sameMailbox(row.email)].filter(Boolean);
  for (const row of [...sqlRows, ...jsonRows]) {
    const positions = keys(row).flatMap(k=>Array.from(index.get(k) || []));
    const pos = positions.length ? Math.min(...positions) : combined.length;
    const before = combined[pos];
    if (before) for (const key of keys(before)) {
      index.get(key)?.delete(pos);
    }
    combined[pos] = coalesceLeadRow(before,row);
    for (const key of keys(combined[pos])) {
      if (!index.has(key)) index.set(key,new Set());
      index.get(key).add(pos);
    }
  }
  return combined;
}

/** Drops a record folded into another one, while that other one still exists (a deleted student must not hide the lead). */
function visibleLeads(allLeads) {
  const leadIds = new Set(allLeads.map((lead) => String(lead.id)));
  return allLeads.filter((lead) => !lead.merged_into || !leadIds.has(String(lead.merged_into)));
}

/**
 * The leads and students exactly as the admin portal lists them: both stores merged, duplicates folded,
 * merged records hidden. Workload counts and Transfer work read this, so they match the Dashboard.
 */
async function loadWorkLeads(scope = null) {
  const [sqlLeads, jsonLeads] = await Promise.all([
    scopedRows("student_leads", "created_at DESC", scope),
    jsonTable("student_leads", scope ? { scope } : undefined),
  ]);
  return visibleLeads(mergeLeadSources(sqlLeads.rows.map(asLead), jsonLeads.map(asLead)));
}

function findLeadJsonRecord(jsonLeads, id) {
  const key = String(id);
  return (
    jsonLeads.find((row) => String(row.id) === key)
    || jsonLeads.find((row) => String(row.user_id) === key)
    || null
  );
}

async function resolveCounselorId(rawId) {
  if (!rawId) return null;
  const counselors = await loadCounselors();
  const id = String(rawId);
  const found = counselors.find((row) => row.id === id || row.auth_user_id === id);
  if (!found) return isUuid(id) ? id : null;
  // Prefer the counselor's real login id (auth_users.id / user_roles.user_id)
  // over counselor_users.id. A counselor created directly has the two in sync,
  // but one *promoted* to counselor from another role (via Users > change
  // role) ends up with an unrelated counselor_users.id minted separately —
  // storing that on a lead makes the lead invisible to the counselor's own
  // "my leads" queries, which key off their real login id. See
  // ensureCounselorLogin() and the counselor-portal alias resolution for the
  // other half of this fix.
  return found.auth_user_id || found.id;
}

/**
 * The id a counselor signs in with. ownedLead compares the caller's req.user.id against a lead's
 * assigned_telecaller_id, so a counselor holding an open lead must be stored under this id.
 */
async function counselorLoginId(rawId) {
  if (!rawId) return null;
  const id = String(rawId);
  const found = (await loadCounselors()).find(
    (row) => [row.id, row.auth_user_id, row.user_id].some((value) => value != null && String(value) === id),
  );
  if (!found) return id;
  return String(found.auth_user_id || found.user_id || found.id);
}

/** One lead exactly as the portal shows it (SQL + JSON merged, as loadWorkLeads), found by id or user_id. */
async function findWorkLead(id) {
  return findInWorkLeads(await loadWorkLeads(), id);
}

function findInWorkLeads(leads, id) {
  const key = String(id);
  return (
    leads.find((row) => String(row.id) === key)
    || leads.find((row) => row.user_id != null && String(row.user_id) === key)
    || null
  );
}

/**
 * RULE (owner, Dec 2026): an open (unconverted) lead has ONE owner, stored in assigned_telecaller_id,
 * whether that person is a telecaller or a counselor. A counselor given an open lead holds it as its
 * telecaller: they log calls on it and convert it. assigned_counselor_id is only for converted students.
 *
 * Rewrites `patch` in place when it gives a counselor an open lead and names no telecaller (a request that
 * names both is left for the one-owner check, and the Super Admin may set two). `lead` is the merged lead
 * (findWorkLead); with no lead found nothing is rewritten. Returns true when it rewrote the patch.
 */
async function counselorHoldsOpenLead(lead, patch) {
  if (!lead || !patch?.assigned_counselor_id || patch.assigned_telecaller_id) return false;
  const convertsNow = patch.lead_status === "converted" || patch.entity_type === "student";
  if (convertsNow || !isOpenLeadRecord(lead)) return false;
  patch.assigned_telecaller_id = await counselorLoginId(patch.assigned_counselor_id);
  patch.assigned_counselor_id = null;
  return true;
}

function mergeById(...lists) {
  const map = new Map();
  for (const list of lists) {
    for (const row of list || []) {
      if (row?.id == null) continue;
      map.set(String(row.id), row);
    }
  }
  return [...map.values()];
}



async function jsonDelete(id) {
  await pool.query("DELETE FROM app_records WHERE id = $1", [id]);
}

async function catalogProgramCount() {
  const result = await pool.query(
    "SELECT coalesce(sum(n),0)::int AS count FROM catalog_school_totals",
  );
  return Number(result.rows[0]?.count || 0);
}

const {searchUniversityPrograms,catalogCountries,catalogUniversities,catalogDegrees}=catalogReads(pool);


// Verifies the token and re-reads the caller's role from the database on every request,
// so a demoted or deleted account loses access immediately instead of at token expiry.









function publicUser(row, role) {
  const meta = row.user_metadata || {};
  return {
    id: String(row.id),
    email: row.email || "",
    firstName: row.first_name || meta.first_name || "",
    lastName: row.last_name || meta.last_name || "",
    phone: row.phone || "",
    role: role || "admin",
  };
}

function normalizeCountry(value) {
  return String(value || "").trim().toLowerCase();
}

// Self-serve sources enter as HOT LEADS. They become students only when their assigned
// counselor converts them from the counselor portal.
const SELF_SERVE_SOURCES = ["student_site", "student_chat"];

function asLead(row) {
  const selfServe = SELF_SERVE_SOURCES.includes(String(row.lead_source || ""));
  const converted = row.entity_type === "student" || row.lead_status === "converted";
  const openStatus = selfServe ? "hot" : "warm";
  return {
    ...row,
    id: String(row.id),
    user_id: row.user_id == null ? row.user_id : String(row.user_id),
    first_name: row.first_name || "",
    last_name: row.last_name || "",
    email: row.email || "",
    phone: row.phone || "",
    field_of_interest: row.field_of_interest || "",
    academic_score: row.academic_score || "",
    preferred_countries: destinationsFor(row),
    assigned_counselor_id: row.assigned_counselor_id == null ? null : String(row.assigned_counselor_id),
    assigned_telecaller_id: row.assigned_telecaller_id == null ? null : String(row.assigned_telecaller_id),
    assigned_counselor_at: row.assigned_counselor_at
      || (row.assigned_counselor_id && row.updated_at ? row.updated_at : null)
      || null,
    assigned_telecaller_at: row.assigned_telecaller_at
      || (row.assigned_telecaller_id && row.updated_at ? row.updated_at : null)
      || null,
    entity_type: converted ? "student" : (row.entity_type || "lead"),
    lead_status: row.lead_status || (converted ? "converted" : openStatus),
    lead_stage: row.lead_stage || row.lead_status || (converted ? "converted" : openStatus),
    lead_source: row.lead_source || "manual",
    priority: row.priority || "medium",
    notes: row.notes || "",
    next_follow_up_date: row.next_follow_up_date || null,
    last_contact_date: row.last_contact_date || null,
    conversion_date: row.conversion_date || null,
    created_at: row.created_at || null,
  };
}

function asDocument(row) {
  const status = row.status === "pending" ? "uploaded" : (row.status || "uploaded");
  return {
    ...row,
    id: String(row.id),
    user_id: row.user_id == null ? row.user_id : String(row.user_id),
    document_type: row.document_type || "",
    file_name: row.file_name || "",
    file_path: row.file_path || "",
    file_size: Number(row.file_size || 0),
    mime_type: row.mime_type || "",
    status,
    archived: Boolean(row.archived),
    admin_comments: row.admin_comments || "",
    reviewed_at: row.reviewed_at || null,
    created_at: row.created_at || null,
  };
}

function asApplication(row) {
  let status = row.status || "draft";
  if (status === "submitted") status = "pending_counselor";
  return {
    ...row,
    id: String(row.id),
    user_id: row.user_id == null ? row.user_id : String(row.user_id),
    university_name: row.university_name || "",
    course_name: row.course_name || "",
    country: row.country || "",
    city: row.city || "",
    intake_term: row.intake_term || "",
    reply_by: row.reply_by ?? null,
    priority_level: row.priority_level || "medium",
    status,
    notes: row.notes || "",
    counselor_comments: row.counselor_comments || "",
    created_at: row.created_at || null,
  };
}


async function ensureAdminUser() {
  if (IS_PRODUCTION) return;
  const found = await pool.query("SELECT * FROM auth_users WHERE lower(email) = 'admin@local.test'");
  let user = found.rows[0];
  if (!user) {
    await pool.query(
      "INSERT INTO auth_users (id, email, password, user_metadata) VALUES ($1, $2, $3, $4::jsonb)",
      [ADMIN_ID, "admin@local.test", hashPassword("admin123"), JSON.stringify({ first_name: "Fly", last_name: "Admin" })],
    );
    user = { id: ADMIN_ID, email: "admin@local.test" };
  }
  const roles = await jsonTable("user_roles");
  if (!roles.some((row) => String(row.user_id) === String(user.id))) {
    await jsonUpsert("user_roles", { id: "role-a1", user_id: String(user.id), role: "admin" });
  }
  const profiles = await jsonTable("profiles");
  if (!profiles.some((row) => String(row.user_id) === String(user.id))) {
    await jsonUpsert("profiles", {
      id: "profile-a1",
      user_id: String(user.id),
      first_name: "Fly",
      last_name: "Admin",
      phone: "",
      country: "India",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }
}

async function studentDirectory(reads = {}) {
  const profiles = await (reads.profiles ??= jsonTable("profiles"));
  let users = [];
  try {
    const result = await (reads.auth ??= pool.query("SELECT id, email, user_metadata, created_at FROM auth_users ORDER BY created_at DESC"));
    users = result.rows;
  } catch {
    users = [];
  }
  return users.map((user) => {
    const profile = profiles.find((row) => String(row.user_id) === String(user.id));
    const meta = user.user_metadata || {};
    return {
      id: String(user.id),
      user_id: String(user.id),
      created_at: user.created_at,
      email: user.email || "",
      first_name: profile?.first_name || meta.first_name || "",
      last_name: profile?.last_name || meta.last_name || "",
      phone: profile?.phone || "",
      country: profile?.country || "",
    };
  });
}


function accountRole(roles, authUsers, userId, email) {
  const id = String(userId || "");
  const mail = String(email || "").trim().toLowerCase();
  const byId = roles.find((row) => String(row.user_id) === id);
  if (byId?.role) return byId.role;
  if (!mail) return null;
  const auth = authUsers.find((row) => String(row.email || "").trim().toLowerCase() === mail);
  if (!auth) return null;
  return roles.find((row) => String(row.user_id) === String(auth.id))?.role || "student";
}

// Directory reads never provision accounts or republish profiles. Only explicit
// account and profile actions may change the identity behind an assignment.
async function loadCounselors(reads = {}) {
  const [sqlUsers, jsonCounselors, roles, profiles, authUsers] = await Promise.all([
    pool.query("SELECT id, email, first_name, last_name, phone, bio, specializations, created_at FROM counselor_users ORDER BY created_at DESC"),
    jsonTable("counselors"),
    (reads.roles ??= loadRoleRows()),
    (reads.profiles ??= jsonTable("profiles")),
    (reads.auth ??= pool.query("SELECT id, email, user_metadata, created_at FROM auth_users ORDER BY created_at DESC")).catch(readOr("auth_users")),
  ]);

  const counselorIds = new Set(
    roles.filter((row) => row.role === "counselor").map((row) => String(row.user_id)),
  );
  const counselorEmails = new Set(
    authUsers.rows
      .filter((row) => counselorIds.has(String(row.id)))
      .map((row) => String(row.email || "").trim().toLowerCase())
      .filter(Boolean),
  );

  const byKey = new Map();
  const put = (row, required = false) => {
    const email = String(row.email || "").trim().toLowerCase();
    const id = String(row.id || row.auth_user_id || "");
    const role = accountRole(roles, authUsers.rows, id, email);
    if (!required) {
      if (role === "admin" || role === "super_admin") return;
      if (role && role !== "counselor" && !counselorIds.has(id) && !counselorEmails.has(email)) return;
      if (!counselorIds.has(id) && !counselorEmails.has(email)) return;
    }
    const key = email || `id:${id}`;
    const current = byKey.get(key) || {};
    const uuidId = [id, current.id, row.auth_user_id, current.auth_user_id].find((value) => isUuid(value));
    const loginId = [current.auth_user_id, row.auth_user_id, current.id, id].find((value) => value && !isUuid(value));
    byKey.set(key, {
      id: uuidId || current.id || id,
      auth_user_id: loginId || row.auth_user_id || current.auth_user_id || id,
      email: email || current.email || "",
      first_name: row.first_name || current.first_name || "",
      last_name: row.last_name || current.last_name || "",
      phone: row.phone || current.phone || "",
      bio: row.bio || current.bio || "",
      specializations: row.specializations?.length ? row.specializations : (current.specializations || []),
      is_active: row.is_active == null ? (current.is_active ?? true) : Boolean(row.is_active),
      role: "counselor",
      created_at: current.created_at || row.created_at || null,
    });
  };

  for (const row of sqlUsers.rows) {
    // A counselor profile does not make someone a counselor: a person whose saved role is Telecaller (or
    // another staff role) is not offered for counselor assignment, because their login would not open
    // the Counselor portal and the student would be stranded.
    const savedRole = accountRole(roles, authUsers.rows, row.id, String(row.email || "").trim().toLowerCase());
    if (savedRole !== "counselor") continue;
    put(row, true);
  }

  for (const role of roles.filter((row) => row.role === "counselor")) {
    const auth = authUsers.rows.find((item) => String(item.id) === String(role.user_id));
    if (!auth) continue;
    const profile = profiles.find((item) => String(item.user_id) === String(role.user_id));
    const portal = sqlUsers.rows.find((item) => String(item.email || "").trim().toLowerCase() === String(auth?.email || "").trim().toLowerCase());
    const meta = auth?.user_metadata || {};
    put({
      id: role.user_id,
      auth_user_id: role.user_id,
      email: auth?.email || portal?.email || "",
      first_name: portal?.first_name || meta.first_name || profile?.first_name || "",
      last_name: portal?.last_name || meta.last_name || profile?.last_name || "",
      phone: portal?.phone || profile?.phone || "",
      bio: portal?.bio || "",
      specializations: portal?.specializations || [],
      created_at: auth?.created_at || portal?.created_at,
    }, true);
  }

  for (const row of jsonCounselors) {
    const auth = authUsers.rows.find((item) => String(item.id) === String(row.user_id));
    if (!auth) continue;
    const profile = profiles.find((item) => String(item.user_id) === String(row.user_id));
    const portal = sqlUsers.rows.find((item) => String(item.email || "").trim().toLowerCase() === String(auth?.email || "").trim().toLowerCase());
    const meta = auth?.user_metadata || {};
    put({
      id: row.user_id || row.id,
      auth_user_id: row.user_id,
      email: auth?.email || portal?.email || "",
      first_name: portal?.first_name || meta.first_name || profile?.first_name || "",
      last_name: portal?.last_name || meta.last_name || profile?.last_name || "",
      phone: portal?.phone || profile?.phone || "",
      specializations: row.specializations || portal?.specializations || [],
      is_active: row.is_active !== false,
      created_at: row.created_at,
    });
  }

  return [...byKey.values()];
}

/** Role rows, with the SQL table (what sign-in uses) winning over the older JSON copy. */
async function loadRoleRows() {
  const [jsonRoles, sqlRoles] = await Promise.all([
    jsonTable("user_roles"),
    pool.query("SELECT user_id, role, branch_id, is_active FROM user_roles").catch(readOr("user_roles")),
  ]);
  return [
    ...jsonRoles.filter((row) => !sqlRoles.rows.some((item) => String(item.user_id) === String(row.user_id))),
    ...sqlRoles.rows,
  ];
}

async function loadUsers(reads = {}) {
  const [authUsers, roles, profiles, sqlCounselors, memberships] = await Promise.all([
    (reads.auth ??= pool.query("SELECT id, email, user_metadata, created_at FROM auth_users ORDER BY created_at DESC")),
    (reads.roles ??= loadRoleRows()),
    (reads.profiles ??= jsonTable("profiles")),
    pool.query("SELECT id, email, first_name, last_name, phone, created_at FROM counselor_users").catch(readOr("counselor_users")),
    // Which branches each person belongs to. Carried on the user object so
    // callers that are branch-scoped can filter the directory — without it an
    // accountant in one branch sees the names and emails of staff in the others.
    pool.query("SELECT user_id, branch_id FROM user_branches").catch(readOr("user_branches")),
  ]);
  const branchesByUser = new Map();
  for (const row of memberships.rows) {
    const key = String(row.user_id);
    if (!branchesByUser.has(key)) branchesByUser.set(key, []);
    branchesByUser.get(key).push(String(row.branch_id));
  }
  const portalByEmail = new Map(
    sqlCounselors.rows.map((row) => [String(row.email || "").trim().toLowerCase(), row]),
  );
  const users = authUsers.rows.map((user) => {
    const email = String(user.email || "").trim().toLowerCase();
    // Match sign-in. An old portal record is never an account or a role grant.
    const roleRow = roles.find((row) => String(row.user_id) === String(user.id));
    const role = roleRow?.role || "student";
    const portal = role === "counselor" ? portalByEmail.get(email) : null;
    const profile = profiles.find((row) => String(row.user_id) === String(user.id));
    const meta = user.user_metadata || {};
    const homeBranch = roleRow?.branch_id ? String(roleRow.branch_id) : null;
    const branchIds = branchesByUser.get(String(user.id)) || (homeBranch ? [homeBranch] : []);
    return {
      id: String(user.id),
      email: user.email,
      first_name: portal?.first_name || profile?.first_name || meta.first_name || "",
      last_name: portal?.last_name || profile?.last_name || meta.last_name || "",
      phone: portal?.phone || profile?.phone || "",
      country: profile?.country || "",
      role,
      branch_id: homeBranch,
      branch_ids: branchIds,
      // TWO flags disable an account, written by different paths: suspension writes
      // user_roles.is_active (the one resolveAccountIdentity honours when it refuses a sign-in), and
      // the telecaller removal path writes profiles.is_active. This read used to look only at the
      // profile, so a suspended employee appeared perfectly active in the staff list - the one screen
      // that should show it was reading the wrong flag. Either flag being false means somebody
      // disabled this person, so neither is ignored.
      is_active: (roleRow ? roleRow.is_active !== false : true) && profile?.is_active !== false,
      created_at: user.created_at,
    };
  });
  return users;
}

function loadTelecallers(users, counselors = []) {
  const telecallers = users
    .filter((user) => user.role === "telecaller")
    .map((user) => ({
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      phone: user.phone,
      is_active: user.is_active !== false,
      created_at: user.created_at || null,
      // Which branches they work in, so a lead's picker can offer only people from the lead's branch.
      // The server still refuses a cross-branch assignment; this keeps the list honest.
      branch_ids: user.branch_ids || [],
    }));
  const branchesOf = (id) => users.find((user) => String(user.id) === String(id))?.branch_ids || [];
  // A counsellor can be given telecalling work too (the client does this
  // when short of telecallers). They are offered in the telecaller list as
  // "Counsellor · can telecall", keyed by their LOGIN id so the leads show
  // up in their counsellor portal (My Leads).
  const seen = new Set(telecallers.map((t) => String(t.id)));
  for (const c of counselors) {
    const id = String(c.auth_user_id || c.user_id || c.id || "");
    if (!id || seen.has(id) || c.is_active === false) continue;
    seen.add(id);
    // Suspension is written on the login (user_roles), not on the counselor record, so read it there.
    const login = users.find((user) => String(user.id) === id);
    telecallers.push({
      id,
      email: c.email || "",
      first_name: c.first_name || "",
      last_name: c.last_name || "",
      phone: c.phone || "",
      is_active: login ? login.is_active !== false : true,
      created_at: c.created_at || null,
      can_telecall: true,
      role: "counselor",
      branch_ids: branchesOf(id),
    });
  }
  return telecallers;
}

function studentKeyIds(lead) {
  return [...new Set([String(lead.user_id || ""), String(lead.id)].filter(Boolean))];
}

/** Move counselor chat threads and shortlists to the newly assigned counselor. */
async function transferCounselorOwnership(lead, newCounselorId) {
  if (!newCounselorId) return;
  const ids = studentKeyIds(lead);
  const convs = await jsonTable("private_conversations");
  for (const conv of convs) {
    if (ids.includes(String(conv.student_id))) {
      await jsonUpsert("private_conversations", { ...conv, counselor_id: newCounselorId });
    }
  }
  for (const sid of ids) {
    if (isUuid(sid) && isUuid(newCounselorId)) {
      await pool.query("UPDATE private_conversations SET counselor_id = $1 WHERE student_id = $2", [newCounselorId, sid]).catch(() => {});
    }
  }
  const shorts = await jsonTable("university_shortlists");
  for (const row of shorts) {
    if (ids.includes(String(row.student_id))) {
      await jsonUpsert("university_shortlists", { ...row, counselor_id: newCounselorId });
    }
  }
  for (const sid of ids) {
    if (isUuid(sid) && isUuid(newCounselorId)) {
      await pool.query("UPDATE university_shortlists SET counselor_id = $1 WHERE student_id = $2", [newCounselorId, sid]).catch(() => {});
    }
  }
}

/** Move telecaller chat threads to the newly assigned telecaller. */
async function transferTelecallerOwnership(lead, newTelecallerId) {
  if (!newTelecallerId) return;
  const ids = studentKeyIds(lead);
  const convs = await jsonTable("telecaller_conversations");
  for (const conv of convs) {
    if (ids.includes(String(conv.student_id))) {
      await jsonUpsert("telecaller_conversations", { ...conv, telecaller_id: newTelecallerId });
    }
  }
}

async function notifyFormerOwners(groups) {
  for (const [login, group] of groups) {
    await notify(login, "Work transferred", `${group.count} case(s) moved to another owner. See your history for details.`,
      "info", group.calling ? await callerDestination(login) : "/students");
  }
}

/** The person's name for a record others will read, or their email when no name is saved. */
async function staffFullName(db, user) {
  const { rows } = await db.query(`SELECT coalesce(
      nullif(trim(concat_ws(' ',u.user_metadata->>'first_name',u.user_metadata->>'last_name')),''),
      (SELECT nullif(trim(p.data->>'full_name'),'') FROM app_records p WHERE p.table_name='profiles' AND p.data->>'user_id'=u.id::text LIMIT 1),
      u.email) AS name FROM auth_users u WHERE u.id::text=$1`, [String(user.id)]);
  return rows[0]?.name || user.email;
}

async function syncOwnershipOnAssignment(before, after, { req, reason, batch = false, formerOwners, counselorNotified = false } = {}) {
  if (!before || !after) return;
  const counselorChanged =
    String(before.assigned_counselor_id || "") !== String(after.assigned_counselor_id || "");
  const telecallerChanged =
    String(before.assigned_telecaller_id || "") !== String(after.assigned_telecaller_id || "");
  const outgoing = telecallerChanged ? before.assigned_telecaller_id : null;
  const previous = outgoing || (counselorChanged && before.assigned_counselor_id);
  const incoming = after.assigned_counselor_id || after.assigned_telecaller_id;
  if (previous) {
    const login = await staffAuthId(pool, previous) || previous;
    const category = after.assigned_counselor_id && outgoing ? "Counseling handoff"
      : isConvertedForAssignment(after) && !isConvertedForAssignment(before) ? "Direct conversion" : transferCategory(reason);
    const receiver = incoming && (await pool.query(
      "SELECT user_metadata FROM auth_users WHERE id=$1", [incoming])).rows[0]?.user_metadata;
    const name = [receiver?.first_name, receiver?.last_name].filter(Boolean).join(" ");
    if (outgoing) await recordCallingEvent(pool, before, login, "Transferred", {
      reason: category, receiver: name || (incoming ? "New owner" : "Unassigned"),
    });
    await pool.query(`UPDATE alert_queue SET read_at=now() WHERE user_id=$1 AND entity_id=$2
      AND entity_type='student_leads' AND read_at IS NULL
      AND alert_type IN ('lead_assigned','lead_transferred','hot_lead_update')`, [login, before.id]);
    if (login !== incoming) await closeLeadNotices(pool,before.id,login);
    if (login !== incoming && formerOwners) {
      const group = formerOwners.get(login) || { count: 0, calling: false };
      group.count++;
      group.calling ||= Boolean(outgoing);
      formerOwners.set(login, group);
    }
    if (login !== incoming && !batch) await notify(login, "Work transferred",
      `${before.first_name || "Your case"} · ${category}${name ? " · " + name : ""}`, "info",
      outgoing ? await callerDestination(login) : "/students");
  }
  if (req && (counselorChanged || telecallerChanged)) {
    const kind = counselorChanged && (after.assigned_counselor_id || before.assigned_counselor_id) ? "counseling" : "telecalling";
    await audit(req, kind === "counseling" ? "lead.counselor" : "lead.telecaller", "student_leads", after.id, {
      kind, from: previous || null, to: incoming || null, branchId: before.branch_id || after.branch_id,
      reason: previous ? transferCategory(reason) : null,
      ...(kind === "telecalling" && !after.pending_counselor && { undo: { kind: "lead_owner", leadId: after.id,
        field: "assigned_telecaller_id", value: previous || null, expect: incoming || null } }),
    });
  }
  if (counselorChanged && after.assigned_counselor_id) {
    await pool.query(`UPDATE app_records SET data=data || '{"is_read":true}'::jsonb
      WHERE table_name='notifications' AND data->>'action_url'=$1
        AND data->>'title' IN ('Student needs a counselor','Action required · Preselected counselor unavailable')`,
      [`/admin/students/${after.id}`]);
    await transferCounselorOwnership(after, after.assigned_counselor_id);
  }
  if (telecallerChanged && after.assigned_telecaller_id) {
    await transferTelecallerOwnership(after, after.assigned_telecaller_id);
  }
  await whatsapp.syncConversationForLead(after);

  const delivered = {};
  // CRM 2.6.1 and 2.7: the person who just became responsible for this lead
  // gets an alert, and any automation rule bound to the event fires. Both are
  // best-effort — an alert or a template failure must never fail the
  // assignment the user asked for.
  if (counselorChanged && after.assigned_counselor_id) {
    delivered.counselor = await onLeadOwnerChanged(after, "counselor", after.assigned_counselor_id, Boolean(before.assigned_counselor_id), batch || counselorNotified);
  }
  if (telecallerChanged && after.assigned_telecaller_id) {
    delivered.caller = await onLeadOwnerChanged(after, "telecaller", after.assigned_telecaller_id, Boolean(before.assigned_telecaller_id), batch);
  }
  return delivered;
}

/**
 * Fires a communications event for a lead, with the placeholders every
 * template can rely on. Never throws.
 */
async function fireLeadEvent(event, lead, extra = {}) {
  try {
    const name = lead.full_name || [lead.first_name, lead.last_name].filter(Boolean).join(" ") || lead.name || lead.phone || "there";
    await runCommsEvent(
      event,
      {
        studentId: String(lead.id),
        branchId: lead.branch_id || null,
        country: (lead.preferred_countries || [])[0] || lead.preferred_country || null,
        context: {
          first_name: lead.first_name || String(name).split(" ")[0],
          full_name: name,
          phone: lead.phone || "",
          email: lead.email || "",
          country: (lead.preferred_countries || [])[0] || lead.preferred_country || "",
          status: lead.lead_status || "",
          ...(extra.context || {}),
        },
        recipients: {
          student: { id: String(lead.id), address: lead.whatsapp_number || lead.phone || "" },
          counselor: extra.counselorId ? { id: String(extra.counselorId), address: "" } : undefined,
          telecaller: extra.telecallerId ? { id: String(extra.telecallerId), address: "" } : undefined,
        },
      },
      { whatsapp, notify },
    );
  } catch (error) {
    appLog.error(`lead event ${event} failed:`, error.message || error);
  }
}

/**
 * `AlertCenter` renders this with react-router's <Link>, so it resolves
 * against whichever portal's basename is mounted — but only admin
 * (/admin/leads/:id) and telecaller (/telecaller/leads/:id, via the same
 * relative "/leads/:id" route definition) actually have a lead-detail page.
 * The counselor portal has no such route (a counselor works students, not
 * leads, and only ever owns an already-converted one), so an alert routed
 * to a counselor sends them to the students list instead of a 404.
 */
function alertLinkForRole(role, leadId) {
  if (role === "telecaller" || role === "admin" || role === "super_admin" || role === "branch_head") {
    return `/leads/${leadId}`;
  }
  return "/students";
}

async function callerDestination(login, leadId) {
  const { rows } = await pool.query("SELECT role, branch_id FROM user_roles WHERE user_id = $1", [login]);
  if (rows[0]?.role === "counselor") return "/leads";
  return leadId ? alertLinkForRole("telecaller", leadId) : "/queue";
}

/**
 * One place where a change of owner turns into an alert and an automation
 * event. Wrapped so nothing here can throw into the request path.
 */
async function onLeadOwnerChanged(lead, role, ownerId, hadOwnerBefore, skipAlert = false) {
  let queued = null;
  // "X has been assigned and will assist you further" in the student's chat
  // (and on WhatsApp) right away, not only when someone next opens it.
  await announceCaseOwner(lead.id).catch((error) => appLog.error("case assignment notice failed:", error.message || error));
  try {
    const transferred = hadOwnerBefore;
    const name = [lead.first_name, lead.last_name].filter(Boolean).join(" ").trim() || lead.full_name || lead.name || "Unnamed lead";
    if (!skipAlert) queued = await raiseAlert({
      userId: String(ownerId),
      role,
      branchId: lead.branch_id || null,
      alertType: transferred ? "lead_transferred" : "lead_assigned",
      title: transferred ? `Transferred to you: ${name}` : role === "counselor" ? `Student assigned: ${name}` : `New lead assigned: ${name}`,
      body: lead.lead_status === "hot" ? "Marked hot — call today." : "",
      link: role === "telecaller" ? await callerDestination(ownerId, lead.id) : alertLinkForRole(role, lead.id),
      entityType: "student_leads",
      entityId: lead.id,
    });

    await runCommsEvent(
      transferred ? "lead_transferred" : "lead_assigned",
      {
        studentId: String(lead.id),
        branchId: lead.branch_id || null,
        country: lead.preferred_country || lead.country || null,
        context: {
          first_name: String(name).split(" ")[0],
          full_name: name,
          phone: lead.phone || "",
          country: lead.preferred_country || lead.country || "",
          counsellor: lead.assigned_counselor_name || "",
        },
        recipients: {
          student: { id: String(lead.id), address: lead.whatsapp_number || lead.phone || "" },
          [role]: { id: String(ownerId), address: "" },
        },
      },
      { whatsapp, notify },
    );
  } catch (error) {
    appLog.error("lead owner change side-effects failed:", error.message || error);
  }
  // Use the inbox fallback only when the alert was not queued.
  return Boolean(queued);
}

function counselorKeyIds(counselor) {
  return [...new Set([String(counselor.id || ""), String(counselor.auth_user_id || "")].filter(Boolean))];
}

function leadOwnedByCounselor(lead, counselor) {
  const ids = counselorKeyIds(counselor);
  return ids.includes(String(lead.assigned_counselor_id || ""));
}

async function transferCounselorThreads(fromCounselor, toCounselor) {
  const fromIds = counselorKeyIds(fromCounselor);
  const targetId = String(toCounselor.id);
  const convs = await jsonTable("private_conversations");
  for (const conv of convs) {
    if (fromIds.includes(String(conv.counselor_id))) {
      await jsonUpsert("private_conversations", { ...conv, counselor_id: targetId });
    }
  }
  for (const fid of fromIds) {
    if (isUuid(fid) && isUuid(targetId)) {
      await pool.query("UPDATE private_conversations SET counselor_id = $1 WHERE counselor_id = $2", [targetId, fid]).catch(() => {});
    }
  }
  const shorts = await jsonTable("university_shortlists");
  for (const row of shorts) {
    if (fromIds.includes(String(row.counselor_id))) {
      await jsonUpsert("university_shortlists", { ...row, counselor_id: targetId });
    }
  }
  for (const fid of fromIds) {
    if (isUuid(fid) && isUuid(targetId)) {
      await pool.query("UPDATE university_shortlists SET counselor_id = $1 WHERE counselor_id = $2", [targetId, fid]).catch(() => {});
    }
  }
}

function leadOwnedByTelecaller(lead, telecallerId) {
  return String(lead.assigned_telecaller_id || "") === String(telecallerId || "");
}

function isOpenLeadRecord(lead) {
  return lead.entity_type !== "student" && lead.lead_status !== "converted";
}

async function transferTelecallerThreads(fromTelecallerId, toTelecallerId) {
  const convs = await jsonTable("telecaller_conversations");
  for (const conv of convs) {
    if (String(conv.telecaller_id) === String(fromTelecallerId)) {
      await jsonUpsert("telecaller_conversations", { ...conv, telecaller_id: String(toTelecallerId) });
    }
  }
  if (isUuid(fromTelecallerId) && isUuid(toTelecallerId)) {
    await pool
      .query("UPDATE telecaller_conversations SET telecaller_id = $1 WHERE telecaller_id = $2", [
        toTelecallerId,
        fromTelecallerId,
      ])
      .catch(() => {});
  }
}

async function transferTelecallerLeads(fromTelecallerId, toTelecallerId, { req } = {}) {
  const users = await loadUsers();
  const from = users.find((row) => row.id === fromTelecallerId && row.role === "telecaller");
  const to = users.find((row) => row.id === toTelecallerId && row.role === "telecaller");
  if (!from) throw new UserFacingError("Telecaller not found.");
  if (!to) throw new UserFacingError("Target telecaller not found.");
  if (from.id === to.id) throw new UserFacingError("Choose a different telecaller to transfer to.");
  if (to.is_active === false) throw new UserFacingError("Target telecaller is not active.");

  const leads = await jsonTable("student_leads");
  const owned = leads.filter(lead=>isOpenLeadRecord(lead) && leadOwnedByTelecaller(lead,from.id));
  if (owned.some(lead=>!to.branch_ids?.includes(lead.branch_id))) throw new UserFacingError("Request a branch transfer first.");
  let count = 0;
  for (const lead of owned) {
    const before = { ...lead };
    const updated = await saveCheckedAssignment(req, lead, {
      assigned_telecaller_id: to.id,
      status: "assigned",
    });
    if (!updated) throw new UserFacingError("Assignment changed or pending Super Admin selection. Refresh and review.");
    await syncOwnershipOnAssignment(before, updated, { req, batch: true });
    count += 1;
  }
  await transferTelecallerThreads(from.id, to.id);
  if (count) await notify(from.auth_user_id || from.id, "Work transferred", `${count} case(s) transferred.`, "info", await callerDestination(from.id));
  return count;
}

async function deactivateTelecaller(telecallerId) {
  const users = await loadUsers();
  const telecaller = users.find((row) => row.id === telecallerId && row.role === "telecaller");
  if (!telecaller) throw new UserFacingError("Telecaller not found.");

  const profiles = await jsonTable("profiles");
  let updated = false;
  for (const profile of profiles) {
    if (String(profile.user_id) === String(telecaller.id)) {
      await jsonUpsert("profiles", {
        ...profile,
        is_active: false,
        updated_at: new Date().toISOString(),
      });
      updated = true;
    }
  }
  if (!updated) {
    await jsonUpsert("profiles", {
      id: `profile-${telecaller.id}`,
      user_id: String(telecaller.id),
      first_name: telecaller.first_name || "",
      last_name: telecaller.last_name || "",
      phone: telecaller.phone || "",
      is_active: false,
      updated_at: new Date().toISOString(),
    });
  }

  return telecaller;
}

async function transferCounselorStudents(fromCounselorId, toCounselorId, { req } = {}) {
  const counselors = await loadCounselors();
  const from = counselors.find((row) => row.id === fromCounselorId || row.auth_user_id === fromCounselorId);
  const to = counselors.find((row) => row.id === toCounselorId || row.auth_user_id === toCounselorId);
  if (!from) throw new UserFacingError("Counselor not found.");
  if (!to) throw new UserFacingError("Target counselor not found.");
  if (from.id === to.id) throw new UserFacingError("Choose a different counselor to transfer to.");

  const targetId = String(to.id);
  const leads = await jsonTable("student_leads");
  const memberships=await staffBranches(pool,to.auth_user_id||targetId);
  for(const lead of leads.filter(l=>isConvertedForAssignment(l)&&leadOwnedByCounselor(l,from))){
    if(!lead.branch_id) throw new UserFacingError("Move this student to a branch first");
    if(!memberships.includes(lead.branch_id)) throw new UserFacingError("Choose a counselor in the same branch.");
  }
  let count = 0;
  for (const lead of leads) {
    const converted = lead.entity_type === "student" || lead.lead_status === "converted";
    if (!converted || !leadOwnedByCounselor(lead, from)) continue;
    const before = { ...lead };
    const updated = await saveCheckedAssignment(req, lead, { assigned_counselor_id: targetId, status: "assigned" });
    if (!updated) throw new UserFacingError("Assignment changed or pending Super Admin selection. Refresh and review.");
    await syncOwnershipOnAssignment(before, updated, { req, batch: true });
    count += 1;
  }
  await transferCounselorThreads(from, to);
  if (count) await notify(from.auth_user_id || from.id, "Work transferred", `${count} case(s) transferred.`, "info", "/students");
  return count;
}

async function deactivateCounselor(req,counselorId) {
  const counselors = await loadCounselors();
  const counselor = counselors.find((row) => row.id === counselorId || row.auth_user_id === counselorId);
  if (!counselor) throw new UserFacingError("Counselor not found.");

  const leads = await jsonTable("student_leads");
  for (const lead of leads) {
    if (!leadOwnedByCounselor(lead, counselor)) continue;
    await saveCheckedAssignment(req,lead, { assigned_counselor_id: null, status: "unassigned" });
  }

  const keys = counselorKeyIds(counselor);
  const jsonCounselors = await jsonTable("counselors");
  for (const row of jsonCounselors) {
    if (keys.includes(String(row.id)) || keys.includes(String(row.user_id))) {
      await jsonUpsert("counselors", { ...row, is_active: false, updated_at: new Date().toISOString() });
    }
  }

  const authId = String(counselor.auth_user_id || counselor.id);
  const roles = await jsonTable("user_roles");
  const roleRow = roles.find((row) => String(row.user_id) === authId);
  if (roleRow && roleRow.role === "counselor") {
    await jsonDelete(roleRow.id);
  }

  const email = String(counselor.email || "").trim().toLowerCase();
  if (email) {
    await pool.query("DELETE FROM counselor_users WHERE lower(email) = $1", [email]).catch(() => {});
  }
  if (isUuid(counselor.id)) {
    await pool.query("DELETE FROM counselor_users WHERE id = $1", [counselor.id]).catch(() => {});
  }

  return counselor;
}

async function saveCheckedAssignment(req, current, patch) {
  return withTransaction(async client => {
    await activityActor(client,req);
    // Match conversion and preselection lock order. Recheck after competing saves finish.
    const id = current.id;
    const sql = isUuid(id) ? (await client.query("SELECT * FROM student_leads WHERE id=$1 FOR UPDATE", [id])).rows[0] : null;
    const record = (await client.query(
      "SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE", [id],
    )).rows[0];
    const live = record ? { ...record.data, id, branch_id: record.branch_id } : sql;
    if (!live || (live.pending_counselor && (patch.assigned_counselor_id!==undefined||patch.assigned_telecaller_id!==undefined)) || isConvertedForAssignment(live) !== isConvertedForAssignment(current)
        || ["branch_id", "assigned_telecaller_id", "assigned_counselor_id"].some(key =>
          (live[key] || null) !== (current[key] || null))) return null;
    return applyLeadPatch(id, patch, live, client);
  });
}

async function applyLeadPatch(id, patch, assignmentLead = null, client = pool) {
  if (patch.assigned_counselor_id !== undefined) {
    patch.assigned_counselor_id = await resolveCounselorId(patch.assigned_counselor_id);
  }

  const shared = client !== pool ? assignmentLead
    : findLeadJsonRecord(await jsonTable("student_leads"), id) || assignmentLead || (await findWorkLead(id)) || { id };
  const now = new Date().toISOString();

  // Whether the lead is converted is judged on the merged lead (SQL + JSON), so a SQL-only portal
  // sign-up behaves like any other. Only read when a counselor is being given the record.
  const whole = client === pool && patch.assigned_counselor_id ? ((await findWorkLead(id)) || shared) : shared;
  // A counselor given an OPEN lead holds it as its telecaller (see counselorHoldsOpenLead).
  await counselorHoldsOpenLead(whole, patch);
  const convertedLead = patch.lead_status === "converted" || patch.entity_type === "student" || !isOpenLeadRecord(whole);

  // One owner: a telecaller OR a counselor, never both. When a counselor takes a student, the telecaller
  // comes off. Who converted the student is kept (JSON only) so the telecaller's Converted list and
  // conversion rate still count it. That is only ever written for a converted student: an open lead
  // that moves from a telecaller to a counselor was not converted by anyone.
  const jsonOnly = {};
  const heldBy = shared.assigned_telecaller_id || whole.assigned_telecaller_id;
  if (patch.assigned_counselor_id && patch.assigned_telecaller_id === undefined && heldBy) {
    if (convertedLead) {
      jsonOnly.converted_by_telecaller_id = shared.converted_by_telecaller_id || whole.converted_by_telecaller_id || String(heldBy);
    }
    patch.assigned_telecaller_id = null;
  }

  if (patch.assigned_telecaller_id !== undefined) {
    const next = patch.assigned_telecaller_id || null;
    const prev = shared.assigned_telecaller_id || null;
    if (String(next || "") !== String(prev || "")) {
      patch.assigned_telecaller_at = next ? now : null;
    }
  }
  if (patch.assigned_counselor_id !== undefined) {
    const next = patch.assigned_counselor_id || null;
    const prev = shared.assigned_counselor_id || null;
    if (String(next || "") !== String(prev || "")) {
      patch.assigned_counselor_at = next ? now : null;
    }
  }

  if (patch.lead_status === "converted" || patch.entity_type === "student") {
    patch.entity_type = "student";
    patch.lead_stage = "converted";
    patch.lead_status = "converted";
    patch.conversion_date = patch.conversion_date || new Date().toISOString();
    if (!patch.assigned_counselor_id) {
      patch.assigned_counselor_id = null;
      patch.assigned_counselor_at = null;
      patch.status = "unassigned";
    }
  }

  if (isUuid(id)) {
    // The cold-lead details live only in the JSON record. student_leads has no columns for them.
    const keys = Object.keys(patch).filter((key) => !["cooled_at", "cooled_reason"].includes(key)
      && (key !== "preferred_countries" || Array.isArray(patch.preferred_countries)));
    if (keys.length) {
      const sets = keys.map((key, index) => `${key} = $${index + 2}`);
      const values = keys.map((key) =>
        key === "assigned_telecaller_id" || key === "assigned_counselor_id"
          ? staffSqlKey(patch[key])
          : patch[key]);
      if (assignmentLead) {
        // Ownership belongs to this lead alone, even when a student has multiple leads.
        const leadId = shared.id || id;
        if (isUuid(leadId)) {
          await client.query(`UPDATE student_leads SET ${sets.join(", ")} WHERE id = $1`, [leadId, ...values]);
        }
      } else {
        await pool.query(`UPDATE student_leads SET ${sets.join(", ")} WHERE id = $1 OR user_id = $1`, [id, ...values]).catch(() => {});
      }
    }
  }

  const storeId = String(shared.id || id);
  const merged = { ...shared, ...patch, ...jsonOnly, id: storeId, updated_at: now };

  // Assigning staff does not implicitly move a case.
  await jsonUpsert("student_leads", merged, { client, branchId: patch.branch_id || null });

  // CRM 2.6.1 / 2.7 events that depend on what the status changed TO.
  await notifyIfBecameHot(shared, merged);
  if (merged.lead_status === "converted" && shared.lead_status !== "converted") await fireLeadEvent("student_converted", merged);
  return merged;
}

async function notifyIfBecameHot(shared, merged) {
  if (merged.lead_status === "hot" && shared.lead_status !== "hot") {
    const storeId = String(merged.id);
    const owner = merged.assigned_telecaller_id || merged.assigned_counselor_id;
    if (owner) {
      const ownerRole = merged.assigned_telecaller_id ? "telecaller" : "counselor";
      await raiseAlert({
        userId: String(owner),
        role: ownerRole,
        branchId: merged.branch_id || null,
        alertType: "hot_lead_update",
        title: `Hot lead: ${[merged.first_name, merged.last_name].filter(Boolean).join(" ").trim() || merged.full_name || merged.name || "Unnamed lead"}`,
        body: "Marked hot — this one needs a call today.",
        link: ownerRole === "telecaller" ? await callerDestination(owner, storeId) : alertLinkForRole(ownerRole, storeId),
        entityType: "student_leads",
        entityId: storeId,
      }).catch(() => undefined);
    }
  }
}

/**
 * Reads a real table, restricted to the caller's branches.
 *
 * Only the tables that migration 002 gave a branch_id to can be scoped here.
 * Conversations, messages and notifications are keyed to a specific user
 * rather than a branch, so they are filtered by ownership further down.
 */
async function scopedRows(table, orderBy, scope, extra = "") {
  const params = [];
  let where = "";
  if (scope && !scope.allBranches) {
    if (!scope.branchIds?.length) return { rows: [] };
    params.push(scope.branchIds);
    where = " WHERE branch_id = ANY($1::uuid[])";
  }
  return pool
    .query(`SELECT *${extra} FROM ${table}${where} ORDER BY ${orderBy}`, params)
    .catch(readOr(table));
}

/**
 * Files of students in the caller's branches. The student's branch decides, not the one stored on the
 * file: a file saved before the branch rule existed can carry none, and it was missing from the staff lists.
 */
async function scopedDocuments(scope, compact) {
  if (!scope || scope.allBranches) return jsonTable("documents", { scope, dashboard: compact });
  if (!scope.branchIds?.length) return [];
  const { rows } = await pool.query(
    `WITH mine AS (SELECT id, data->>'user_id' AS login FROM app_records
       WHERE table_name='student_leads' AND branch_id=ANY($1::uuid[]) AND coalesce(data->>'merged_into','')='')
     SELECT d.id, d.data, d.branch_id, d.created_at FROM app_records d
     WHERE d.table_name='documents' AND (d.branch_id=ANY($1::uuid[]) OR (d.branch_id IS NULL
       AND d.data->>'user_id' IN (SELECT id FROM mine UNION SELECT login FROM mine WHERE login IS NOT NULL)))
     ORDER BY d.created_at DESC`, [scope.branchIds]);
  return rows.map((row) => ({ id: row.id, ...row.data, branch_id: row.branch_id, created_at: row.created_at }));
}

/**
 * Who referred each lead. The referrer lives in columns on app_records (not in
 * the JSON data), so the generic table reader never returned it and no admin
 * screen could show it. One query, keyed by lead id.
 */
async function loadReferralMap() {
  const { rows } = await pool.query(
    `SELECT r.id, r.referred_by_partner_id, r.referral_code_entered, r.referral_source,
            p.type, COALESCE(NULLIF(p.business_name, ''), p.full_name) AS name
       FROM app_records r
       LEFT JOIN partners p ON p.id = r.referred_by_partner_id
      WHERE r.table_name = 'student_leads' AND r.referred_by_partner_id IS NOT NULL`,
  ).catch(readOr("referrals"));
  return rows && new Map(rows.map((row) => [String(row.id), row]));
}

export function withReferral(lead, referralMap) {
  // Only the attribution columns and partner join can confirm a referral.
  lead = { ...lead };
  for (const key of ["referred_by_partner_id", "referred_by_name", "referred_by_type", "referral_code_entered", "referral_source", "referral_status"]) delete lead[key];
  if (!referralMap) return { ...lead, referral_status: "unavailable" };
  const ref = referralMap.get(String(lead.id));
  if (!ref) return lead;
  return {
    ...lead,
    referred_by_partner_id: String(ref.referred_by_partner_id),
    referred_by_name: ref.name || "Partner name unavailable",
    referred_by_type: ref.type,
    referral_code_entered: ref.referral_code_entered,
    referral_source: ref.referral_source,
  };
}

// How long each of the reads below took, last time. Sent as a Server-Timing header on /api/state so a
// slow screen can be traced to the one read that causes it (browser devtools, Network, Timing).
const STATE_PARTS = ["leads_sql", "leads_json", "docs_sql", "docs_json", "apps", "app_events", "short_sql", "short_json", "conv_sql", "conv_json", "msg_sql", "msg_json", "leave", "attendance", "salary", "notes_json", "notes_sql", "unis", "program_count", "checklists", "chat", "chat_msgs", "tc_conv", "tc_msg", "wa_conv", "wa_msg", "directory", "counselors", "users"];
let lastStateTimings = [];
async function timedAll(names, promises) {
  const started = Date.now();
  const marks = new Array(promises.length).fill(null);
  const out = await Promise.all(promises.map((p, i) => Promise.resolve(p).then((v) => { marks[i] = Date.now() - started; return v; })));
  lastStateTimings = names.map((n, i) => ({ name: n, ms: marks[i] }));
  return out;
}
function stateTimingHeader() {
  return lastStateTimings.filter((t) => t.ms != null).map((t) => `${t.name};dur=${t.ms}`).join(", ");
}

async function loadStateUncached(scope = null, view = 'full') {
  const reads = {};
  const caller = view === 'caller';
  const compact = view !== 'full';
  const none = {rows:[]};
  const [
    sqlLeads,
    jsonLeads,
    sqlDocs,
    jsonDocs,
    jsonApps,
    jsonAppEvents,
    sqlShort,
    jsonShort,
    sqlConv,
    jsonConv,
    sqlMsg,
    jsonMsg,
    sqlLeave,
    sqlAtt,
    sqlSalary,
    jsonNotes,
    sqlNotes,
    jsonUnis,
    programCount,
    jsonChecks,
    jsonChat,
    jsonChatMsgs,
    jsonTcConv,
    jsonTcMsg,
    jsonWaConv,
    jsonWaMsg,
    directory,
    counselors,
    users,
  ] = await timedAll(STATE_PARTS, [
    scopedRows("student_leads", "created_at DESC", scope),
    jsonTable("student_leads", { scope, dashboard: view === "dashboard" }),
    caller ? none : scopedRows("documents", "created_at DESC", scope),
    caller ? [] : scopedDocuments(scope, compact),
    caller ? [] : jsonTable("applications", { scope, dashboard: compact }),
    compact ? [] : jsonTable("application_status_updates"),
    compact && !scope?.allBranches ? none : scopedRows("university_shortlists", "created_at DESC", scope),
    compact && !scope?.allBranches ? [] : jsonTable("university_shortlists", { scope }),
    compact ? none : pool.query("SELECT * FROM private_conversations ORDER BY last_message_at DESC NULLS LAST").catch(readOr("private_conversations")),
    compact ? [] : jsonTable("private_conversations", { scope }),
    compact ? none : pool.query("SELECT * FROM private_messages ORDER BY created_at ASC").catch(readOr("private_messages")),
    compact ? [] : jsonTable("private_messages", { scope }),
    caller ? none : scopedRows("counselor_leave_requests", "applied_on DESC", scope, LEAVE_DAYS),
    caller ? none : pool.query(
      `SELECT id,counselor_id,date::text AS date,clock_in::text AS clock_in,clock_out::text AS clock_out,total_hours,status
       FROM counselor_attendance WHERE $1 OR branch_id=ANY($2::uuid[]) ORDER BY date DESC`,
      [Boolean(scope?.allBranches),scope?.branchIds || []]).catch(readOr("counselor_attendance")),
    compact ? none : scopedRows("counselor_salary_records", "year DESC, month DESC", scope),
    // Not branch-scoped: a notification belongs to a person (the callers keep
    // only the signed-in user's). Most are written without a branch, so a
    // branch-scoped read hid them from branch staff, who then only ever saw
    // the SQL copy — which "mark read" never touched.
    jsonTable("notifications"),
    pool.query("SELECT * FROM notifications ORDER BY created_at DESC").catch(readOr("notifications")),
    compact ? [] : jsonTable("universities"),
    compact ? 0 : catalogProgramCount(),
    compact ? [] : jsonTable("document_checklists"),
    compact ? [] : jsonTable("chat_sessions"),
    compact ? [] : jsonTable("chat_messages"),
    compact ? [] : jsonTable("telecaller_conversations", { scope }),
    compact ? [] : jsonTable("telecaller_messages", { scope }),
    compact ? [] : jsonTable("whatsapp_conversations", { scope }),
    compact ? [] : jsonTable("whatsapp_messages", { scope }),
    studentDirectory(reads),
    loadCounselors(reads),
    loadUsers(reads),
  ]);

  const people = new Map();
  directory.forEach((p,i)=>{
    for(const key of ['uid:'+p.user_id, sameMailbox(p.email) && 'email:'+sameMailbox(p.email)])
      if(key && !people.has(key)) people.set(key,i);
  });
  const referralMap = view==='dashboard' ? new Map() : await loadReferralMap();
  const allLeads = mergeLeadSources(
    sqlLeads.rows.map(asLead),
    jsonLeads.map(asLead).map(lead => withReferral(lead, referralMap)),
  ).map((lead) => {
    const person = directory[Math.min(people.get('uid:'+lead.user_id) ?? Infinity,
      people.get('email:'+sameMailbox(lead.email)) ?? Infinity)];
    if (!person) return lead;
    return {
      ...lead,
      first_name: lead.first_name || person.first_name,
      last_name: lead.last_name || person.last_name,
      email: lead.email || person.email,
      phone: lead.phone || person.phone,
    };
  });
  // Hidden only while the record it was folded into still exists (a deleted student must not hide the lead).
  const leads = visibleLeads(allLeads);

  // Only the full inventory can establish a missing legacy signup. A scoped
  // dashboard must never create a case for a student in another branch.
  const limited = scope && !scope.allBranches;
  if (!limited) {
    const studentIds = new Set(users.filter((row) => row.role === "student").map((row) => row.id));
    // Portal signups with no lead row of their own enter as HOT LEADS, not students.
    // The one exception is somebody who already has real activity against their account
    // (documents, applications, shortlists) — they were converted before this rule existed,
    // so demoting them back to a lead would lose their place in the pipeline.
    const activeStudentIds = new Set();
    for (const row of [...sqlDocs.rows, ...jsonDocs, ...jsonApps]) {
      if (row.user_id) activeStudentIds.add(String(row.user_id));
    }
    for (const row of [...sqlShort.rows, ...jsonShort]) {
      if (row.student_id) activeStudentIds.add(String(row.student_id));
    }

    // Show unlinked legacy accounts for reconciliation without creating leads on a poll.
    for (const person of directory) {
      if (!studentIds.has(person.user_id)) continue;
      if (allLeads.some((lead) => String(lead.user_id) === person.user_id || emailsMatch(lead.email, person.email))) continue;
      const alreadyWorking = activeStudentIds.has(String(person.user_id));
      const synthLead = asLead({
        id: person.user_id,
        user_id: person.user_id,
        email: person.email,
        first_name: person.first_name,
        last_name: person.last_name,
        phone: person.phone,
        assigned_counselor_id: null,
        lead_source: "student_site",
        entity_type: alreadyWorking ? "student" : "lead",
        lead_status: alreadyWorking ? "converted" : "hot",
        lead_stage: alreadyWorking ? "converted" : "hot",
        status: alreadyWorking ? "converted" : "new",
        created_at: person.created_at,
      });
      leads.push(synthLead);
    }
  }

  const visibleStudents = new Set(leads.map(l => String(l.user_id || "")).filter(Boolean));
  const hrIds = new Map(users.map(user => [staffSqlKey(user.id), user.id]));
  const hrPerson = row => ({...row,counselor_id:hrIds.get(row.counselor_id) || row.counselor_id});
  const visibleAppIds = new Set(jsonApps.map((app) => String(app.id)));
  return {
    users: limited ? users.filter(u => u.role !== "student" || visibleStudents.has(String(u.id))) : users,
    // A suspended counselor keeps is_active (their counselor record is untouched; the Counselors page
    // still lists them), but `suspended` says their login is switched off, so pickers can leave them out.
    counselors: counselors.map((c) => {
      const loginId = String(c.auth_user_id || c.user_id || c.id || "");
      const login = users.find((user) => String(user.id) === loginId);
      return { ...c, branch_ids: login?.branch_ids || [], suspended: Boolean(login && login.is_active === false) };
    }),
    telecallers: loadTelecallers(users, counselors),
    leads,
    documents: mergeById(sqlDocs.rows.map(asDocument), jsonDocs.map(asDocument)),
    applications: jsonApps.map(asApplication),
    // Only the timeline of applications this caller can already see.
    applicationEvents: jsonAppEvents.filter((event) => event.application_id && visibleAppIds.has(String(event.application_id))),
    shortlists: mergeById(sqlShort.rows, jsonShort).map((row) => ({
      ...row,
      id: String(row.id),
      student_id: row.student_id == null ? row.student_id : String(row.student_id),
      counselor_id: row.counselor_id == null ? row.counselor_id : String(row.counselor_id),
      university_name: row.university_name || "",
      course_name: row.course_name || "",
      location: row.location || "",
      counselor_notes: row.counselor_notes || "",
      status: row.status || "recommended",
      created_at: row.created_at || null,
    })),
    conversations: mergeById(sqlConv.rows, jsonConv).map((row) => ({
      ...row,
      id: String(row.id),
      student_id: String(row.student_id),
      counselor_id: String(row.counselor_id),
    })),
    messages: mergeById(sqlMsg.rows, jsonMsg).map((row) => ({
      ...row,
      id: String(row.id),
      conversation_id: String(row.conversation_id),
      sender_id: String(row.sender_id),
      receiver_id: String(row.receiver_id),
      message: row.message || "",
      is_read: Boolean(row.is_read),
    })),
    leave: hrEnabled() ? sqlLeave.rows.map(hrPerson) : [],
    attendance: (hrEnabled() ? sqlAtt.rows : []).map((row) => ({
      ...hrPerson(row),
      clock_in: row.clock_in ? String(row.clock_in).slice(0, 8) : null,
      clock_out: row.clock_out ? String(row.clock_out).slice(0, 8) : null,
      date: String(row.date || "").slice(0, 10),
      total_hours: row.total_hours == null ? null : Number(row.total_hours),
    })),
    salary: [],
    notifications: mergeById(
      sqlNotes.rows.map((row) => ({ ...row, message: row.message || row.body || "" })),
      jsonNotes,
    ),
    universities: jsonUnis,
    universityProgramCount: programCount,
    checklists: jsonChecks.sort((a, b) => Number(a.display_order || 0) - Number(b.display_order || 0)),
    chatSessions: jsonChat,
    chatMessages: jsonChatMsgs,
    telecallerConversations: jsonTcConv.map((row) => ({
      ...row,
      id: String(row.id),
      student_id: String(row.student_id),
      telecaller_id: String(row.telecaller_id),
    })),
    telecallerMessages: jsonTcMsg.map((row) => ({
      ...row,
      id: String(row.id),
      conversation_id: String(row.conversation_id),
      sender_id: String(row.sender_id),
      receiver_id: String(row.receiver_id),
      message: row.message || "",
      is_read: Boolean(row.is_read),
    })),
    whatsappConversations: jsonWaConv.map((row) => ({
      ...row,
      id: String(row.id),
      lead_id: String(row.lead_id || ""),
      user_id: row.user_id ? String(row.user_id) : "",
      phone_number: row.phone_number || "",
      assigned_staff_id: row.assigned_staff_id ? String(row.assigned_staff_id) : "",
      staff_role: row.staff_role || "",
    })),
    whatsappMessages: jsonWaMsg.map((row) => ({
      ...row,
      id: String(row.id),
      conversation_id: String(row.conversation_id),
      direction: row.direction || "inbound",
      kind: row.kind || "",
      body: row.body || "",
      staff_id: row.staff_id ? String(row.staff_id) : "",
      is_read: Boolean(row.is_read),
    })),
  };
}

// One shared, short-lived copy of the read below (see server/lib/stateCache.mjs for the reasoning).
// Off by default outside a deployed environment so tests that write straight to the database stay exact.
const STATE_CACHE_MS = Number(
  process.env.STATE_CACHE_MS ?? (process.env.RAILWAY_GIT_COMMIT_SHA || process.env.NODE_ENV === "production" ? 4000 : 0),
);
const stateCache = createStateCache({ ttlMs: STATE_CACHE_MS, compute: loadStateUncached });
studentCaseEvents.on("changed", stateCache.invalidate);
async function loadState(scope = null, view = 'full') {
  return stateCache.get(view+':'+scopeKey(scope), scope, view);
}

async function notify(userId, title, message, type = "info", actionUrl = "", leadId = null) {
  if (!userId) return;
  const now = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(),
    user_id: String(userId),
    title,
    message,
    type,
    action_url: actionUrl,
    ...(leadId && { lead_id: String(leadId) }),
    created_at: now,
    is_read: false,
  };
  await jsonUpsert("notifications", row);
  if (isUuid(userId)) {
    await pool.query(
      "INSERT INTO notifications (id, user_id, title, message, is_read, created_at) VALUES ($1,$2,$3,$4,false,now()) ON CONFLICT (id) DO NOTHING",
      [row.id, userId, title, message],
    ).catch(() => {});
  }
}

async function notifyAdmins(title, message, actionUrl = "") {
  const users = await loadUsers();
  for (const user of users.filter((row) => ADMIN_ROLES.includes(row.role))) {
    await notify(user.id, title, message, "info", actionUrl);
  }
}

// Write once in the conversion transaction. A retry cannot send a second alert
// or tell the branch to assign a student who already has a counselor.
async function notifyConversion(client, student, converter) {
  const plan = student.counselor_override;
  const owner = student.assigned_counselor_id;
  const { rows } = await client.query(`
    SELECT r.user_id, r.role, r.is_active, a.email, a.user_metadata,
      (EXISTS (SELECT 1 FROM user_branches b WHERE b.user_id=r.user_id AND b.branch_id=$1)
        OR (r.branch_id=$1 AND NOT EXISTS (SELECT 1 FROM user_branches b WHERE b.user_id=r.user_id))) AS local
    FROM user_roles r JOIN auth_users a ON a.id=r.user_id
    WHERE r.role IN ('admin','branch_head','super_admin') OR r.user_id=ANY($2::text[])`,
    [student.branch_id, [converter, owner, plan?.selectedBy].filter(Boolean)]);
  const label = id => {
    const person = rows.find(r => r.user_id === id);
    return [person?.user_metadata?.first_name, person?.user_metadata?.last_name].filter(Boolean).join(" ") || person?.email || id;
  };
  const name = [student.first_name, student.last_name].filter(Boolean).join(" ") || "a lead";
  const title = owner ? "Super Admin exception · Counselor already assigned"
    : plan ? "Action required · Preselected counselor unavailable" : "Student needs a counselor";
  const message = `${label(converter)} converted ${name}. ` + (owner
    ? `Super Admin ${label(plan.selectedBy)} selected ${label(owner)}. No assignment needed.`
    : "Assign a counselor manually.");
  for (const user of rows) {
    if (!user.is_active) continue;
    const manager = user.role === "super_admin" || (user.local && ["admin", "branch_head"].includes(user.role));
    if (!manager && user.user_id !== owner) continue;
    await jsonUpsert("notifications", {
      id: crypto.randomUUID(), user_id: user.user_id, created_at: student.conversion_date, is_read: false,
      title: manager ? title : "Student assigned", type: "info", lead_id: student.id,
      message: manager ? message : `${name} is now assigned to you for counseling.`,
      action_url: manager ? `/admin/students/${student.id}` : "/students",
    }, { client, branchId: student.branch_id });
  }
}

const whatsapp = createWhatsAppService({
  jsonTable,
  jsonUpsert,
  notify,
  pool,
  notifyAdmins,
  config: {
    accessToken: WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: WHATSAPP_PHONE_NUMBER_ID,
    otpTemplateName: WHATSAPP_OTP_TEMPLATE_NAME,
    outreachTemplateName: WHATSAPP_OUTREACH_TEMPLATE_NAME,
    verifyToken: WHATSAPP_VERIFY_TOKEN,
  },
});

import {activeBranches,staffPlacement,placement} from "../lib/branchRouting.mjs";
import {appendEnquiry,closeReview} from "../lib/contactReviews.mjs";
import {markOffice,routingInfo,moveRecord} from "../lib/branchMoves.mjs";
import {publicCourses,publicUniversities,readFilters} from "../lib/catalog/publicSearch.mjs";
const router = express.Router();
router.get("/api/public/branches",safely(async(req,res)=>{
  if(!await allowedAttempt(pool,"public-branches",req.ip || req.socket?.remoteAddress || "unknown",300))
    return res.status(429).json({error:"Too many branch requests. Please try again later."});
  const branches=await activeBranches(pool);
  res.set("Cache-Control","public, max-age=60").json(branches.map(({id,name,city})=>({id,name,city})));
}));
// University search for the public website. Published facts only; see publicSearch.mjs.
const publicCatalogue=read=>safely(async(req,res)=>{
  if(!await allowedAttempt(pool,"public-universities",req.ip || req.socket?.remoteAddress || "unknown",600))
    return res.status(429).json({error:"Too many searches. Please try again in a few minutes."});
  let filters;
  try{filters=readFilters(req.query);}
  catch(error){return failRequest(res,error.status||400,"request",error);}
  res.set("Cache-Control","public, max-age=60").json(await read(req,filters));
});
router.get("/api/public/universities",publicCatalogue((_req,filters)=>publicUniversities(pool,filters)));
router.get("/api/public/universities/courses",publicCatalogue((req,filters)=>publicCourses(pool,req.query.id,filters)));
router.post("/api/branches/:id/head-office",superAdminAuth,safely(async(req,res)=>{
  const result=await withTransaction(db=>markOffice(db,req));
  res.status(result.status||200).json(result);
}));
router.post("/api/contact-reviews/:id",[session,requireRole(["admin","super_admin"],"Branch management"),branchScope],safely(async(req,res)=>{
  if(!req.scope || (req.user.role!=="super_admin" && !req.scope.allBranches && !req.scope.branchIds?.length))
    return res.status(403).json({error:"Branch access required."});
  const result=await withTransaction(db=>closeReview(db,req));
  res.status(result.status||200).json(result);
}));

router.get("/api/branch-routing",[session,requireRole(BRANCH_ADMIN_ROLES,"Branch management"),branchScope],safely(async(req,res)=>{
  if(!req.scope.allBranches && !req.scope.branchIds?.length) return res.status(403).json({error:"Branch coverage required."});
  res.json(await routingInfo(pool,req));
}));

// Any write through this router drops the shared read cache, so the person who just changed something
// sees it on their next read instead of after the cache's few seconds.
router.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    res.on("finish", () => stateCache.invalidate());
  }
  next();
});
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

router.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, database: "connected" });
  } catch {
    res.status(503).json({ ok: false, error: "PostgreSQL is not connected" });
  }
});

router.post("/api/auth/signup", async (req, res) => {
  try {
    if (IS_PRODUCTION && !ADMIN_SIGNUP_OPEN) {
      const submitted = String(req.body.code || "");
      if (!ADMIN_SIGNUP_CODE) {
        return res.status(403).json({
          error: "Admin signup is closed on this server. An admin must set ADMIN_SIGNUP_CODE in Railway variables, or create your account under Users.",
        });
      }
      if (submitted !== ADMIN_SIGNUP_CODE) {
        return res.status(403).json({ error: "That signup code is not valid." });
      }
    } else if (ADMIN_SIGNUP_CODE && String(req.body.code || "") !== ADMIN_SIGNUP_CODE) {
      return res.status(403).json({ error: "That signup code is not valid." });
    }

    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const firstName = String(req.body.firstName || "").trim();
    const lastName = String(req.body.lastName || "").trim();
    const phone = String(req.body.phone || "").trim();
    if (!email || !strongPassword(password,email)) {
      return res.status(400).json({ error: "Email and a password of at least 8 characters, different from the email and not all digits are required." });
    }
    if (!firstName || !lastName) {
      return res.status(400).json({ error: "First name and last name are required." });
    }
    const existing = await pool.query("SELECT id FROM auth_users WHERE lower(email) = $1", [email]);
    if (existing.rows[0]) {
      return res.status(400).json({ error: "An account with this email already exists. Sign in instead." });
    }
    const id = `admin-${crypto.randomUUID()}`;
    await createAccount(pool, {
      id,
      email,
      passwordHash: hashPassword(password),
      metadata: { first_name: firstName, last_name: lastName, phone },
      role: "admin",
    });
    try {
      await jsonUpsert("profiles", {
        id: `profile-${id}`,
        user_id: id,
        first_name: firstName,
        last_name: lastName,
        phone,
        country: "India",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    } catch (error) {
      await discardAccount(pool, { id }).catch((cleanup) => appLog.error("Could not remove the half-created account:", cleanup));
      throw error;
    }
    const user = publicUser({ id, email, first_name: firstName, last_name: lastName, phone }, "admin");
    res.json({ ...(await issueSession(user)), user });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/auth/telecaller-signup", async (req, res) => {
  try {
    if (!TELECALLER_SIGNUP_CODE) {
      return res.status(403).json({ error: "Self signup is switched off. Ask an admin to create your account." });
    }
    if (String(req.body.code || "") !== TELECALLER_SIGNUP_CODE) {
      return res.status(403).json({ error: "That signup code is not valid." });
    }
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const firstName = String(req.body.firstName || "").trim();
    const lastName = String(req.body.lastName || "").trim();
    const phone = String(req.body.phone || "").trim();
    if (!email || !strongPassword(password,email)) {
      return res.status(400).json({ error: "Email and a password of at least 8 characters, different from the email and not all digits are required." });
    }
    if (!firstName || !lastName) {
      return res.status(400).json({ error: "First name and last name are required." });
    }
    const existing = await pool.query("SELECT id FROM auth_users WHERE lower(email) = $1", [email]);
    if (existing.rows[0]) {
      return res.status(400).json({ error: "An account with this email already exists. Sign in instead." });
    }
    const id = `user-${crypto.randomUUID()}`;
    // A person registering themselves cannot choose their own branch, and none is assumed for
    // them: the account exists with its role and no branch access until an admin assigns one.
    await createAccount(pool, {
      id,
      email,
      passwordHash: hashPassword(password),
      metadata: { first_name: firstName, last_name: lastName, phone },
      role: "telecaller",
      allowUnassigned: true,
    });
    try {
      await jsonUpsert("profiles", {
        id: `profile-${id}`,
        user_id: id,
        first_name: firstName,
        last_name: lastName,
        phone,
        country: "India",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    } catch (error) {
      await discardAccount(pool, { id }).catch((cleanup) => appLog.error("Could not remove the half-created account:", cleanup));
      throw error;
    }
    const users = await loadUsers();
    for (const admin of users.filter((row) => ADMIN_ROLES.includes(row.role))) {
      await notify(admin.id, "New telecaller registered", `${firstName} ${lastName} created a telecaller account. Assign a branch so they can start.`, "info", "/admin/telecallers");
    }
    const user = publicUser({ id, email, first_name: firstName, last_name: lastName, phone }, "telecaller");
    res.json({ ...(await issueSession(user)), user });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

// Staff sign-in attempt limit: after 8 wrong passwords for one email, or 30
// from one IP address, within 15 minutes, sign-in waits. A correct password
// clears that email's count. (In memory: one server instance on Railway.)
const SIGNIN_WINDOW_MS = 15 * 60 * 1000;
const signinFailures = new Map();
function tooManyFailures(key, limit) {
  const hit = signinFailures.get(key);
  if (!hit || Date.now() - hit.first > SIGNIN_WINDOW_MS) return false;
  return hit.count >= limit;
}
function recordFailure(key) {
  const hit = signinFailures.get(key);
  if (!hit || Date.now() - hit.first > SIGNIN_WINDOW_MS) signinFailures.set(key, { first: Date.now(), count: 1 });
  else hit.count += 1;
  if (signinFailures.size > 5000) signinFailures.delete(signinFailures.keys().next().value);
}

/** One row in the activity log for a sign-in event. Never lets a logging problem stop the sign-in. */
async function logSignIn(req, action, who, detail = {}) {
  try {
    await auditOn(pool, { user: who ? { id: who.id, role: who.role } : null, headers: req.headers, ip: req.ip }, action, "auth_users", who?.id || null, detail);
  } catch (error) {
    appLog.error("sign-in audit failed:", error.message || error);
  }
}

router.post("/api/auth/signin", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const ipKey = `ip:${req.ip || "?"}`;
    const emailKey = `email:${email}`;
    if (tooManyFailures(emailKey, 8) || tooManyFailures(ipKey, 30)) {
      return res.status(429).json({ error: "Too many sign-in attempts. Wait 15 minutes and try again, or ask an admin to reset your password." });
    }
    const found = await pool.query("SELECT * FROM auth_users WHERE lower(email) = $1", [email]);
    const row = found.rows[0];
    const studentLogin=row && (await pool.query("SELECT 1 FROM user_roles WHERE user_id=$1 AND role='student'",[row.id])).rowCount;
    if (studentLogin &&
        !await allowedAttempt(pool,"signin",row.id,8)) {
      return res.status(429).json({error:"Too many sign-in attempts. Wait 15 minutes."});
    }
    if (!row || !verifyPassword(password, row.password)) {
      recordFailure(emailKey);
      recordFailure(ipKey);
      await logSignIn(req, "auth.signin_failed", row ? { id: row.id, role: null } : null, { email, reason: row ? "wrong_password" : "unknown_email" });
      return res.status(401).json({ error: "Wrong email or password." });
    }
    signinFailures.delete(emailKey);
    if (!String(row.password).startsWith("scrypt:")) {
      const next = hashPassword(password);
      await pool.query("UPDATE auth_users SET password = $2 WHERE id = $1", [row.id, next]);
      row.password = next;
    }
    const outcome = await signInOutcome(row);
    if(studentLogin && !outcome.error) await creditSuccess(pool,"signin",row.id);
    if (outcome.error) {
      await logSignIn(req, "auth.signin_blocked", { id: row.id, role: null }, { email, reason: outcome.code || outcome.error });
      return res.status(outcome.status).json({ error: outcome.error, code: outcome.code });
    }
    if (outcome.mfa) {
      await logSignIn(req, "auth.code_sent", { id: row.id, role: outcome.role }, { email, to: outcome.mfa.masked });
      return res.json({ mfaRequired: true, challengeId: outcome.mfa.challengeId, masked: outcome.mfa.masked });
    }
    await logSignIn(req, "auth.signin", { id: row.id, role: outcome.session.user?.role }, { email, withCode: false });
    res.json(outcome.session);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/**
 * Everything that happens once the password is right. With WhatsApp sign-in codes on, no session is issued
 * here: the code step (below) issues it. Both paths run the same account checks.
 */
async function signInOutcome(row, { skipMfa = false } = {}) {
  // The same decision every later request will get from `session`: no token is issued for an
  // account that check would refuse. A failed lookup throws and answers 500, never a token.
  const access = await resolveAccountIdentity(pool, row.id);
  if (!access.ok) {
    const error = access.code === "ACCOUNT_DISABLED" ? "This account is disabled. Ask an admin." : access.error;
    return { error, status: access.status, code: access.code };
  }
  noteWarnings(access.identity);
  const role = access.identity.role;
  const mfa = skipMfa ? { required: false } : await beginLoginMfa({ pool, userId: row.id, role, send: sendWhatsAppOtpTemplate });
  if (mfa.error) return mfa;
  if (mfa.required) return { mfa, role };
  const profiles = await jsonTable("profiles");
  const profile = profiles.find((item) => String(item.user_id) === String(row.id));
  const user = publicUser({ ...row, first_name: profile?.first_name, last_name: profile?.last_name, phone: profile?.phone }, role);
  return { session: { ...(await issueSession(user)), user } };
}

const mfaTries = new Map();
function mfaLimited(req) {
  const key = req.ip || "?";
  const hit = mfaTries.get(key);
  if (!hit || Date.now() - hit.first > SIGNIN_WINDOW_MS) { mfaTries.set(key, { first: Date.now(), count: 1 }); return false; }
  hit.count += 1;
  if (mfaTries.size > 5000) mfaTries.delete(mfaTries.keys().next().value);
  return hit.count > 40;
}

router.post("/api/auth/mfa/verify", async (req, res) => {
  try {
    if (mfaLimited(req)) return res.status(429).json({ error: "Too many attempts. Wait 15 minutes and sign in again." });
    const result = await checkLoginCode({ pool, challengeId: String(req.body.challengeId || ""), code: req.body.code });
    if (!result.ok) {
      await logSignIn(req, "auth.code_failed", null, { reason: result.error });
      return res.status(result.status).json({ error: result.error });
    }
    const found = await pool.query("SELECT * FROM auth_users WHERE id = $1", [result.userId]);
    if (!found.rows[0]) return res.status(401).json({ error: "Wrong or expired code." });
    const outcome = await signInOutcome(found.rows[0], { skipMfa: true });
    if (outcome.error) return res.status(outcome.status).json({ error: outcome.error, code: outcome.code });
    await logSignIn(req, "auth.signin", { id: found.rows[0].id, role: outcome.session.user?.role }, { email: found.rows[0].email, withCode: true });
    res.json(outcome.session);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/auth/mfa/resend", async (req, res) => {
  try {
    if (mfaLimited(req)) return res.status(429).json({ error: "Too many attempts. Wait 15 minutes and sign in again." });
    const result = await resendLoginCode({ pool, challengeId: String(req.body.challengeId || ""), send: sendWhatsAppOtpTemplate });
    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ ok: true, masked: result.masked });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/**
 * Rebuilds the account behind a refresh token, with the same checks sign-in makes.
 *
 * A refresh is a new sign-in in everything but the password, so an account that has been disabled,
 * demoted or moved since the last one must not get a token carrying the old answer.
 */
async function accountForRefresh(userId) {
  const found = await pool.query("SELECT * FROM auth_users WHERE id::text = $1", [String(userId)]);
  const row = found.rows[0];
  if (row) {
    const access = await resolveAccountIdentity(pool, row.id);
    if (!access.ok) {
      return {
        ok: false,
        status: access.status,
        code: access.code,
        error: access.code === "ACCOUNT_DISABLED" ? "This account is disabled. Ask an admin." : access.error,
      };
    }
    noteWarnings(access.identity);
    const profiles = await jsonTable("profiles");
    const profile = profiles.find((item) => String(item.user_id) === String(row.id));
    return {
      ok: true,
      user: publicUser(
        { ...row, first_name: profile?.first_name, last_name: profile?.last_name, phone: profile?.phone },
        access.identity.role,
      ),
    };
  }
  // A counselor token is signed with the counselor_users id, which can differ from the auth_users id.
  // The account is still the auth_users row, so match on email and judge that row: a counselor whose
  // login has been deleted or disabled must not refresh on the strength of a leftover portal row.
  const counselor = await pool.query("SELECT * FROM counselor_users WHERE id::text = $1", [String(userId)]);
  const email = counselor.rows[0]?.email;
  if (email) {
    const linked = await pool.query("SELECT * FROM auth_users WHERE lower(email) = lower($1)", [String(email)]);
    if (linked.rows[0]) {
      const access = await resolveAccountIdentity(pool, linked.rows[0].id);
      if (!access.ok) {
        return {
          ok: false,
          status: access.status,
          code: access.code,
          error: access.code === "ACCOUNT_DISABLED" ? "This account is disabled. Ask an admin." : access.error,
        };
      }
      noteWarnings(access.identity);
      return { ok: true, user: { ...publicUser(counselor.rows[0], access.identity.role), id: String(userId) } };
    }
  }
  return { ok: false, status: 401, code: "ACCOUNT_MISSING", error: "That account no longer exists. Sign in again." };
}

/**
 * Exchanges a refresh token for a new access token and the next refresh token.
 *
 * Unauthenticated on purpose: the expired access token is exactly what the caller cannot present.
 * The refresh token is the credential, it is single-use, and reuse ends the whole sign-in.
 */
router.post("/api/auth/refresh", async (req, res) => {
  let rotated;
  try {
    rotated = await rotateRefreshToken(pool, req.body?.refreshToken, req.body?.newTab === true, {key:JWT_SECRET,id:req.body?.retryId});
  } catch (error) {
    if (error instanceof RefreshRejected) {
      if(res.locals) res.locals.sessionEnd=error.code;
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    return failRequest(res,500,"refresh",error);
  }
  try {
    const account = await accountForRefresh(rotated.userId);
    if (!account.ok) {
      if(res.locals) res.locals.sessionEnd=account.code==="ACCOUNT_DISABLED"?"ACCOUNT_DISABLED":"ACCOUNT_UNAVAILABLE";
      // The rotation already minted the next token. An account that may no longer sign in must not
      // keep one, so the sign-in ends here rather than at the next refresh.
      await revokeFamily(pool, rotated.familyId, account.code === "ACCOUNT_DISABLED" ? "account disabled" : "account unavailable");
      return res.status(account.status).json({ error: account.error, code: account.code });
    }
    res.json({
      token: signUser(account.user),
      expiresIn: ACCESS_TOKEN_TTL,
      refreshToken: rotated.tab?.token || rotated.token,
      ...(rotated.tab ? {tabSeed:rotated.token} : {}),
      refreshExpiresAt: rotated.expiresAt.toISOString(),
      user: account.user,
    });
  } catch (error) {
    return failRequest(res,500,"refresh",error);
  }
});

/**
 * Ends a sign-in. Unauthenticated for the same reason as refresh: signing out must work when the
 * access token has already expired, and presenting a refresh token is itself the proof of holding it.
 *
 * This is what makes sign-out mean something. The access token still runs out its few minutes - that
 * is the price of a stateless token - but nothing will issue another.
 */
router.post("/api/auth/signout", async (req, res) => {
  const presented = String(req.body?.refreshToken || "");
  if (!presented) return res.json({ ok: true });
  try {
    const { rows } = await pool.query(
      "SELECT family_id FROM auth_refresh_tokens WHERE token_hash = encode(sha256($1::bytea), 'hex')",
      [presented],
    );
    // Unknown tokens answer ok as well: sign-out is not a place to confirm whether a token is real.
    if (rows[0]) await revokeFamily(pool, rows[0].family_id, "signed out");
    res.json({ ok: true });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/** Signs the current user out of every device, for a lost or stolen laptop. */
router.post("/api/auth/signout-everywhere", session, async (req, res) => {
  try {
    const revoked = await revokeAllForUser(pool, req.user.id, "signed out everywhere");
    res.json({ ok: true, sessionsEnded: revoked });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/me", session, async (req, res) => {
  const found = await pool.query("SELECT * FROM auth_users WHERE id = $1", [req.user.id]);
  if (!found.rows[0]) return res.status(401).json({ error: "Account not found" });
  // The role the backend enforces is the one `session` already resolved; show exactly that.
  const role = req.user.role;
  const profiles = await jsonTable("profiles");
  const profile = profiles.find((item) => String(item.user_id) === String(req.user.id));
  res.json({
    user: publicUser({ ...found.rows[0], first_name: profile?.first_name, last_name: profile?.last_name, phone: profile?.phone }, role),
    access: { role, branch_id: req.user.branch_id, branch_ids: req.user.branch_ids },
  });
});

// ---------------------------------------------------------------------------
// Telecaller portal API
//
// Every route here is scoped to the signed-in telecaller. A telecaller can only
// read and write leads where assigned_telecaller_id is their own id, enforced
// server-side on each request rather than trusted from the client.
// ---------------------------------------------------------------------------

const TELECALLER_LEAD_FIELDS = [
  "first_name", "last_name", "email", "phone",
  "field_of_interest", "academic_score", "preferred_countries",
  "lead_status", "next_follow_up_date", "notes", "priority",
];

const CALL_OUTCOMES = callOutcomes.map(([key]) => key);

/**
 * Every id that belongs to the same person as `id`. One person can carry two:
 * the id they sign in with (auth_users.id) and a separate one minted when they
 * were promoted between roles (counselor_users.id). Admin screens may assign a
 * lead to either, so ownership has to be judged by person, not by one id.
 */
function sameLoginIds(users, counselors, id) {
  const people = [
    ...(users || []).map((u) => ({ ids: [u.id], email: u.email })),
    ...(counselors || []).map((c) => ({ ids: [c.id, c.auth_user_id, c.user_id], email: c.email })),
  ];
  const ids = new Set([String(id)]);
  const emails = new Set(
    people
      .filter((p) => p.ids.some((x) => x != null && String(x) === String(id)))
      .map((p) => String(p.email || "").trim().toLowerCase())
      .filter(Boolean),
  );
  for (const p of people) {
    if (!emails.has(String(p.email || "").trim().toLowerCase())) continue;
    for (const x of p.ids) if (x != null && x !== "") ids.add(String(x));
  }
  return ids;
}

/**
 * The one rule for a telecaller (or a counselor doing telecalling) acting on a lead, from a list or by a
 * direct id: the lead is assigned to this person NOW and it sits in a branch they belong to NOW.
 * Either alone is not enough: an old or wrong assignment must not reach a lead in another branch.
 * `scope` is the caller's req.scope and is required, so a new route cannot forget the branch half.
 * The checks only read; nothing is written and nothing is sent until the caller gets { lead } back.
 */
async function leadInCallerScope(scope, lead) {
  if (scope === undefined) throw new Error("A lead access check needs the caller's branch scope.");
  const check = await checkLeadInScope(pool, scope, lead.id);
  if (check.ok) return null;
  // A SQL-only portal sign-up has no JSON record for checkLeadInScope to read: judge it by the branch
  // the merged lead carries instead. A lead with no branch stays refused for a branch-limited caller.
  if (check.code === "NOT_FOUND" && branchInScope(scope, lead.branch_id)) return null;
  return "That lead is outside your branches.";
}

async function ownedLead(telecallerId, leadId, scope, workLeads = null) {
  // The merged lead (SQL + JSON), matched by id or user_id, so a counselor or telecaller can work a
  // SQL-only portal sign-up they hold, not only a lead with a JSON record under that exact id.
  // `workLeads` (loadWorkLeads()) may be passed in when checking many leads at once.
  const lead = workLeads ? findInWorkLeads(workLeads, leadId) : await findWorkLead(leadId);
  if (!lead) return { error: "Lead not found." };
  if (isConvertedForAssignment(lead) || !(await callerMatches(telecallerId, lead))) return { error: "That lead is not assigned to you." };
  const outside = await leadInCallerScope(scope, lead);
  if (outside) return { error: outside };
  return { lead };
}

async function callerMatches(login, lead) {
  if (!login || !lead.assigned_telecaller_id) return false;
  if (String(lead.assigned_telecaller_id) === String(login)) return true;
  const [users, counselors] = await Promise.all([loadUsers(), loadCounselors()]);
  return sameLoginIds(users, counselors, login).has(String(lead.assigned_telecaller_id));
}

// Contact and conversion may receive a portal user ID. Resolve exactly one lead,
// never by email. A shared record takes precedence over a stale SQL mirror.
async function withCallingLead(req, action, { superOverride = false, conversion=false } = {}) {
  const key = String(req.params.id);
  const login = req.user.id;
  const denied = { status: 403, error: "This lead is not assigned to you in your branch." };
  if (superOverride && (req.user.role !== ROLES.SUPER_ADMIN || !req.scope?.allBranches)) return denied;
  return withTransaction(async client => {
    const { rows } = await client.query(`
      SELECT id FROM app_records WHERE table_name='student_leads' AND id=$1
      UNION
      SELECT id::text FROM student_leads WHERE id=$2`, [key, isUuid(key) ? key : null]);
    let id = rows[0]?.id;
    if (!id && !superOverride) {
      const aliases = await client.query(`
        SELECT id FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1
        UNION
        SELECT s.id::text FROM student_leads s WHERE s.user_id=$2
          AND NOT EXISTS (SELECT 1 FROM app_records a WHERE a.table_name='student_leads' AND a.id=s.id::text)
        LIMIT 2`, [key, isUuid(key) ? key : null]);
      if (aliases.rows.length === 1) id = aliases.rows[0].id;
    }
    if (!id) return denied;
    const sql = isUuid(id) ? (await client.query(
      "SELECT * FROM student_leads WHERE id=$1 FOR UPDATE", [id])).rows[0] : null;
    const record = (await client.query(
      "SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE", [id])).rows[0];
    if (!record && !sql) return denied;
    const lead = record ? { ...record.data, id, branch_id: record.branch_id } : asLead(sql);
    if (lead.merged_into || (key !== id && String(lead.user_id || "") !== key)
        || (!(conversion && !lead.branch_id && !isConvertedForAssignment(lead)) && !branchInScope(req.scope, lead.branch_id))) return denied;
    if (!superOverride && record) {
      if (isConvertedForAssignment(lead) && lead.counselor_override?.outcome === "activated"
          && lead.converted_by_telecaller_id === login) {
        return { already: true, updated: { id, entity_type: "student", lead_status: "converted", conversion_date: lead.conversion_date } };
      }
      if (!(await callerMatches(login, lead))) return denied;
    }
    if (!record) {
      if (!superOverride) {
        if (!login || lead.assigned_telecaller_id !== staffSqlKey(login)) return denied;
        lead.assigned_telecaller_id = login;
      }
      // Seed the canonical record only for an authorized write. Never replace a concurrent assignment.
      const inserted = await client.query(`INSERT INTO app_records (id, table_name, data, branch_id)
        VALUES ($1,'student_leads',$2::jsonb,$3) ON CONFLICT (id) DO NOTHING`,
        [id, JSON.stringify(lead), lead.branch_id]);
      if (!inserted.rowCount) return denied;
    }
    await activityActor(client,req);
    const result = await action(client, lead, sql?.branch_id);
    if (result.error) throw Object.assign(new Error(result.error), { callingResult: result });
    return result;
  }).catch(error => {
    if (error.callingResult) return error.callingResult;
    throw error;
  });
}

async function ownedCounselorLead(counselorUserId, leadId) {
  const counselors = await loadCounselors();
  const counselor = counselors.find(
    (row) => String(row.auth_user_id || "") === String(counselorUserId) || String(row.id) === String(counselorUserId),
  );
  if (!counselor) return { error: "Counselor profile not found." };

  const lead = findLeadJsonRecord(await jsonTable("student_leads"), leadId);
  if (!lead) return { error: "Lead not found." };
  if (!leadOwnedByCounselor(lead, counselor)) {
    return { error: "That lead is not assigned to you." };
  }
  return { lead, counselor };
}

// Telecaller ids are not always real UUIDs (self-signup mints "user-<uuid>"), so chat is
// stored in the flexible app_records JSON tables rather than the UUID-typed
// private_conversations/private_messages tables the counselor portal uses.
async function ownedStudentLead(telecallerId, studentId, scope) {
  const rows = await jsonTable("student_leads");
  const key = String(studentId || "");
  const matches = rows.filter(row => key && (String(row.id) === key || String(row.user_id || "") === key));
  const lead = matches.length === 1 ? matches[0] : null;
  if (!lead) return { error: "This lead has no student portal account yet." };
  if (isConvertedForAssignment(lead) || String(lead.assigned_telecaller_id || "") !== String(telecallerId)) {
    return { error: "That lead is not assigned to you." };
  }
  const outside = await leadInCallerScope(scope, lead);
  if (outside) return { error: outside };
  return { lead };
}

/** A telecaller chat belongs to a lead (by student id). Using the chat needs the same rule as the lead. */
async function ownedConversationLead(req, conversation) {
  return ownedStudentLead(req.user.id, String(conversation?.student_id || ""), req.scope);
}

/**
 * WhatsApp threads: a thread is the telecaller's only through a lead that passes ownedLead (assigned to them
 * now, in their branches now). A thread whose lead cannot be found is refused, never guessed.
 */
async function telecallerOwnsThread(req, conversation, leads, workLeads = null) {
  const byId = (leads || []).filter((lead) => String(lead.id) === String(conversation?.lead_id || "\u0000"));
  const candidates = byId.length
    ? byId
    : (leads || []).filter(
        (lead) =>
          conversation?.phone_number &&
          (whatsapp.phonesMatch(lead.phone, conversation.phone_number) ||
            whatsapp.phonesMatch(lead.whatsapp_number, conversation.phone_number)),
      );
  for (const lead of candidates) {
    if (!(await ownedLead(req.user.id, lead.id, req.scope, workLeads)).error) return true;
  }
  return false;
}

/**
 * A counselor's WhatsApp thread (Stream 1, M1.2). `staffCanViewConversation` already checks that the
 * thread is assigned to them; this adds the branch half of the rule, so the lead behind the thread must
 * be assigned to this counselor NOW and sit in a branch they belong to NOW. A thread whose lead cannot
 * be found is refused rather than guessed, which is how the telecaller routes behave.
 */
async function counselorOwnsThread(req, conversation, leads) {
  const counselors = await loadCounselors();
  const counselor = counselors.find(
    (row) => String(row.auth_user_id || "") === String(req.user.id) || String(row.id) === String(req.user.id),
  );
  const byId = (leads || []).filter((lead) => String(lead.id) === String(conversation?.lead_id || "\u0000"));
  const candidates = byId.length
    ? byId
    : (leads || []).filter(
        (lead) =>
          conversation?.phone_number &&
          (whatsapp.phonesMatch(lead.phone, conversation.phone_number) ||
            whatsapp.phonesMatch(lead.whatsapp_number, conversation.phone_number)),
      );
  for (const lead of candidates) {
    if (counselor && !leadOwnedByCounselor(lead, counselor)) continue;
    if ((await checkLeadInScope(pool, req.scope, lead.id)).ok) return true;
  }
  return false;
}

/** The same test for a list, with the leads already narrowed to this telecaller's current, in-scope leads. */
function threadBelongsToLeads(conversation, leads) {
  return (leads || []).some(
    (lead) =>
      String(lead.id) === String(conversation.lead_id || "\u0000") ||
      (conversation.phone_number &&
        (whatsapp.phonesMatch(lead.phone, conversation.phone_number) ||
          whatsapp.phonesMatch(lead.whatsapp_number, conversation.phone_number))),
  );
}

router.get("/api/telecaller/state", telecallerAuth, async (req, res) => {
  try {
    const state = await loadState(req.scope,"caller");
    // A lead is in this telecaller's queue only when BOTH hold: it is assigned to them AND it sits in a
    // branch they currently belong to (`state` is already filtered by req.scope). An old or wrong
    // assignment therefore cannot expose a lead from another branch, and a lead with no branch stays out of
    // every branch-scoped queue until an admin assigns one (the startup preflight warns about those).
    const myIds = sameLoginIds(state.users, state.counselors, req.user.id);
    const mine = state.leads.filter((lead) => myIds.has(String(lead.assigned_telecaller_id || "")));
    const mineOpen = mine.filter(
      (lead) => lead.entity_type !== "student" && lead.lead_status !== "converted",
    );

    // Fetch messages only after the existing ownership and scope checks.
    const threadRows = async (table,field,ids) => {
      if (!ids.length) return [];
      const {rows}=await pool.query(
        "SELECT id,data,branch_id,created_at FROM app_records WHERE table_name=$1 AND data->>$2::text=ANY($3::text[]) ORDER BY created_at DESC",
        [table,field,ids]);
      return rows.map(({id,data,branch_id,created_at})=>({id,...data,branch_id,created_at}));
    };
    const [allConversations,waConv] = mineOpen.length ? await Promise.all([
      threadRows("telecaller_conversations","telecaller_id",[String(req.user.id)]),
      jsonTable("whatsapp_conversations"),
    ]) : [[],[]];
    // Chats and WhatsApp threads follow the same rule as the leads: only through a lead that is mine now and in scope.
    const myStudentKeys = new Set(mineOpen.flatMap((lead) => [String(lead.user_id || ""), String(lead.id)]).filter(Boolean));
    const myConversations = allConversations.filter(
      (row) => String(row.telecaller_id) === String(req.user.id) && myStudentKeys.has(String(row.student_id)),
    );
    const myConversationIds = new Set(myConversations.map((row) => String(row.id)));
    const myWhatsAppConversations = waConv.filter(
      (row) =>
        whatsapp.staffCanViewConversation(row, req.user, state.counselors || [], mineOpen) &&
        threadBelongsToLeads(row, mineOpen),
    );
    const myWhatsAppIds = new Set(myWhatsAppConversations.map((row) => String(row.id)));
    const [allMessages,waMsg] = await Promise.all([
      threadRows("telecaller_messages","conversation_id",[...myConversationIds]),
      threadRows("whatsapp_messages","conversation_id",[...myWhatsAppIds]),
    ]);
    // Students they converted that a counselor now owns: listed (Converted, conversion rate) but not theirs,
    // so they give no access to the student's chats.
    const convertedByMe = state.leads.filter(lead => isConvertedForAssignment(lead)
      && myIds.has(String(lead.converted_by_telecaller_id || lead.assigned_telecaller_id || "")))
      .map(({ id, conversion_date, first_name, last_name, full_name, name }) => ({
        id, conversion_date, entity_type: "student", lead_status: "converted",
        first_name: first_name || (last_name ? "" : full_name || name || "Name not provided"),
        last_name: last_name || "", email: "", phone: "", preferred_countries: [],
      }));
    const steps = await leadSteps(mineOpen);
    res.json({
      callingHistory: await callingHistory(req),
      leads: [...mineOpen.map((lead) => ({ ...lead, ...steps.get(String(lead.id)) })), ...convertedByMe],
      notifications: state.notifications.filter((row) => String(row.user_id) === String(req.user.id)),
      counselors: state.counselors.map((row) => ({
        id: row.id,
        first_name: row.first_name,
        last_name: row.last_name,
        specializations: row.specializations || [],
      })),
      conversations: myConversations,
      messages: allMessages.filter((row) => myConversationIds.has(String(row.conversation_id))),
      whatsappConversations: myWhatsAppConversations,
      whatsappMessages: waMsg.filter((row) => myWhatsAppIds.has(String(row.conversation_id))),
    });
  } catch (error) {
    if (databaseBusy(error)) return busyResponse(res);
    failRequest(res, 500, "load", error);
  }
});

router.get("/api/telecaller/whatsapp", telecallerAuth, async (req, res) => {
  try {
    const state = await loadState(req.scope);
    const mineOpen = state.leads.filter(
      (lead) =>
        String(lead.assigned_telecaller_id || "") === String(req.user.id) &&
        lead.entity_type !== "student" &&
        lead.lead_status !== "converted",
    );

    const [waConv, waMsg] = await Promise.all([
      jsonTable("whatsapp_conversations"),
      jsonTable("whatsapp_messages"),
    ]);
    const mineIds = new Set(mineOpen.map((lead) => String(lead.id)));
    const conversations = waConv.filter((row) => {
      // `mineOpen` is already limited to leads assigned to me AND in my branches; a thread is listed only through one.
      if (!threadBelongsToLeads(row, mineOpen)) return false;
      if (whatsapp.staffCanViewConversation(row, req.user, state.counselors || [], mineOpen)) return true;
      if (mineIds.has(String(row.lead_id || ""))) return true;
      return mineOpen.some(
        (lead) =>
          whatsapp.phonesMatch(lead.phone, row.phone_number) ||
          whatsapp.phonesMatch(lead.whatsapp_number, row.phone_number),
      );
    });
    const ids = new Set(conversations.map((row) => String(row.id)));
    res.json({
      conversations,
      messages: waMsg.filter((row) => ids.has(String(row.conversation_id))),
    });
  } catch (error) {
    failRequest(res, 500, "load", error);
  }
});

router.post("/api/telecaller/whatsapp/messages", telecallerAuth, async (req, res) => {
  try {
    const leadId = String(req.body.leadId || "");
    const message = String(req.body.message || req.body.body || "").trim();
    if (!leadId || !message) {
      return res.status(400).json({ error: "Choose a lead and type a message." });
    }

    const owned = await ownedLead(req.user.id, leadId, req.scope);
    if (owned.error) return res.status(403).json({ error: owned.error });
    const lead = owned.lead;
    if (lead.entity_type === "student" || lead.lead_status === "converted") {
      return res.status(403).json({ error: "This chat has moved to the counselor." });
    }

    const result = await whatsapp.sendLeadMessage({
      lead,
      staffId: req.user.id,
      text: message,
    });
    res.json(result);
  } catch (error) {
    if(!error.status || error.status>=500) return failRequest(res,500,"request",error);
    failRequest(res,error.status,"request",error);
  }
});

/**
 * Mark the signed-in person's notifications read — one id, several, or all.
 * Notifications live in two places (the JSON store and the older SQL table,
 * which `notify()` writes a copy to), so both are updated; marking only one
 * left the other copy showing as unread after the next refresh.
 */
async function markNotificationsRead(req, res) {
  try {
    const all = req.body?.all === true;
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [req.body?.id]).filter(Boolean).map(String);
    if (!all && !ids.length) return res.status(400).json({error:"Select notifications to mark as read."});
    const params = [String(req.user.id), all ? null : ids];
    const count = await withTransaction(async client => {
      const records = await client.query(
        `UPDATE app_records SET data=data || '{"is_read":true}'::jsonb, updated_at=now()
         WHERE table_name IN ('notifications','document_notifications') AND data->>'user_id'=$1
         AND ($2::text[] IS NULL OR id=ANY($2)) AND data->>'is_read' IS DISTINCT FROM 'true'`,params);
      const legacy = await client.query(
        `UPDATE notifications SET is_read=true WHERE user_id::text=$1
         AND ($2::text[] IS NULL OR id::text=ANY($2)) AND is_read IS NOT TRUE`,params);
      return records.rowCount + legacy.rowCount;
    });
    res.json({ ok: true, count });
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
}

router.post("/api/telecaller/notifications/read", telecallerAuth, markNotificationsRead);

// ---------------------------------------------------------------------------
// Telecaller self-service HR: attendance (clock in/out), leave and salary.
// Same tables the counselor portal uses (the id column is called counselor_id
// but holds any staff user id), so the admin HR page and the staff-status view
// see telecallers without a second system. Time is taken from the SERVER in
// India time so a phone clock cannot rewrite a shift.
// ---------------------------------------------------------------------------
// HR for telecallers follows the one HR switch (permission-matrix.md rule 8: HR is out of this
// release), so it is OFF unless the server runs with HR_ENABLED=true. Migration 009 widened
// counselor_attendance / leave / salary counselor_id to TEXT, so telecaller ids no longer fail in
// PostgreSQL (22P02) once HR is switched on. TELECALLER_HR_ENABLED=true turns it on for telecallers
// alone; =false keeps it off even when HR_ENABLED is true.
const hrGate = (_req, res, next) => (telecallerHrEnabled()
  ? next()
  : res.status(403).json({ error: "Attendance, leave and salary are not available for telecallers yet.", enabled: false }));

router.get("/api/telecaller/me/features", telecallerAuth, (_req, res) => {
  res.json({ hr: telecallerHrEnabled() });
});

function indiaNow() {
  const now = new Date();
  const date = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const time = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false });
  return { date, time };
}

import { staffHomeBranch } from "../lib/staffHomeBranch.mjs";

/** Where a person's leave / salary notification should open, by role. */
async function hrLinkFor(userId, page) {
  const role = (await pool.query("SELECT role FROM user_roles WHERE user_id = $1", [String(userId)]).catch(() => ({ rows: [] }))).rows[0]?.role;
  return `/${role === "telecaller" ? "telecaller" : "counselor"}/${page}`;
}

router.get("/api/telecaller/me/hr", telecallerAuth, hrGate, async (req, res) => {
  try {
    const [attendance, leave, salary] = await Promise.all([
      pool.query(
        `SELECT id, date::text AS date, clock_in::text AS clock_in, clock_out::text AS clock_out, total_hours, status
           FROM counselor_attendance WHERE counselor_id = $1 ORDER BY date DESC LIMIT 90`,
        [req.user.id],
      ),
      pool.query(
        `SELECT id, leave_type, start_date::text AS start_date, end_date::text AS end_date, reason, total_days, status, applied_on
           FROM counselor_leave_requests WHERE counselor_id = $1 ORDER BY applied_on DESC LIMIT 50`,
        [req.user.id],
      ),
      pool.query(
        "SELECT id, month, year, net_salary, notes FROM counselor_salary_records WHERE counselor_id = $1 ORDER BY year DESC, id DESC",
        [req.user.id],
      ),
    ]);
    res.json({ today: indiaNow().date, attendance: attendance.rows, leave: leave.rows, salary: [] });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/telecaller/me/clock-in", telecallerAuth, hrGate, async (req, res) => {
  try {
    const { date, time } = indiaNow();
    await pool.query(
      `INSERT INTO counselor_attendance (counselor_id, date, clock_in, status, branch_id)
       SELECT $1, $2::date, $3::time, 'present', $4::uuid
        WHERE NOT EXISTS (SELECT 1 FROM counselor_attendance WHERE counselor_id = $1 AND date = $2::date)`,
      [req.user.id, date, time, await staffHomeBranch(req.user.id)],
    );
    res.json({ ok: true });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/telecaller/me/clock-out", telecallerAuth, hrGate, async (req, res) => {
  try {
    const { date, time } = indiaNow();
    const { rows } = await pool.query(
      "SELECT id, clock_in::text AS clock_in, clock_out FROM counselor_attendance WHERE counselor_id = $1 AND date = $2",
      [req.user.id, date],
    );
    const row = rows[0];
    if (!row?.clock_in) return res.status(400).json({ error: "Clock in first." });
    if (row.clock_out) return res.json({ ok: true });
    const hours = (new Date(`${date}T${time}`) - new Date(`${date}T${row.clock_in}`)) / 3600000;
    await pool.query(
      "UPDATE counselor_attendance SET clock_out = $2, total_hours = $3 WHERE id = $1",
      [row.id, time, Math.max(0, Number(hours.toFixed(2)))],
    );
    res.json({ ok: true });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/telecaller/me/leave", telecallerAuth, hrGate, async (req, res) => {
  try {
    const leave = leaveDates(req.body);
    if (!leave) return res.status(400).json({ error: "Choose a valid start and end date." });
    const { start, end, days } = leave;
    await pool.query(
      `INSERT INTO counselor_leave_requests (counselor_id, leave_type, start_date, end_date, reason, total_days, status, branch_id)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7::uuid)`,
      [req.user.id, String(req.body.leave_type || "casual").slice(0, 40), start, end, String(req.body.reason || "").slice(0, 500), days, await staffHomeBranch(req.user.id)],
    );
    res.json({ ok: true });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});
// Admin bell had no way to clear anything; same handler.
router.post("/api/notifications/read", auth, markNotificationsRead);

router.post("/api/telecaller/conversations", telecallerAuth, async (req, res) => {
  try {
    const studentId = String(req.body.studentId || "");
    const owned = await ownedStudentLead(req.user.id, studentId, req.scope);
    if (owned.error) return res.status(403).json({ error: owned.error });

    const studentKey = String(owned.lead.user_id || owned.lead.id);
    const rows = await jsonTable("telecaller_conversations");
    const existing = rows.find(
      (row) =>
        String(row.telecaller_id) === String(req.user.id) &&
        (String(row.student_id) === studentKey ||
          String(row.student_id) === String(owned.lead.id) ||
          String(row.student_id) === String(owned.lead.user_id || "")),
    );
    if (existing) {
      if (String(existing.student_id) !== studentKey) {
        await jsonUpsert("telecaller_conversations", { ...existing, student_id: studentKey });
      }
      return res.json({ ...existing, student_id: studentKey });
    }

    const created = await jsonUpsert("telecaller_conversations", {
      id: crypto.randomUUID(),
      telecaller_id: req.user.id,
      student_id: studentKey,
      last_message_at: null,
      created_at: new Date().toISOString(),
    });
    res.json(created);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/telecaller/messages", telecallerAuth, async (req, res) => {
  try {
    const conversationId = String(req.body.conversationId || "");
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ error: "Message cannot be empty." });

    const conversations = await jsonTable("telecaller_conversations");
    const conversation = conversations.find((row) => String(row.id) === conversationId);
    if (!conversation || String(conversation.telecaller_id) !== String(req.user.id)) {
      return res.status(404).json({ error: "Conversation not found." });
    }
    // The chat's lead must still be mine and in my branches, or nothing is saved and the student is not notified.
    if ((await ownedConversationLead(req, conversation)).error) {
      return res.status(404).json({ error: "Conversation not found." });
    }

    const now = new Date().toISOString();
    const created = await jsonUpsert("telecaller_messages", {
      id: crypto.randomUUID(),
      conversation_id: conversationId,
      sender_id: req.user.id,
      receiver_id: conversation.student_id,
      message,
      is_read: false,
      created_at: now,
    });
    await jsonUpsert("telecaller_conversations", { ...conversation, last_message_at: now });
    await notify(conversation.student_id, "New message from your telecaller", message.slice(0, 140), "info", "/student/chat");
    res.json(created);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/telecaller/conversations/:id/read", telecallerAuth, async (req, res) => {
  try {
    const conversations = await jsonTable("telecaller_conversations");
    const conversation = conversations.find((row) => String(row.id) === String(req.params.id));
    if (!conversation || String(conversation.telecaller_id) !== String(req.user.id)) {
      return res.status(404).json({ error: "Conversation not found." });
    }
    if ((await ownedConversationLead(req, conversation)).error) {
      return res.status(404).json({ error: "Conversation not found." });
    }
    const messages = await jsonTable("telecaller_messages");
    const unread = messages.filter(
      (row) =>
        String(row.conversation_id) === String(req.params.id) &&
        String(row.receiver_id) === String(req.user.id) &&
        !row.is_read,
    );
    for (const row of unread) {
      await jsonUpsert("telecaller_messages", { ...row, is_read: true });
    }
    res.json({ ok: true });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/telecaller/leads", telecallerAuth, async (req, res) => {
  try {
    // Many callers give only a phone. The email is needed later, when the lead becomes a student.
    const email = String(req.body.email || "").trim().toLowerCase();
    // A lead with no branch is invisible to every branch-scoped queue, including its own telecaller's.
    if (!req.scope?.allBranches && !req.scope?.branchId) {
      return res.status(403).json({ error: "You are not assigned to a branch yet. Ask an admin to assign one before adding leads." });
    }

    const invalidLead = leadError(req.body, true);
    if (invalidLead) return res.status(400).json({error:invalidLead});
    const rawCountries = req.body.preferred_countries ?? req.body.countries ?? "";
    const countries = Array.isArray(rawCountries)
      ? rawCountries.map((item) => String(item).trim()).filter(Boolean)
      : String(rawCountries).split(",").map((item) => item.trim()).filter(Boolean);

    const studentId = crypto.randomUUID();
    const assignedAt = new Date().toISOString();
    const routing=await staffPlacement(pool,req);
    if(!routing) return res.status(400).json({error:"Choose a branch from the list."});
    const payload = {
      ...routing,
      id: crypto.randomUUID(),
      user_id: studentId,
      email,
      phone: String(req.body.phone || "").trim(),
      first_name: String(req.body.first_name || req.body.firstName || "").trim(),
      last_name: String(req.body.last_name || req.body.lastName || "").trim(),
      preferred_countries: countries,
      field_of_interest: String(req.body.field_of_interest || req.body.field || "").trim(),
      academic_score: String(req.body.academic_score || req.body.score || "").trim(),
      lead_status: "warm",
      lead_stage: "warm",
      lead_source: "telecaller_manual",
      priority: "medium",
      assigned_telecaller_id: req.user.id,
      assigned_counselor_id: null,
      assigned_telecaller_at: assignedAt,
      assigned_counselor_at: null,
      entity_type: "lead",
      status: "assigned",
      notes: String(req.body.notes || "").trim(),
      created_at: assignedAt,
      updated_at: assignedAt,
    };

    const conflict = await withTransaction(async client => {
      await activityActor(client,req);
      const match = await personMatch(client, payload);
      if (match) return duplicateResponse(match, req);
    if (isUuid(payload.id) && isUuid(studentId)) {
      await client.query(
        `INSERT INTO student_leads (
          id, user_id, email, phone, first_name, last_name, preferred_countries, field_of_interest,
          academic_score, lead_status, lead_stage, lead_source, assigned_telecaller_id, assigned_counselor_id, entity_type, status, notes, branch_id
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'warm','warm',$10,$11,NULL,'lead','assigned',$12,$13)
        ON CONFLICT (id) DO NOTHING`,
        [
          payload.id, studentId, payload.email, payload.phone, payload.first_name, payload.last_name, countries,
          payload.field_of_interest, payload.academic_score, payload.lead_source, staffSqlKey(req.user.id), payload.notes, routing.branch_id,
        ],
      );
    }
    await jsonUpsert("student_leads", payload, { client, branchId: routing.branch_id });
    });
    if (conflict) return res.status(409).json(conflict);
    res.json(payload);
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
});

async function editCallingDetails(req, res) {
  try {
    const owned = await ownedLead(req.user.id, req.params.id, req.scope);
    if (owned.error) return res.status(403).json({ error: owned.error });
    const fields = await saveCallerDetails(owned.lead, req.body, req.user);
    res.json({ ok: true, fields });
  } catch (error) {
    if ([400, 409].includes(error.status)) return failRequest(res,error.status,"request",error);
    failRequest(res, 500, "save", error);
  }
}
router.patch("/api/telecaller/leads/:id/details", telecallerAuth, editCallingDetails);
router.patch("/api/counselor/leads/:id/details", counselorAuth, editCallingDetails);

router.patch("/api/telecaller/leads/:id", telecallerAuth, async (req, res) => {
  try {
    const owned = await ownedLead(req.user.id, req.params.id, req.scope);
    if (owned.error) return res.status(403).json({ error: owned.error });

    const invalidLead = leadError(req.body, false, owned.lead.next_follow_up_date);
    if (invalidLead) return res.status(400).json({error:invalidLead});
    const entries = Object.entries(req.body).filter(([key]) => TELECALLER_LEAD_FIELDS.includes(key));
    if (!entries.length) return res.json({ ok: true, lead: owned.lead });
    const patch = Object.fromEntries(entries);

    if (patch.lead_status && !["cold", "warm", "hot"].includes(patch.lead_status)) {
      return res.status(400).json({ error: "Status must be cold, warm or hot." });
    }
    // A telecaller can never move a lead across the conversion boundary from here,
    // nor attach a counselor. Conversion has its own audited route below.
    delete patch.entity_type;
    delete patch.assigned_counselor_id;
    delete patch.assigned_telecaller_id;
    if (patch.lead_status) patch.lead_stage = patch.lead_status;
    // A promised time belongs to its own date.
    if ("next_follow_up_date" in patch) patch.next_follow_up_time = null;

    const lead = await saveCheckedAssignment(req,owned.lead,patch);
    if(!lead)return res.status(409).json({error:"Assignment changed."});
    res.json({ ok: true, lead });
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
});

async function logCallHandler(req, res) {
  try {
    const outcome = String(req.body.outcome || "");
    if (!CALL_OUTCOMES.includes(outcome)) {
      return res.status(400).json({ error: "Choose a valid call outcome." });
    }
    const note = String(req.body.note || "").trim();
    if (outcome === "other" && !note) return res.status(400).json({ error: "Enter remarks for Other." });
    const status = ["cold", "warm", "hot"].includes(String(req.body.lead_status || ""))
      ? String(req.body.lead_status)
      : null;
    const followUp = req.body.next_follow_up_date ? String(req.body.next_follow_up_date) : null;

    const callTime = req.body.next_follow_up_time ? String(req.body.next_follow_up_time) : null;
    if (callTime && !validTime(callTime)) return res.status(400).json({ error: "Choose a valid time." });

    const stamp = new Date().toISOString();
    const label = outcome.replace(/_/g, " ");
    const entry = `[${stamp.slice(0, 10)}] ${label}${note ? ` — ${note}` : ""}`;

    const result = await withCallingLead(req, async (client, before) => {
      const invalidLead = leadError(req.body, false, before.next_follow_up_date);
      if (invalidLead) return {status:400,error:invalidLead};
      await activityActor(client,req,true);
      if (isConvertedForAssignment(before)) return { status: 409, error: "This lead is already converted." };
      const patch = {
        ...callPatch(before, { outcome, date: followUp, time: callTime, stamp, by: req.user.id, note: req.body.note }),
        updated_at: stamp,
        notes: `${before.notes || ""}\n${entry}`.trim(),
        ...(status && { lead_status: status, lead_stage: status }),
      };
      if (isUuid(before.id)) {
        await client.query(`UPDATE student_leads SET last_contact_date=$2, notes=$3, next_follow_up_date=$4,
          lead_status=COALESCE($5,lead_status), lead_stage=COALESCE($5,lead_stage) WHERE id=$1`,
          [before.id, stamp, patch.notes, followUp, status]);
      }
      await client.query("UPDATE app_records SET data=data || $2::jsonb, updated_at=now() WHERE table_name='student_leads' AND id=$1",
        [before.id, JSON.stringify(patch)]);
      await recordCallingEvent(client, before, req.user.id, "Call", { outcome, note, actor_role:req.user.role });
      return { before, updated: { ...before, ...patch } };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    if (result.already) return res.status(409).json({ error: "This lead is already converted." });
    await notifyIfBecameHot(result.before, result.updated);
    res.json({ ok: true, lead: result.updated });
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
}

// One call-logging rule for everyone who telecalls. A counselor an admin gave a lead to as its telecaller
// uses the same handler, so the call history, status and follow-up are written one way whichever portal
// they come from. ownedLead refuses any lead that is not assigned to the caller as its telecaller.
router.post("/api/telecaller/leads/:id/contact", telecallerAuth, logCallHandler);
router.post("/api/counselor/leads/:id/contact", counselorAuth, logCallHandler);

/** Changes only what the call rules own, in both places a lead is kept. */
async function patchCalling(client, lead, patch) {
  if (isUuid(lead.id)) {
    await client.query(`UPDATE student_leads SET last_contact_date=$2, notes=$3, next_follow_up_date=$4, lead_status=$5, lead_stage=$6 WHERE id=$1`,
      [lead.id, ...["last_contact_date", "notes", "next_follow_up_date", "lead_status", "lead_stage"].map((key) => (key in patch ? patch[key] : lead[key]) ?? null)]);
  }
  await client.query("UPDATE app_records SET data=data || $2::jsonb, updated_at=now() WHERE table_name='student_leads' AND id=$1",
    [lead.id, JSON.stringify({ ...patch, updated_at: new Date().toISOString() })]);
}
const callingReply = (work) => async (req, res) => {
  try {
    const result = await withCallingLead(req, async (client, lead) => {
      if (isConvertedForAssignment(lead)) return { status: 409, error: "This lead is already converted." };
      return work(client, lead, req);
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    if (result.already) return res.status(409).json({ error: "This lead is already converted." });
    res.json({ ok: true });
  } catch (error) { failRequest(res, 500, "save", error); }
};
// A wrong tap on the list: the call goes away and the lead is as it was. The history keeps both lines.
const undoCall = callingReply(async (client, lead, req) => {
  const problem = undoProblem(lead, req.user.id);
  if (problem) return { status: 409, error: problem };
  await patchCalling(client, lead, { ...lead.call_undo.before, call_undo: null });
  await recordCallingEvent(client, lead, req.user.id, "Call taken back", { note: `It said: ${String(lead.last_call_outcome || "").replace(/_/g, " ")}`, actor_role: req.user.role });
  return { ok: true };
});
const reopenLead = callingReply(async (client, lead, req) => {
  if (!lead.closed_at) return { status: 409, error: "This lead is already open." };
  await patchCalling(client, lead, { closed_at: null, closed_reason: null, next_follow_up_date: indiaDay(), next_follow_up_time: null, call_undo: null });
  await recordCallingEvent(client, lead, req.user.id, "Opened again", { actor_role: req.user.role });
  return { ok: true };
});
// A note without a call. Only staff read it.
router.post("/api/telecaller/leads/:id/note", telecallerAuth, callingReply(async (client, lead, req) => {
  const text = String(req.body?.text || "").trim();
  if (!text || text.length > 1000) return { status: 400, error: "Write a note of up to 1,000 letters." };
  await patchCalling(client, lead, { notes: `${lead.notes || ""}\n${text}`.trim(), last_note: text });
  return { ok: true };
}));
const noStore = (res) => res.set?.("Cache-Control", "private, no-store");
router.get("/api/telecaller/leads/:id/profile", telecallerAuth, async (req, res) => {
  try {
    const owned = await ownedLead(req.user.id, req.params.id, req.scope);
    if (owned.error || isConvertedForAssignment(owned.lead)) return res.status(403).json({ error: owned.error || "This student is with a counselor now." });
    noStore(res);
    res.json(await leadProfile(owned.lead));
  } catch (error) { failRequest(res, 500, "load", error); }
});
// To look at, not to approve. The list of what may be opened is the same one the screen uses.
router.get("/api/telecaller/leads/:id/documents/:documentId/file", telecallerAuth, async (req, res) => {
  try {
    const owned = await ownedLead(req.user.id, req.params.id, req.scope);
    if (owned.error || isConvertedForAssignment(owned.lead)) return res.status(403).json({ error: owned.error || "This student is with a counselor now." });
    const doc = (await leadDocuments(owned.lead)).find((row) => row.id && row.id === req.params.documentId);
    if (!doc) return res.status(404).json({ error: "File not found." });
    if (!doc.canOpen) return res.status(403).json({ error: "This file holds private details. A counselor opens it." });
    const { rows: [file] } = await pool.query(`SELECT a.data_url FROM app_records d JOIN app_storage a ON a.path=d.data->>'file_path'
      WHERE d.table_name='documents' AND d.id=$1`, [doc.id]);
    if (!file?.data_url) return res.status(404).json({ error: "File not found." });
    noStore(res);
    res.json({ fileName: doc.fileName, dataUrl: file.data_url });
  } catch (error) { failRequest(res, 500, "load", error); }
});
router.post("/api/telecaller/leads/:id/contact/undo", telecallerAuth, undoCall);
router.post("/api/counselor/leads/:id/contact/undo", counselorAuth, undoCall);
router.post("/api/telecaller/leads/:id/reopen", telecallerAuth, reopenLead);
// A Branch Head or Admin opens a closed lead of their own branches. The telecaller sees it on top of the list.
router.post("/api/leads/:id/reopen", auth, safely(async (req, res) => {
  if (!(await allow(res, checkLeadInScope(pool, req.scope, req.params.id)))) return;
  const done = await withTransaction(async (client) => {
    await activityActor(client, req);
    const { rows: [row] } = await client.query("SELECT id, data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1 FOR UPDATE", [String(req.params.id)]);
    if (!row?.data.closed_at || isConvertedForAssignment(row.data)) return null;
    const lead = { ...row.data, id: row.id, branch_id: row.branch_id };
    await patchCalling(client, lead, { closed_at: null, closed_reason: null, next_follow_up_date: indiaDay(), next_follow_up_time: null, call_undo: null });
    await recordCallingEvent(client, lead, req.user.id, "Opened again", { actor_role: req.user.role });
    return lead;
  });
  if (!done) return res.status(409).json({ error: "This lead is not closed." });
  await audit(req, "lead.reopen", "student_leads", done.id, { branchId: done.branch_id });
  if (done.assigned_telecaller_id) {
    await notify(done.assigned_telecaller_id, "A closed lead is open again", `${done.first_name || "A lead"} is in your list for today.`, "info",
      await callerDestination(done.assigned_telecaller_id, done.id), done.id).catch(() => undefined);
  }
  res.json({ ok: true });
}));
router.post("/api/counselor/leads/:id/reopen", counselorAuth, reopenLead);

// The next call date of one person or of many at once. Each lead is checked as its own, as for a call.
router.post("/api/telecaller/next-call", telecallerAuth, async (req, res) => {
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String))];
    const date = String(req.body?.date || "");
    if (!ids.length || ids.length > 100) return res.status(400).json({ error: "Choose 1 to 100 people." });
    const wrong = !date ? "Choose the next call date." : leadError({ next_follow_up_date: date });
    if (wrong) return res.status(400).json({ error: wrong });
    let moved = 0;
    for (const id of ids) {
      const result = await withCallingLead(Object.assign(Object.create(req), { params: { id } }), async (client, lead) => {
        if (isConvertedForAssignment(lead) || lead.closed_at || !lead.last_contact_date) return { skipped: true };
        await patchCalling(client, lead, { next_follow_up_date: date, next_follow_up_time: null, call_undo: null });
        await recordCallingEvent(client, lead, req.user.id, "Next call changed", { note: date, actor_role: req.user.role });
        return { moved: true };
      });
      if (result.moved) moved++;
    }
    res.json({ moved, skipped: ids.length - moved });
  } catch (error) { failRequest(res, 500, "save", error); }
});

router.post("/api/telecaller/leads/:id/convert", telecallerAuth, (req, res) => convertAsTelecaller(req, res));

/**
 * Convert a lead to a student — by whoever is the lead's telecaller. That is
 * normally a telecaller, but an admin can give a counsellor telecalling work
 * on a lead (they appear as "Counsellor · can telecall"), and then the
 * counsellor converts it from their My Leads.
 */
async function convertAsTelecaller(req, res) {
  return finishLeadConversion(req, res, false);
}

async function finishLeadConversion(req, res, direct) {
  try {
    const result = await withCallingLead(req, async (client, lead, mirrorBranch) => {
      if (direct && !isConvertedForAssignment(lead) && req.body?.expectedBranchId !== undefined &&
          (req.body.expectedBranchId !== lead.branch_id || req.body.expectedCallerId !== (lead.assigned_telecaller_id || null)
           || req.body.expectedSelection !== (lead.pending_counselor?.selectedAt || null))) {
        return { status: 409, error: "Assignment changed. Refresh before converting." };
      }
      const converted = await convertOwnedLead(client, lead, { actorId:req.user.id, mirrorBranch, allowed:branch=>branchInScope(req.scope,branch), directActor: direct ? req.user.id : null, targetDegree:req.body?.target_degree });
      if (converted.error || converted.already) return converted;
      const student = converted.updated;
      if (student.user_id && student.preferences?.target_degree !== lead.preferences?.target_degree) {
        const degree = student.preferences.target_degree;
        const updated = await client.query(`UPDATE app_records SET data=data || $2::jsonb,updated_at=now()
          WHERE table_name='profiles' AND data->>'user_id'=$1`,[student.user_id,
          {target_degree:degree,degree_level:degree,updated_at:new Date().toISOString()}]);
        if (updated.rowCount>1) throw new Error("Ambiguous profile");
      }
      await auditOn(client, req, direct ? "lead.direct_conversion" : "lead.convert", "student_leads", lead.id, {
        branchId: student.branch_id, target_degree: student.preferences.target_degree, caller: lead.assigned_telecaller_id, override: student.counselor_override,
        counselor: student.assigned_counselor_id,
      });
      if (!direct) await recordCallingEvent(client, lead, req.user.id, "Converted");
      await notifyConversion(client, student, req.user.id);
      return converted;
    }, { superOverride: direct, conversion:true });
    if (result.error) return res.status(result.status).json({ error: result.error });
    const { before, updated } = result;
    if (result.already) return res.json({ ok: true, lead: direct ? asLead(updated) : {
      id: updated.id, conversion_date: updated.conversion_date, entity_type: "student", lead_status: "converted",
    } });
    await fireLeadEvent("student_converted", updated);
    await syncOwnershipOnAssignment(before, updated, { counselorNotified: true }); // notifyConversion wrote the notice.
    // Only after the conversion really happened (it used to run before the
    // ownership check, so a refused convert still raised a partner commission).
    // Commission creation resumes in Phase 2.

    res.json({ ok: true, lead: updated });
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
}

/**
 * The checklist a specific student should see, built from their preferred countries and
 * degree level. document_checklists rows carry country/countries and degree_type/degree_types;
 * "All" matches anything. Each item is joined to whatever the student has already uploaded.
 */
function checklistApplies(item, student) {
  // One rule for every checklist (see lib/documentTargeting.mjs): named
  // students, a counsellor's own students, countries; staff-only rows are
  // never asked of a student.
  return documentAppliesToStudent(item, studentForTargeting(student));
}

router.get("/api/students/:id/checklist", auth, coverScope, async (req, res) => {
  try {
    const leads = await jsonTable("student_leads");
    const student = leads.find(
      (row) => String(row.id) === String(req.params.id) || String(row.user_id) === String(req.params.id),
    );
    if (!student) return res.status(404).json({ error: "Student not found." });
    if (!branchInScope(req.scope, student.branch_id)) {
      return res.status(403).json({ error: "That student is outside the branches you manage.", code: "OUT_OF_SCOPE" });
    }

    return res.json({ ...await staffRequirements(pool,student), student_id: student.id });
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
});

router.get("/api/system/alerts", auth, (req, res) => {
  const g = requireGlobalScope(req.scope);
  if (!g.ok) return res.status(g.status).json({ error: g.error, code: g.code });
  const nextRunAt =
    alertStatus.enabled && alertStatus.lastRunAt
      ? new Date(new Date(alertStatus.lastRunAt).getTime() + ALERT_INTERVAL_HOURS * 3600000).toISOString()
      : null;
  res.json({ ...alertStatus, repeatHours: ALERT_REPEAT_HOURS, nextRunAt });
});

router.post("/api/system/auto-assign", auth, async (req, res) => {
  try {
    const g = requireGlobalScope(req.scope);
    if (!g.ok) return res.status(g.status).json({ error: g.error, code: g.code });
    if (!TELECALLER_AUTO_ASSIGN) {
      return res.status(400).json({ error: "Automatic assignment is disabled. Admin must assign a telecaller." });
    }
    const count = await autoAssignTelecallers(req);
    res.json({ ok: true, count });
  } catch (error) {
    failRequest(res, 500, "save", error);
  }
});

router.post("/api/system/alerts/run", auth, async (req, res) => {
  const g = requireGlobalScope(req.scope);
  if (!g.ok) return res.status(g.status).json({ error: g.error, code: g.code });
  await checkUnassignedLeads();
  res.json({ ok: true, ...alertStatus });
});

router.get("/api/lead-activity/:id",staffChatAuth,coverScope,(req,res)=>{
  if(!req.scope?.allBranches&&!req.scope?.branchIds?.length)return res.status(403).json({error:"Branch access required."});
  return timeline(req,res);
});

router.get("/api/state", auth, coverScope, async (req, res) => {
  try {
    const started = Date.now();
    const dashboard = req.query?.view === 'dashboard';
    const state = {...await loadState(req.scope, dashboard ? 'dashboard' : 'full')};
    // Apply effective memberships before exposing staff or dual-role picker rows.
    // Keep the shared cache intact for other scopes and Super Admin.
    if (!req.scope.allBranches && req.user.role !== "super_admin") {
      const branches = new Set(req.scope.branchIds.map(String));
      const visible = person => person.branch_ids?.some(id => branches.has(String(id)));
      state.users = state.users.filter(person => person.role === "student" || visible(person));
      state.counselors = state.counselors.filter(visible);
      state.telecallers = state.telecallers.filter(visible);
    }
    if (req.coverage) {
      const permanent = await loadState(req.permanentScope);
      for (const key of ["leave","attendance","salary"]) state[key]=permanent[key];
      state.temporaryCoverage=req.coverage;
    }
    if (["admin", "super_admin", "branch_head"].includes(req.user.role)) {
      if (!dashboard) await enrichAdminActivity(state);
      const events = await pool.query(`SELECT a.id, a.actor_id, a.actor_role, a.created_at, a.entity_id, a.action, a.detail
        FROM audit_log a JOIN app_records l ON l.id=a.entity_id AND l.table_name='student_leads'
        WHERE a.entity='student_leads' AND a.action IN ('lead.initial_assignment','lead.telecaller','lead.counselor',
          'lead.transfer','lead.convert','lead.direct_conversion','lead.preselect')
        AND ($1 OR (l.branch_id=ANY($2::uuid[]) AND COALESCE(a.detail->>'movedToBranchId',a.detail->>'branchId')=l.branch_id::text))
        ORDER BY a.id DESC LIMIT 20`, [Boolean(req.scope?.allBranches), req.scope?.branchIds || []]);
      state.assignmentActivity = events.rows.map(({ detail: d, ...event }) => ({
        ...event, kind: d.kind || (event.action === "lead.preselect" ? "preselection"
          : event.action.includes("convert") || event.action === "lead.direct_conversion" ? "conversion" : "telecalling"),
        from: d.previousCaller || d.caller || (typeof d.from === "string" ? d.from : null),
        to: d.counselor || d.counselorId || d.to?.counselorId || (typeof d.to === "string" ? d.to : null),
        reason: d.reason ? transferCategory(d.reason) : null,
      }));
    }
    state.notifications = state.notifications.filter((row) => String(row.user_id) === String(req.user.id));
    if (typeof res.set === "function") res.set("Server-Timing", [`total;dur=${Date.now() - started}`, stateTimingHeader()].filter(Boolean).join(", "));
    if (dashboard) {
      const fields = names => row => Object.fromEntries(names.map(key=>[key,row[key]]));
      state.leads = state.leads.map(fields(['id','first_name','last_name','email','created_at','conversion_date',
        'entity_type','lead_stage','lead_status','assigned_counselor_id','assigned_telecaller_id','preferred_countries']));
      state.users = state.users.map(fields(['id','first_name','last_name','email']));
      state.documents = state.documents.map(fields(['status','archived']));
      state.applications = state.applications.map(fields(['status']));
      state.leave = state.leave.map(fields(['status']));
      state.attendance = state.attendance.map(fields(['date','clock_in','clock_out']));
      state.shortlists = [];
    }
    res.json(state);
  } catch (error) {
    if (databaseBusy(error)) return busyResponse(res);
    failRequest(res, 500, "load", error);
  }
});

/**
 * Refuses (409) when anyone but the Super Admin gives new work to someone whose access is suspended or removed. They keep
 * their existing records (those are moved away on Transfer work), but nothing new may land on them.
 * Returns true when it has answered.
 */
async function refuseInactiveAssignee(req, res, staffId) {
  if (!staffId) return false;
  // The Super Admin is the owner and is never refused.
  if (req.user?.role === ROLES.SUPER_ADMIN) return false;
  const authId = (await staffAuthId(pool, staffId)) || String(staffId);
  const person = (await loadUsers()).find((u) => String(u.id) === String(authId));
  if (!person || person.is_active !== false) return false;
  res.status(409).json({
    error: `${[person.first_name, person.last_name].filter(Boolean).join(" ") || "That person"}'s access is suspended, so they cannot be given new work.`,
    code: "ASSIGNEE_SUSPENDED",
  });
  return true;
}

// A counselor profile and its login can have different IDs. Calling queues use the login.
async function openLeadCaller(req, res, counselorId) {
  const login = await staffAuthId(pool, counselorId);
  if (!login) {
    res.status(404).json({ error: "Counselor login not found." });
    return null;
  }
  if (!(await allow(res, checkStaffInScope(pool, req.scope, login)))) return null;
  const { rows } = await pool.query("SELECT role, branch_id, is_active FROM user_roles WHERE user_id = $1", [login]);
  if (!rows.some((row) => row.role === "counselor" && row.is_active !== false)) {
    res.status(400).json({ error: "Choose a counselor with an active counselor role." });
    return null;
  }
  return login;
}

async function insertLead(client,payload,branchId) {
  const {user_id:studentId,preferred_countries:countries,assigned_telecaller_id:telecallerId}=payload;
    await client.query(
      `INSERT INTO student_leads (
        id, user_id, email, phone, first_name, last_name, preferred_countries, field_of_interest,
        academic_score, lead_status, lead_stage, lead_source, assigned_telecaller_id, assigned_counselor_id, entity_type, status, notes, branch_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'warm','warm',$10,$11,$12,'lead',$13,$14,$15)
      ON CONFLICT (id) DO NOTHING`,
      [
        payload.id, studentId, payload.email, payload.phone, payload.first_name, payload.last_name, countries,
        payload.field_of_interest, payload.academic_score, payload.lead_source,
        staffSqlKey(telecallerId),
        null,
        payload.status, payload.notes, branchId,
      ],
    );
    return jsonUpsert("student_leads", payload, { client, branchId });
}

/**
 * Leads from a file, in groups of up to 200 rows. dryRun only says what would happen.
 * Nobody in the file gets a message: a list can hold thousands of people who did not write to us.
 */
router.post("/api/leads/import", auth, safely(async (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  if (!rows.length || rows.length > IMPORT_ROWS) return res.status(400).json({ error: `Send 1 to ${IMPORT_ROWS} rows at a time.` });
  const dryRun = req.body.dryRun !== false;
  const callers = [...new Set((Array.isArray(req.body.telecallerIds) ? req.body.telecallerIds : []).map(String))];
  if (callers.length > 50) return res.status(400).json({ error: "Choose up to 50 people." });
  const routing = await staffPlacement(pool, req);
  if (!routing?.branch_id) return res.status(400).json({ error: "Choose a branch from the list." });
  for (const id of callers) {
    if (!(await allow(res, checkStaffInScope(pool, req.scope, id)))) return;
    if (await refuseInactiveAssignee(req, res, id)) return;
    const fits = await pool.query(`SELECT 1 FROM user_roles r WHERE r.user_id::text=$1 AND r.role='telecaller' AND r.is_active
      AND EXISTS (SELECT 1 FROM user_branches b WHERE b.user_id::text=$1 AND b.branch_id=$2)`, [id, routing.branch_id]);
    if (!fits.rowCount) return res.status(400).json({ error: "Choose telecallers of this branch." });
  }
  const source = String(req.body.source || "").trim().slice(0, 60) || "excel_file";
  const seen = new Set((Array.isArray(req.body.seen) ? req.body.seen : []).slice(0, 20000).map(String));
  const start = Number(req.body.start) || 0;
  const given = {};
  const results = [];
  let added = 0;
  for (const [index, raw] of rows.entries()) {
    const one = await withTransaction(async (client) => {
      await activityActor(client, req);
      const found = await rowState(client, raw, seen);
      if (found.state !== "new" || dryRun) return found;
      const telecallerId = callers.length ? callers[(start + added) % callers.length] : null;
      const lead = importedLead(found.row, { routing, telecallerId, source, now: new Date().toISOString() });
      await insertLead(client, lead, routing.branch_id);
      return { ...found, state: "added", id: lead.id, telecallerId };
    });
    if (one.state === "added") { added++; if (one.telecallerId) given[one.telecallerId] = (given[one.telecallerId] || 0) + 1; }
    results.push({ row: index, state: one.state, problem: one.problem || "", phone: one.row?.phone || "" });
  }
  if (added) {
    await audit(req, "lead.import", "student_leads", "", { added, branchId: routing.branch_id, source, telecallers: given });
    for (const [id, count] of Object.entries(given)) {
      await notify(id, "New leads from a file", `${count} new ${count === 1 ? "lead is" : "leads are"} in your list.`, "info", "/telecaller/queue").catch(() => undefined);
    }
  }
  res.json({ results, added });
}));

router.post("/api/public/contact",safely(async(req,res)=>{
  if(!await allowedAttempt(pool,"public-contact",req.ip || req.socket?.remoteAddress || "unknown",30))
    return res.status(429).json({error:"Please wait 15 minutes before sending another enquiry."});
  const field=key=>{
    const value=req.body?.[key] ?? req.body?.[key[0].toUpperCase()+key.slice(1)];
    return typeof value==="string" ? value.trim() : "";
  };
  const name=field("name"),email=field("email").toLowerCase(),mobile=field("phone");
  const country=field("country"),level=field("level"),message=field("message");
  if(!name || name.length>120 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || mobile.length>30 || country.length>80 || level.length>80 || message.length>2000)
    return res.status(400).json({error:"Check your name, email, phone and message."});
  const {rows:[{phone}]}=await pool.query("SELECT fm_mobile($1) phone",[mobile]);
  if(!phone)return res.status(400).json({error:"Enter a valid phone number with country code."});
  const quotas=await Promise.all([
    allowedAttempt(pool,"contact-phone",phone,5),
    allowedAttempt(pool,"contact-email",email,5)
  ]);
  if(quotas.includes(false)) return res.status(429).json({error:"Please wait 15 minutes before sending another enquiry."});
  const lead=await withTransaction(async client=>{
    const match=await personMatch(client,{phone,email});
    const now=new Date().toISOString();
    const enquiry={country,level,message,created_at:now};
    if(match?.ambiguous){
      const office=placement(await activeBranches(client));
      await jsonUpsert("contact_reviews",{id:crypto.randomUUID(),name,phone,email,...enquiry},
        {client,branchId:office.branch_id});
      return null;
    }
    if(match){
      const {rows:[record]}=await client.query(`SELECT data,branch_id FROM app_records
        WHERE table_name='student_leads' AND id=$1 FOR UPDATE`,[match.id]);
      await appendEnquiry(client,{...record,id:match.id},enquiry);
      return null;
    }
    const routing=placement(await activeBranches(client));
    const payload={...routing,id:crypto.randomUUID(),user_id:crypto.randomUUID(),
      email,phone,first_name:name,last_name:"",preferred_countries:country?[country]:[],
      field_of_interest:"",academic_score:"",preferences:{target_degree:level},
      lead_status:"warm",lead_stage:"warm",lead_source:"website",priority:"medium",
      assigned_telecaller_id:null,assigned_counselor_id:null,entity_type:"lead",status:"new",
      notes:message,enquiries:[enquiry],created_at:now,updated_at:now};
    return insertLead(client,payload,routing.branch_id);
  });
  if(lead) await fireLeadEvent("lead_created",lead,{telecallerId:null,counselorId:null});
  res.json({ok:true});
}));

router.post("/api/leads", auth, safely(async (req, res) => {
  const studentId = crypto.randomUUID();
  const countries = destinationsFor({preferred_countries:req.body.countries ?? req.body.preferred_countries});
  let telecallerId = req.body.telecallerId || null;
  const exceptional = Boolean(telecallerId && req.body.counselorId);
  if (exceptional && req.user.role !== ROLES.SUPER_ADMIN) {
    return res.status(400).json({ error: "A lead has one owner: choose a telecaller or a counselor, not both.", code: "ONE_OWNER" });
  }
  if (!exceptional && req.body.counselorId) {
    telecallerId = await openLeadCaller(req, res, req.body.counselorId);
    if (!telecallerId) return;
  } else if (telecallerId && !(await allow(res, checkStaffInScope(pool, req.scope, telecallerId)))) return;
  if (await refuseInactiveAssignee(req, res, telecallerId)) return;
  const invalidLead = leadError(req.body, true);
  if (invalidLead) return res.status(400).json({error:invalidLead});
  const assignedAt = new Date().toISOString();
  const routing=await staffPlacement(pool,req);
    if(!routing) return res.status(400).json({error:"Choose a branch from the list."});
    const payload = {
      ...routing,
    id: crypto.randomUUID(),
    user_id: studentId,
    email: String(req.body.email || "").trim().toLowerCase(),
    phone: req.body.phone || "",
    first_name: req.body.firstName || "",
    last_name: req.body.lastName || "",
    preferred_countries: countries,
    field_of_interest: req.body.field || "",
    academic_score: req.body.score || "",
    lead_status: "warm",
    lead_stage: "warm",
    lead_source: req.body.source || "manual",
    priority: req.body.priority || "medium",
    assigned_telecaller_id: telecallerId,
    assigned_counselor_id: null,
    assigned_telecaller_at: telecallerId ? assignedAt : null,
    assigned_counselor_at: null,
    entity_type: "lead",
    status: telecallerId ? "assigned" : "new",
    notes: req.body.notes || "",
    created_at: assignedAt,
    updated_at: assignedAt,
  };
  const saved = await withTransaction(async client => {
    await activityActor(client,req);
    const match = await personMatch(client, payload);
    if (match) return duplicateResponse(match, req);
    if (exceptional) {
      const plan = await planOverride(client, req.user, telecallerId, req.body.counselorId, req.body.branchId);
      if (plan.error) return plan;
      payload.pending_counselor = plan.pending;
      payload.branch_id = plan.branch; payload.branch_source="staff";
      telecallerId = payload.assigned_telecaller_id = plan.caller;
      await auditOn(client, req, "lead.preselect", "student_leads", payload.id, plan.pending);
    }
    const branchId = payload.branch_id || (req.scope?.allBranches ? null : req.scope?.branchId);
    return insertLead(client,payload,branchId);
  });
  if (saved.error) return res.status(saved.status).json({ error: saved.error, link: saved.link });
  if (telecallerId) {
    await whatsapp.syncConversationForLead(payload);
  }

  // CRM 2.7: a new lead is an automation event like any other. Rules bound to
  // lead_created fire here; if none are switched on, nothing happens.
  await fireLeadEvent("lead_created", payload, { telecallerId, counselorId: null });
  if (telecallerId) {
    await audit(req, "lead.initial_assignment", "student_leads", payload.id, {
      kind: "telecalling", from: null, to: telecallerId, branchId: payload.branch_id || req.scope?.branchId,
    });
  }
  if (telecallerId && !(await onLeadOwnerChanged(payload, "telecaller", telecallerId, false))) {
    const waNote = payload.phone || payload.whatsapp_number ? " WhatsApp chat is in your telecaller inbox." : "";
    await notify(
      telecallerId,
      "New lead assigned",
      `${payload.first_name} ${payload.last_name} was assigned to you.${waNote}`,
      "info",
      await callerDestination(telecallerId, payload.id), payload.id,
    );
  }
  res.json(payload);
}));

function isConvertedForAssignment(lead) {
  return lead?.entity_type === "student" || lead?.lead_status === "converted";
}

async function savePreselection(req, res) {
  const body = req.body;
  const result = await withCallingLead(req, async (client, lead) => {
    if (isConvertedForAssignment(lead) || lead.assigned_counselor_id || !lead.branch_id
        || (lead.assigned_telecaller_id || null) !== body.expectedCallerId
        || (lead.pending_counselor?.selectedAt || null) !== body.expectedSelection
        || lead.branch_id !== body.expectedBranchId) {
      return { status: 409, error: "The branch, caller or assignment changed. Refresh this lead." };
    }
    const caller = body.assigned_telecaller_id || lead.assigned_telecaller_id;
    const plan = body.pendingCounselorId === null ? null
      : await planOverride(client, req.user, caller, body.pendingCounselorId, lead.branch_id);
    if (plan?.error) return plan;
    const patch = { pending_counselor: plan?.pending || null, updated_at: new Date().toISOString() };
    if (plan && plan.caller !== lead.assigned_telecaller_id) {
      patch.assigned_telecaller_id = plan.caller;
      patch.assigned_telecaller_at = patch.updated_at;
      patch.status = "assigned";
      if (isUuid(lead.id)) await client.query(
        "UPDATE student_leads SET assigned_telecaller_id=$2, assigned_telecaller_at=$3, status='assigned' WHERE id=$1",
        [lead.id, staffSqlKey(plan.caller), patch.updated_at]);
    }
    await client.query("UPDATE app_records SET data=data || $2::jsonb, updated_at=now() WHERE table_name='student_leads' AND id=$1",
      [lead.id, JSON.stringify(patch)]);
    await auditOn(client, req, "lead.preselect", "student_leads", lead.id, {
      branchId: lead.branch_id, from: lead.pending_counselor || null, to: patch.pending_counselor,
      previousCaller: lead.assigned_telecaller_id,
    });
    return { before: lead, updated: { ...lead, ...patch } };
  }, { superOverride: true });
  if (result.error) return res.status(result.status).json({ error: result.error });
  if (result.before.assigned_telecaller_id !== result.updated.assigned_telecaller_id) {
    const delivered = await syncOwnershipOnAssignment(result.before, result.updated, { reason: body.transferReason });
    const login = result.updated.assigned_telecaller_id;
    if (!delivered.caller) await notify(login, "Lead assigned", "Super Admin assigned you a lead to call.", "info",
      await callerDestination(login, result.updated.id), result.updated.id);
  }
  res.json({ ok: true, lead: result.updated });
}

router.patch("/api/leads/:id", auth, coverScope, safely(async (req, res) => {
  if (req.body.pendingCounselorId !== undefined) return safely(savePreselection)(req, res);
  const allowed = [
    "lead_status", "lead_stage", "notes", "next_follow_up_date", "last_contact_date",
    "conversion_date", "entity_type", "assigned_counselor_id", "assigned_telecaller_id", "status", "priority",
    "cooled_at", "cooled_reason",
    "first_name", "last_name", "email", "phone", "field_of_interest", "academic_score", "preferred_countries",
  ];
  const body = { ...req.body };
  if (body.counselorId !== undefined && body.assigned_counselor_id === undefined) {
    body.assigned_counselor_id = body.counselorId;
  }
  const entries = Object.entries(body).filter(([key]) => allowed.includes(key));
  if (!entries.length) return res.json({ ok: true });
  const patch = Object.fromEntries(entries);
  if (patch.assigned_counselor_id === "") patch.assigned_counselor_id = null;
  if (patch.assigned_telecaller_id === "") patch.assigned_telecaller_id = null;
  if ((patch.assigned_counselor_id || patch.assigned_telecaller_id) && !patch.status) {
    patch.status = "assigned";
  }
  // Conversion is telecaller/admin-only now (28 Sep 2026) — counselor-side
  // conversion routes were removed, so this stays blocked from here too;
  // there is no portal left for it to redirect to.
  if (patch.lead_status === "converted" || patch.entity_type === "student") {
    return res.status(403).json({
      error: "Only the assigned telecaller can convert a lead. Use the telecaller portal's convert action.",
    });
  }
  // ACCESS-03B: the lead and any new assignee must be inside the caller's branches. For a branch
  // Admin this is what limits reassignment to their own people: a telecaller in another branch is
  // not in their scope, so checkStaffInScope refuses with 403 before anything is written.
  // Clearing an owner is also an ownership write. Keep it scoped to the exact lead.
  const assigning = patch.assigned_counselor_id !== undefined || patch.assigned_telecaller_id !== undefined;
  const scopeCheck = await checkLeadInScope(pool, req.scope, req.params.id);
  if (!scopeCheck.ok && !(assigning && scopeCheck.code === "NOT_FOUND")) {
    return allow(res, scopeCheck);
  }
  for (const assignee of [patch.assigned_counselor_id, patch.assigned_telecaller_id]) {
    if (assignee && !(await allow(res, checkStaffInScope(pool, req.scope, assignee)))) return;
  }
  const jsonLeads = await jsonTable("student_leads");
  let current = findLeadJsonRecord(jsonLeads, req.params.id);
  if (!current && isUuid(req.params.id)) {
    const { rows } = await pool.query("SELECT * FROM student_leads WHERE id = $1", [req.params.id]);
    if (rows[0]) current = asLead(rows[0]);
  }
  if (!current) return res.status(404).json({ error: "Lead not found." });
  const invalidLead = leadError(req.body, false, current.next_follow_up_date);
  if (invalidLead) return res.status(400).json({error:invalidLead});
  if (assigning && !branchInScope(req.scope, current.branch_id)) {
    return res.status(403).json({ error: "Lead outside your branches.", code: "CROSS_BRANCH" });
  }
  if (assigning && ((body.expectedState && body.expectedState !== (isConvertedForAssignment(current) ? "student" : "lead"))
      || (body.expectedCounselorId !== undefined && body.expectedCounselorId !== (current.assigned_counselor_id || null))
      || (body.expectedCallerId !== undefined && body.expectedCallerId !== (current.assigned_telecaller_id || null)))) {
    return res.status(409).json({ error: "Assignment changed. Refresh before trying again." });
  }
  if (assigning && current.pending_counselor && !isConvertedForAssignment(current)) {
    return res.status(409).json({ error: "Super Admin must update or remove the pending counselor selection first." });
  }
  const counselorAsTelecaller = Boolean(patch.assigned_counselor_id && !isConvertedForAssignment(current));
  if (counselorAsTelecaller) {
    if (patch.assigned_telecaller_id) {
      return res.status(409).json({ error: "Choose one caller.", code: "ONE_OWNER" });
    }
    const login = await openLeadCaller(req, res, patch.assigned_counselor_id);
    if (!login) return;
    patch.assigned_telecaller_id = login;
    patch.assigned_counselor_id = null;
  }
  // One owner: a telecaller OR a counselor. Assigning a counselor takes the telecaller off (applyLeadPatch);
  // explicitly asking for both is refused, except for the Super Admin, who sets the rules.
  if (req.user?.role !== ROLES.SUPER_ADMIN && (patch.assigned_counselor_id || patch.assigned_telecaller_id)) {
    const nextCounselor = patch.assigned_counselor_id !== undefined ? patch.assigned_counselor_id : current?.assigned_counselor_id;
    const nextTelecaller = patch.assigned_telecaller_id !== undefined
      ? patch.assigned_telecaller_id
      : (patch.assigned_counselor_id ? null : current?.assigned_telecaller_id);
    const changes = (field) => patch[field] !== undefined && String(patch[field] || "") !== String(current?.[field] || "");
    // Only a change that CREATES two owners is refused; re-saving an older record that has both is not.
    if (nextCounselor && nextTelecaller && (changes("assigned_counselor_id") || changes("assigned_telecaller_id"))) {
      return res.status(409).json({ error: "A lead has one owner: a telecaller or a counselor, not both.", code: "ONE_OWNER" });
    }
  }
  if (patch.assigned_telecaller_id && isConvertedForAssignment(current)
      && String(patch.assigned_telecaller_id) !== String(current.assigned_telecaller_id || "")) {
    return res.status(409).json({ error: "This student is already converted. Assign a counselor instead." });
  }
  // New work never goes to a suspended person. Re-saving the person a lead already has is not new work.
  for (const field of ["assigned_counselor_id", "assigned_telecaller_id"]) {
    const next = patch[field];
    if (next && String(next) !== String(current?.[field] || "") && (await refuseInactiveAssignee(req, res, next))) return;
  }

  // The caller's scope is not the whole question. A Super Admin covers every branch, so scope alone
  // would let them put a Vizag telecaller on a Hyderabad lead - the lead would then sit in a queue
  // belonging to a branch that does not own it. The telecaller must work where the lead lives,
  // whoever is doing the assigning.
  // The Super Admin is the owner and is not limited by branch: the lead follows the telecaller into
  // their branch. Everyone else must keep the telecaller in the lead's own branch.
  const leadBranchId = current?.branch_id || null;
  if (patch.assigned_telecaller_id && leadBranchId) {
    const membership = await pool
      .query("SELECT branch_id FROM user_branches WHERE user_id = $1", [patch.assigned_telecaller_id])
      .catch(readOr("user_branches"));
    const telecallerBranchIds = membership.rows.map((row) => String(row.branch_id));
    if (telecallerBranchIds.length && !telecallerBranchIds.includes(String(leadBranchId))) {
      return res.status(403).json({
          error: counselorAsTelecaller
            ? "That counselor does not work in this lead's branch."
            : "That telecaller does not work in this record's branch.",
          code: "CROSS_BRANCH",
        });

    }
  }
  // A counselor given an open lead was turned into its telecaller above, so only a converted student
  // reaches here with assigned_counselor_id.
  if (patch.assigned_counselor_id) {
    const login=await staffAuthId(pool,patch.assigned_counselor_id);
    if (!leadBranchId) return res.status(409).json({error:"Move this student to a branch first"});
    if (!login || !(await staffBranches(pool,login)).includes(leadBranchId))
      return res.status(403).json({error:"That counselor is not assigned to this student's branch. Choose a counselor in the same branch.",code:"CROSS_BRANCH"});
  }
  if (patch.email !== undefined || patch.phone !== undefined) {
    const match = await personMatch(pool,patch,current?.id || req.params.id);
    if (match) return res.status(409).json(duplicateResponse(match,req));
    if (current?.user_id && (await pool.query("SELECT 1 FROM auth_users WHERE id=$1",[current.user_id])).rowCount &&
        ((patch.email!==undefined && patch.email!==current.email) || (patch.phone!==undefined && patch.phone!==current.phone)))
      return res.status(409).json({error:"Use account verification to change login details."});
  }
  // Taking work from one person and giving it to another is a transfer, so it needs a reason too.
  const moves = ["assigned_counselor_id", "assigned_telecaller_id"].some((field) => current[field] && patch[field] && String(patch[field]) !== String(current[field]));
  const why = moves ? readReason(body) : null;
  const updated = assigning && body.expectedState
    ? await saveCheckedAssignment(req, current, patch)
    : await withTransaction(async client=>{await activityActor(client,req);return applyLeadPatch(req.params.id,patch,current,client);});
  if (!updated) return res.status(409).json({ error: "Assignment changed. Refresh before trying again." });
  const delivered = await syncOwnershipOnAssignment(current, updated, { req, reason: why?.reason || body.transferReason });
  if (!delivered.caller && patch.assigned_telecaller_id && String(patch.assigned_telecaller_id) !== String(current?.assigned_telecaller_id || "")) {
    const hasWhatsApp = Boolean(updated.whatsapp_number || updated.phone || updated.lead_source === "whatsapp");
    const waNote = hasWhatsApp ? " Their chat — app and WhatsApp together — is in Messages." : "";
    await notify(
      patch.assigned_telecaller_id,
      updated.lead_source === "whatsapp" ? "WhatsApp lead assigned" : "Lead assigned",
      `${updated.first_name || "A lead"} was assigned to you.${waNote}`,
      "info",
      await callerDestination(patch.assigned_telecaller_id, updated.id), updated.id,
    );
  }
  if (!delivered.counselor && updated.assigned_counselor_id && updated.assigned_counselor_id !== current?.assigned_counselor_id) {
    const waNote = updated.lead_source === "whatsapp" || updated.whatsapp_number ? " WhatsApp thread included." : "";
    await notify(
      updated.assigned_counselor_id,
      updated.entity_type === "student" || updated.lead_status === "converted" ? "Student assigned" : "Lead assigned",
      `${updated.first_name || "A lead"} was assigned to you.${waNote}`,
      "info",
      "/students", updated.id,
    );
  }
  res.json({ ok: true, lead: updated });
}));

router.post("/api/leads/:id/convert", superAdminAuth, (req, res) => finishLeadConversion(req, res, true));

/**
 * Raise a commission when a referred lead converts. Called from every
 * conversion path so it cannot be forgotten on one of them. Never throws into
 * the request: a commission that failed to raise is a finance problem to fix,
 * not a reason to fail the conversion the counsellor just did.
 */
async function commissionOnConvert(req, leadId) {
  try {
    const commission = await raiseCommissionForLead(leadId, { branchId: req.scope?.branchId });
    if (commission) await audit(req, "commission.raised", "partner_commissions", commission.id, { leadId });
  } catch (error) {
    appLog.error("commission raise failed for lead", error.message || error);
  }
}

// Counselors use the same ownership and qualification checks as telecallers.
router.post("/api/counselor/leads/:id/convert", counselorAuth, convertAsTelecaller);

router.post("/api/leads/bulk-assign", auth, async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(String) : [];
  const counselorId = req.body.counselorId ? await resolveCounselorId(req.body.counselorId) : "";
  if (!ids.length) return res.status(400).json({ error: "Select at least one student." });
  if (!counselorId) return res.status(400).json({ error: "Choose a counselor to assign." });
  if (!(await allow(res, checkStaffInScope(pool, req.scope, counselorId)))) return;
  if (await refuseInactiveAssignee(req, res, counselorId)) return;
  // Same branch check as the single-lead PATCH route — resolved once here
  // rather than per lead, since the counselor doesn't change across the batch.
  const counselorLogin=await staffAuthId(pool,counselorId);
  const counselorBranchIds=counselorLogin ? await staffBranches(pool,counselorLogin) : [];
  const formerOwners = new Map();
  let count = 0;
  let skippedBranch = 0;
  let skippedScope = 0;
  // Every skip is named. This route used to answer {ok:true, count:0} when it had assigned nobody -
  // an unconverted lead was dropped by a bare `continue` - so a caller was told the assignment had
  // happened when it had not, and nothing said conversion was the reason.
  const skipped = [];
  for (const id of new Set(ids)) {
    const jsonLeads = await jsonTable("student_leads");
    const lead = jsonLeads.find((row) => String(row.id) === id);
    if (!lead) { skipped.push({ id, reason: "no_such_lead", message: "That record no longer exists." }); continue; }
    const converted = lead.entity_type === "student" || lead.lead_status === "converted";
    if (!converted) {
      skipped.push({
        id,
        reason: "not_converted",
        message: "A lead has to be converted to a student by a telecaller before a counselor can take it.",
      });
      continue;
    }
    if (!branchInScope(req.scope, lead.branch_id)) {
      skippedScope += 1;
      skipped.push({ id, reason: "out_of_scope", message: "That record is in a branch you do not cover." });
      continue;
    }
    if (!lead.branch_id || !counselorBranchIds.includes(String(lead.branch_id))) {
      skippedBranch += 1;
      skipped.push({ id, reason: lead.branch_id?"counselor_other_branch":"no_branch", message: !lead.branch_id?"Move this student to a branch first":"That counselor does not work in this record's branch." });
      continue;
    }
    if (lead.assigned_counselor_id === counselorId) continue;
    const updated = await saveCheckedAssignment(req, lead, { assigned_counselor_id: counselorId, status: "assigned" });
    if (!updated) continue;
    await syncOwnershipOnAssignment(lead, updated, { req, batch: true, formerOwners });
    count += 1;
  }
  await notifyFormerOwners(formerOwners);
  if (count) {
    await notify(
      counselorId,
      "Students assigned",
      `${count} student(s) were assigned to you with full history.`,
      "info",
      "/students",
    );
  }
  // Assigning nobody is not success. Say so with a status the caller cannot read past, and give the
  // reason for the first thing skipped so the person is told WHY rather than just "nothing happened".
  if (!count) {
    const first = skipped[0];
    return res.status(409).json({
      ok: false,
      count: 0,
      error: first ? first.message : "Nothing could be assigned.",
      skipped,
      skippedBranch,
      skippedScope,
    });
  }
  res.json({ ok: true, count, skipped, skippedBranch, skippedScope });
});

router.post("/api/leads/bulk-assign-telecaller", auth, async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.map(String) : [];
  const telecallerId = req.body.telecallerId ? String(req.body.telecallerId) : "";
  if (!ids.length || !telecallerId) return res.status(400).json({ error: "Select leads and a telecaller." });
  if (!(await allow(res, checkStaffInScope(pool, req.scope, telecallerId)))) return;
  if (await refuseInactiveAssignee(req, res, telecallerId)) return;
  const formerOwners = new Map();
  let count = 0;
  let skippedScope = 0;
  let skippedConverted = 0;
  const worker = await transferPerson(telecallerId);
  for (const id of new Set(ids)) {
    const jsonLeads = await jsonTable("student_leads");
    const lead = jsonLeads.find((row) => String(row.id) === id);
    if (!lead) continue;
    if (!branchInScope(req.scope, lead.branch_id) || !worker?.branchIds.includes(lead.branch_id)) { skippedScope += 1; continue; }
    if (isConvertedForAssignment(lead)) { skippedConverted += 1; continue; }
    if (lead.pending_counselor || String(lead.assigned_telecaller_id || "") === telecallerId || lead.assigned_counselor_id) continue;
    const updated = await saveCheckedAssignment(req, lead, { assigned_telecaller_id: telecallerId, status: "assigned" });
    if (!updated) continue;
    await syncOwnershipOnAssignment(lead, updated, { req, batch: true, formerOwners });
    count += 1;
  }
  await notifyFormerOwners(formerOwners);
  if (count) await notify(
    telecallerId,
    "Leads assigned",
    `${count} lead(s) were assigned to you with full history.`,
    "info",
    await callerDestination(telecallerId),
  );
  res.json({ ok: true, count, skippedScope, ...(skippedConverted ? { skippedConverted } : {}) });
});

/**
 * Branch heads share these admin routes but only see their own branches, so a
 * student's documents/applications are reachable only when that student's
 * lead is in one of their branches. Admins and super admins see all.
 */
async function studentInScope(req, studentUserId) {
  if (!req.scope || req.scope.allBranches) return true;
  const allowed = new Set((req.scope.branchIds || []).map(String));
  const { rows } = await pool.query(
    "SELECT branch_id, data->>'branch_id' AS json_branch FROM app_records WHERE table_name = 'student_leads' AND (data->>'user_id' = $1 OR id = $1)",
    [String(studentUserId || "")],
  ).catch(readOr("app_records"));
  return rows.some((r) => allowed.has(String(r.branch_id || r.json_branch || "")));
}

router.patch("/api/documents/:id", auth, coverScope, async (req, res) => {
  const status = String(req.body.status || "").trim();
  const comments = req.body.comments == null ? undefined : String(req.body.comments);
  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({ error: "Status must be approved or rejected." });
  }
  const docs = await jsonTable("documents");
  const found = docs.find((row) => String(row.id) === String(req.params.id));
  if (!found && isUuid(req.params.id) && !req.scope?.allBranches) {
    const {rows:[doc]}=await pool.query("SELECT branch_id FROM documents WHERE id=$1",[req.params.id]);
    if (!doc || !branchInScope(req.scope,doc.branch_id)) return res.status(403).json({error:"Document outside your branches."});
  }
  if (found && !(await studentInScope(req, found.user_id))) {
    return res.status(403).json({ error: "This student is outside your branches." });
  }
  if (!found) return res.status(404).json({error:"Document file not found."});
  return reviewDocument(req, res, found, "admin", status, comments);
});

router.get("/api/documents/:id/file", auth, coverScope, async (req, res) => {
  const docs = await jsonTable("documents");
  const found = docs.find((row) => String(row.id) === String(req.params.id));
  if (!found?.file_path) return res.status(404).json({ error: "File not found" });
  if (!(await studentInScope(req, found.user_id))) return res.status(403).json({ error: "This student is outside your branches." });
  const file = await pool.query("SELECT data_url FROM app_storage WHERE path = $1", [found.file_path]);
  if (!file.rows[0]?.data_url) return res.status(404).json({ error: "File not found" });
  res.json({ fileName: found.file_name || "document", dataUrl: file.rows[0].data_url });
});

// Legacy admin wording -> the statuses the counselor workflow stores.
import { applicationField } from "../../src/shared/applicationFields.mjs";
const ADMIN_APPLICATION_ALIASES = { offer: "offer_received" };
const ADMIN_APPLICATION_STATUSES = new Set(["pending_counselor", "submitted", ...Object.keys(STATUS_INFO)]);

router.patch("/api/applications/:id", auth, coverScope, async (req, res) => {
  const requested = String(req.body.status || "").trim();
  const status = ADMIN_APPLICATION_ALIASES[requested] || requested;
  const comments = req.body.comments == null ? "" : String(req.body.comments);
  if (!ADMIN_APPLICATION_STATUSES.has(status) || status === "draft" || status === "enrolled") {
    return res.status(400).json({ error: "Invalid application status." });
  }
  const apps = await jsonTable("applications");
  const found = apps.find((row) => String(row.id) === String(req.params.id));
  if (!found) return res.status(404).json({ error: "Application not found" });
  if (!(await studentInScope(req, found.user_id))) return res.status(403).json({ error: "This student is outside your branches." });
  // Keep the existing internal review (legacy "submitted" means with
  // counselor). It grants no authority to record a university decision.
  const internalReview = req.user.role === "branch_head" &&
    ["submitted", "pending_counselor"].includes(found.status) &&
    [found.status, "counselor_approved", "returned"].includes(status);
  if (!internalReview && !["admin", "super_admin"].includes(req.user.role)) {
    return res.status(403).json({ error: "Only Admin or Super Admin can record this change here." });
  }
  const now = new Date().toISOString();
  const actor = { id: req.user.id, role: req.user.role, name: "" };
  const changed = applyApplicationStatus(found, status, { comments: comments || (decisionNeedsReason(found.status, status) ? "" : found.counselor_comments || ""), actor, at: now });
  if (changed.error) return res.status(409).json({ error: changed.error });
  const intake = String(req.body?.intake_term || "").trim().slice(0,40);
  if (intake) changed.next.intake_term=intake;
  if (status === "submitted_to_university" && !applicationField(found.course_name)) {
    changed.next.course_name = applicationField(req.body.course_name).slice(0,200);
  }
  const saved = await commitApplicationChange(found, changed.next, buildApplicationEvent({
    application: changed.next, fromStatus: found.status, status,
    type: status === found.status ? "note" : "status", note: comments, actor, at: now,
  })).catch(error => {
    if (!error.httpStatus) throw error;
    failRequest(res,error.httpStatus,"request",error);
    return null;
  });
  if (saved === null) return;
  if (!saved) return res.status(409).json({ error: "Application changed. Refresh and retry." });
  if (status !== found.status) await notify(
    found.user_id,
    status === "returned" ? "Application returned" : "Application updated",
    `Your ${found.university_name} application is now ${(STATUS_INFO[status]?.label || status.replaceAll("_", " ")).toLowerCase()}.`,
    status === "returned" ? "warning" : "info",
    "/student/applications",
  );
  res.json({ ok: true });
});

router.patch("/api/leave/:id", auth, async (req, res) => {
  if (!hrEnabled()) return hrOff(res);
  const status = String(req.body.status || "");
  if (!["approved", "rejected"].includes(status)) return res.status(400).json({ error: "Invalid leave status." });
  const comments = String(req.body.comments || "");
  if (!(await allow(res, checkLeaveInScope(pool, req.scope, req.params.id)))) return;
  const updated = await pool.query(
    "UPDATE counselor_leave_requests SET status = $2 WHERE id = $1 AND status = 'pending' RETURNING *",
    [req.params.id, status],
  ).catch(() => ({ rows: [] }));
  const row = updated.rows[0];
  if (!row) return res.status(409).json({ error: "This leave request was already decided. Refresh to see it." });
  if (row?.counselor_id) {
    await notify(row.counselor_id, `Leave ${status}`, comments || `Your leave request was ${status}.`, status === "approved" ? "success" : "warning", await hrLinkFor(row.counselor_id, "leave"));
  }
  res.json({ ok: true, row });
});

router.post("/api/salary", auth, async (req, res) => {
  if (!hrEnabled()) return hrOff(res);
  const counselorId = String(req.body.counselorId || "");
  if (counselorId && !(await allow(res, checkStaffInScope(pool, req.scope, counselorId)))) return;
  return res.status(403).json({code:"COMING_SOON",error:"Salary is planned for Phase 2."});
});


/**
 * ACCESS-03: loads the target from SQL and asks the shared policy. Returns the target, or sends the
 * refusal itself and returns null. Nothing is written by a refused request.
 */
async function authorizeAccountAction(req, res, action, requested = {}) {
  let target;
  try {
    target = await loadAccountTarget(pool, req.params.id);
  } catch (error) {
    failRequest(res, 500, "request", error);
    return null;
  }
  if (!target) { res.status(404).json({ error: "That account does not exist." }); return null; }
  const decision = decideAccountAction({ actor: { id: req.user.id, role: req.user.role, scope: req.scope }, action, target, requested });
  if (!decision.ok) { res.status(decision.status).json({ error: decision.error, code: decision.code }); return null; }
  return target;
}

router.put("/api/users/:id/role", auth, async (req, res) => {
  const role = String(req.body.role || "");
  if (!(await authorizeAccountAction(req, res, "staff.role.change", { role }))) return;
  let result;
  try {
    result = await applyRoleChange({
      actor: req.user,
      targetId: req.params.id,
      newRole: role,
      store: {
        // The current role is read from SQL, the only authority; legacy JSON records are not consulted.
        getRole: async (id) => (await pool.query("SELECT role FROM user_roles WHERE user_id = $1", [String(id)])).rows[0] || null,
        // Role and branch move together and the person's branch is kept (accountWrites.mjs).
        setRole: (id, newRole) => assignRole(pool, { userId: id, role: newRole, assignedBy: req.user.id }),
        audit: (details) => audit(req, "user.role.update", "auth_users", req.params.id, details),
      },
    });
  } catch (error) {
    if (error instanceof AccountWriteError) return res.status(error.status).json({ error: error.message });
    return failRequest(res, 500, "request", error);
  }
  if (!result.ok) return res.status(result.status).json({ error: result.error });

  if (role === "counselor") {
    const counselors = await jsonTable("counselors");
    const found = counselors.find((row) => String(row.user_id) === String(req.params.id));
    await jsonUpsert("counselors", {
      id: found?.id || `counselor-${req.params.id}`,
      user_id: req.params.id,
      is_active: true,
      specializations: found?.specializations || ["Study Abroad"],
      created_at: found?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await ensureCounselorLogin(req.params.id).catch(() => {});
  }
  res.json({ ok: true });
});

router.put("/api/users/:id/password", auth, async (req, res) => {
  const password = String(req.body.password || "");
  if (!strongPassword(password)) return res.status(400).json({error:passwordMessage});
  const target = await authorizeAccountAction(req, res, "staff.password.reset");
  if (!target) return;
  const role = target.role;
  const login = await pool.query("SELECT email FROM auth_users WHERE id=$1",[req.params.id]);
  if (!strongPassword(password,login.rows[0]?.email)) return res.status(400).json({error:passwordMessage});
  await pool.query("UPDATE auth_users SET password = $2 WHERE id = $1", [req.params.id, hashPassword(password)]);
  // A new password ends every sign-in that used the old one.
  await revokeAllForUser(pool, req.params.id, "password reset by admin").catch(() => null);
  await pool.query("DELETE FROM auth_sessions WHERE user_id = $1", [req.params.id]).catch(() => null);
  await audit(req, "user.password_reset", "auth_users", req.params.id, { by: req.user.id });
  const counselor = await pool.query("SELECT id FROM counselor_users WHERE email = (SELECT email FROM auth_users WHERE id = $1)", [req.params.id]).catch(() => ({ rows: [] }));
  if (counselor.rows[0]) {
    await pool.query("UPDATE counselor_users SET password_hash = $2 WHERE id = $1", [counselor.rows[0].id, await bcrypt.hash(password, 10)]);
  } else if (role === "counselor") {
    await ensureCounselorLogin(req.params.id, password).catch(() => {});
  }
  res.json({ ok: true });
});

router.post("/api/users", auth, safely(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const firstName = String(req.body.firstName || "").trim();
  const lastName = String(req.body.lastName || "").trim();
  const role = String(req.body.role || "student");
  const phone = String(req.body.phone || "");
  if (!email || !strongPassword(password,email)) return res.status(400).json({ error: "Email and a password of at least 8 characters, different from the email and not all digits are required." });

  // "partner" is absent on purpose: agents and freelancers never sign in.
  if (!ASSIGNABLE_ROLES.includes(role)) {
    return res.status(400).json({ error: `Invalid role. Allowed: ${ASSIGNABLE_ROLES.join(", ")}.` });
  }

  // Only a super admin may mint another super admin.
  if (role === "super_admin" && req.user.role !== "super_admin") {
    return res.status(403).json({ error: "Only a super admin can create another super admin." });
  }

  // Who may create which role, in which branches (ACCESS-03). Branch Heads need an explicit delegation.
  {
    const wanted = Array.isArray(req.body.branchIds) ? req.body.branchIds : [req.body.branchId];
    const decision = decideAccountAction({
      actor: { id: req.user.id, role: req.user.role, scope: req.scope },
      action: "staff.create",
      requested: { role, branchIds: wanted.map(String).filter((v) => v && v !== "undefined" && v !== "null") },
    });
    if (!decision.ok) return res.status(decision.status).json({ error: decision.error, code: decision.code });
  }

  // Which branches this person will be able to see. A branch-scoped role with
  // no branch can see nothing, so it is refused here rather than silently
  // creating an account that shows an empty screen.
  const requestedBranches = Array.isArray(req.body.branchIds)
    ? req.body.branchIds.map(String).filter(Boolean)
    : [req.body.branchId].map(String).filter((v) => v && v !== "undefined" && v !== "null");

  if ((BRANCH_SCOPED_ROLES.includes(role) || (role === "admin" && adminScopeEnforced())) && !requestedBranches.length) {
    return res.status(400).json({ error: `A ${role.replace("_", " ")} must be assigned to at least one branch.` });
  }

  // An admin cannot hand out access to a branch they cannot see themselves.
  if (!req.scope.allBranches) {
    const outside = requestedBranches.filter((b) => !req.scope.branchIds.includes(b));
    if (outside.length) {
      return res.status(403).json({ error: "You can only assign branches you manage." });
    }
  }
  if (new Set(requestedBranches).size !== requestedBranches.length) return res.status(400).json({ error: "Duplicate branch." });
  for (const branchId of requestedBranches) {
    if (!isUuid(branchId) || !(await pool.query("SELECT 1 FROM branches WHERE id=$1 AND is_active", [branchId])).rowCount) {
      return res.status(400).json({ error: `Unknown branch: ${branchId}` });
    }
  }
  const existing = await pool.query("SELECT id FROM auth_users WHERE lower(email) = $1", [email]);
  if (existing.rows[0]) return res.status(400).json({ error: "An account with this email already exists." });
  const id = role === "counselor" ? crypto.randomUUID() : `user-${crypto.randomUUID()}`;
  // Login, role and branches are created together, or not at all.
  try {
    await createAccount(pool, {
      id,
      email,
      passwordHash: hashPassword(password),
      metadata: { first_name: firstName, last_name: lastName, phone },
      role,
      branchIds: requestedBranches,
      assignedBy: req.user.id,
    });
  } catch (error) {
    if (error instanceof AccountWriteError) return res.status(error.status).json({ error: error.message });
    throw error;
  }
  // The login, role and branches are saved. The profile (and a counselor's own records) must save
  // too, or the whole account is removed again: a failure never leaves a person who can sign in
  // with no profile, and the email stays free for a retry.
  let counselorId;
  let createdCounselorUserId = null; // a counselor_users row this request inserted: removed again on failure
  let priorCounselorRow = null; // a counselor_users row that already existed for this email: restored on failure
  try {
    await jsonUpsert("profiles", {
      id: `profile-${id}`,
      user_id: id,
      first_name: firstName,
      last_name: lastName,
      phone,
      country: req.body.country || "India",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    // A student an admin creates here is not a sign-up that needs calling. Without this record the
    // student-directory pass below would invent a HOT lead for them (source "student_site"), which
    // then showed in Lead alerts and Leads as if a telecaller had to chase the admin's own account.
    // Instead they start as a converted student who is waiting for a counselor.
    if (role === "student") {
      const stamp = new Date().toISOString();
      await jsonUpsert(
        "student_leads",
        {
          id,
          user_id: id,
          email,
          phone,
          first_name: firstName,
          last_name: lastName,
          lead_source: "admin_created",
          entity_type: "student",
          lead_status: "converted",
          lead_stage: "converted",
          status: "unassigned",
          conversion_date: stamp,
          created_at: stamp,
          assigned_counselor_id: null,
          assigned_telecaller_id: null,
        },
        { branchId: requestedBranches[0] || null },
      );
    }
    if (role === "counselor") {
      const hash = await bcrypt.hash(password, 10);
      const bio = String(req.body.bio || "").trim();
      const specializations = Array.isArray(req.body.specializations)
        ? req.body.specializations.map((item) => String(item).trim()).filter(Boolean)
        : String(req.body.specializations || "Study Abroad").split(",").map((item) => item.trim()).filter(Boolean);
      const before = (await pool.query("SELECT * FROM counselor_users WHERE lower(email) = $1", [email])).rows[0] || null;
      const created = await pool.query(
        `INSERT INTO counselor_users (id, email, password_hash, first_name, last_name, phone, bio, specializations)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (email) DO UPDATE SET
           password_hash = EXCLUDED.password_hash,
           first_name = EXCLUDED.first_name,
           last_name = EXCLUDED.last_name,
           phone = EXCLUDED.phone,
           bio = EXCLUDED.bio,
           specializations = EXCLUDED.specializations
         RETURNING *`,
        [isUuid(id) ? id : crypto.randomUUID(), email, hash, firstName, lastName, phone, bio, specializations],
      );
      counselorId = created.rows[0]?.id;
      if (before) priorCounselorRow = before;
      else createdCounselorUserId = counselorId || null;
      await jsonUpsert("counselors", {
        id: `counselor-${id}`,
        user_id: id,
        is_active: true,
        specializations,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  } catch (error) {
    appLog.error("Account creation failed after the login was saved; removing it:", error);
    await discardAccount(pool, { id, counselorUserId: createdCounselorUserId, restoreCounselor: priorCounselorRow }).catch((cleanup) => appLog.error("Could not remove the half-created account:", cleanup));
    return res.status(500).json({ error: "Could not finish creating this account. Nothing was saved. Try again." });
  }
  await audit(req, "user.create", "auth_users", id, { email, role, branches: requestedBranches });
  res.json(counselorId ? { ok: true, id, counselorId } : { ok: true, id });
}));

// Moving or removing staff changes who serves which students and leads. At launch that is for
// Admin and Super Admin only; a Branch Head cannot (permission-matrix.md, rule 6).
const staffMoveAuth = [session, requireRole(ADMIN_ROLES, "Admin"), branchScope];

// ---- Transfer work between colleagues in ONE branch (CRM brief 2.4.1, 3.2) -----------------------
//
// One screen for both kinds of work: a telecalling person's open leads, and a counselor's students.
// The rules live in server/lib/workTransfer.mjs: same branch only, active receiver, right role,
// reason required, only records the person owns. Each record is moved through the normal assignment
// path, so its chat thread, alerts and history move exactly as for a single reassignment.

/** One employee as the transfer rules see them: login id, every id their records may carry, branches. */
async function transferPerson(id) {
  const users = await loadUsers();
  const user = users.find((row) => String(row.id) === String(id));
  if (!user || !["telecaller", "counselor"].includes(user.role)) return null;
  const counselor = user.role === "counselor"
    ? (await loadCounselors()).find((row) => String(row.auth_user_id || "") === String(user.id) || String(row.id) === String(user.id))
    : null;
  return {
    id: String(user.id),
    keys: counselor ? counselorKeyIds(counselor) : [String(user.id)],
    counselorRowId: counselor ? String(counselor.id) : null,
    role: user.role,
    isActive: user.is_active !== false,
    branchIds: (user.branch_ids || []).map(String),
    name: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email || "",
  };
}

const leadLabel = (lead) => ({
  id: String(lead.id),
  name: [lead.first_name, lead.last_name].filter(Boolean).join(" ") || lead.email || lead.phone || "Unnamed",
  status: lead.lead_status || lead.status || "",
  branchId: lead.branch_id ? String(lead.branch_id) : null,
  stage: lead.lead_stage || "",
});

router.get("/api/transfer-work/people", staffMoveAuth, async (req, res) => {
  const branchId = String(req.query.branchId || "");
  if (!branchId) return res.status(400).json({ error: "Choose a branch." });
  if (!branchInScope(req.scope, branchId)) {
    return res.status(403).json({ error: "That branch is not one you manage.", code: "OUT_OF_SCOPE" });
  }
  const users = (await loadUsers()).filter(
    (u) => ["telecaller", "counselor"].includes(u.role) && (u.branch_ids || []).map(String).includes(branchId),
  );
  const leads = await loadWorkLeads();
  const counselors = await loadCounselors();
  const people = users.map((u) => {
    const c = u.role === "counselor"
      ? counselors.find((row) => String(row.auth_user_id || "") === String(u.id) || String(row.id) === String(u.id))
      : null;
    const keys = new Set(c ? counselorKeyIds(c) : [String(u.id)]);
    keys.add(String(u.id));
    return {
      id: String(u.id),
      name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email,
      role: u.role,
      isActive: u.is_active !== false,
      telecalling: leadsCalledBy(leads, keys).length,
      counseling: studentsCounseledBy(leads, keys).length,
    };
  });
  res.json({ people });
});

router.get("/api/transfer-work/:id/items", staffMoveAuth, async (req, res) => {
  if (!(await allow(res, checkStaffInScope(pool, req.scope, req.params.id)))) return;
  const person = await transferPerson(req.params.id);
  if (!person) return res.status(404).json({ error: "That employee could not be found." });
  const kind = req.query.kind === "counseling" ? "counseling" : "telecalling";
  const keys = new Set(person.keys.concat(person.id));
  const items = (kind === "counseling" ? studentsCounseledBy : leadsCalledBy)(await loadWorkLeads(), keys)
    .filter((l) => !l.branch_id || branchInScope(req.scope, l.branch_id))
    .map(leadLabel);
  res.json({ person: { id: person.id, name: person.name, role: person.role, isActive: person.isActive, branchIds: person.branchIds }, kind, items, allowCrossBranch: false });
});

// Who can receive this person's work: active colleagues who share a branch with them, inside the
// caller's branches. Students go to Counselors only; leads to a Telecaller or a Counselor.
router.get("/api/transfer-work/:id/receivers", staffMoveAuth, async (req, res) => {
  if (!(await allow(res, checkStaffInScope(pool, req.scope, req.params.id)))) return;
  const person = await transferPerson(req.params.id);
  if (!person) return res.status(404).json({ error: "That employee could not be found." });
  const kind = req.query.kind === "counseling" ? "counseling" : "telecalling";
  const theirBranches = new Set(person.branchIds);
  const leads = await loadWorkLeads();
  const counselors = await loadCounselors();
  const superAdmin = req.user?.role === ROLES.SUPER_ADMIN;
  const shape = (list) => list
    // The Super Admin sets the rules: suspended people are offered to them too (marked isActive: false).
    .filter((u) => String(u.id) !== person.id && (superAdmin || u.is_active !== false))
    .filter((u) => (kind === "counseling" ? u.role === "counselor" : ["telecaller", "counselor"].includes(u.role)))
    .map((u) => {
      const c = u.role === "counselor"
        ? counselors.find((row) => String(row.auth_user_id || "") === String(u.id) || String(row.id) === String(u.id))
        : null;
      const keys = new Set(c ? counselorKeyIds(c) : []);
      keys.add(String(u.id));
      return {
        id: String(u.id),
        counselorRowId: c ? String(c.id) : null,
        name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email,
        role: u.role,
        isActive: u.is_active !== false,
        branchIds: (u.branch_ids || []).map(String),
        load: kind === "counseling"
          ? studentsCounseledBy(leads, keys).length
          : leadsCalledBy(leads, keys).length,
      };
    })
    .sort((a, b) => a.load - b.load || a.name.localeCompare(b.name));
  const allUsers = await loadUsers();
  const inReach = u => (u.branch_ids || []).some(b=>theirBranches.has(b) && branchInScope(req.scope,b));
  const branches = (await pool.query("SELECT id,name FROM branches WHERE is_active")).rows;
  const receivers = shape(allUsers.filter(inReach));
  // An Admin may also ask the owner to move work to another branch: those people are listed apart, and nothing
  // moves until the Super Admin accepts.
  const approvalReceivers = (await switchOn(pool, "transfer_needs_approval"))
    ? shape(allUsers).flatMap(r=>branches.filter(b=>r.branchIds.includes(b.id) && [...theirBranches].some(id=>id!==b.id))
        .map(b=>({...r,needsApproval:req.user.role!==ROLES.SUPER_ADMIN,destination:b.id,branchName:b.name})))
    : [];
  res.json({ person: { id: person.id, name: person.name, branchIds: person.branchIds }, kind, receivers, approvalReceivers, allowCrossBranch: false });
});

/**
 * Undo from the Super Admin's Activity screen. Each reversible audit row carries `detail.undo` saying how.
 * An undo never overwrites a later change: if the record has moved on since, it is skipped and reported.
 */
async function undoLeadOwner(req,u) {
  const rows = await jsonTable("student_leads");
  const lead = rows.find((l) => String(l.id) === String(u.leadId));
  if (!lead) return "missing";
  if (lead.pending_counselor || (u.field === "assigned_telecaller_id" && isConvertedForAssignment(lead))) return "changed";
  if (String(lead[u.field] || "") !== String(u.expect || "")) return "changed";
  const before = { ...lead };
  const updated = await saveCheckedAssignment(req,lead, {
    [u.field]: u.value || null,
    ...(u.branchId ? { branch_id: u.branchId } : {}),
  });
  await syncOwnershipOnAssignment(before, updated);
  return "done";
}

router.post("/api/super/activity/:id/undo", superAdminAuth, async (req, res) => {
  try {
    const found = await pool.query("SELECT id, action, detail FROM audit_log WHERE id = $1", [req.params.id]);
    const row = found.rows[0];
    const u = row?.detail?.undo;
    if (!row || !u) return res.status(400).json({ error: "This cannot be undone." });
    const already = await pool.query("SELECT 1 FROM audit_log WHERE action = 'undo' AND entity_id = $1 LIMIT 1", [String(row.id)]);
    if (already.rows.length) return res.status(409).json({ error: "Already undone." });

    let outcome = {};
    if (u.kind === "switch") {
      await setSwitch(pool, u.key, u.value, { id: req.user.id, name: "Undo" });
      outcome = { restored: u.key };
    } else if (u.kind === "lead_owner") {
      const r = await undoLeadOwner(req,u);
      if (r !== "done") return res.status(409).json({ error: r === "missing" ? "That lead no longer exists." : "It has been changed since, so it was left alone." });
      outcome = { restored: 1 };
    } else if (u.kind === "lead_branch") {
      const lead = (await jsonTable("student_leads")).find((l) => String(l.id) === String(u.leadId));
      if (!lead || String(lead.branch_id || "") !== String(u.expect || "")) return res.status(409).json({ error: "It has been changed since, so it was left alone." });
      await saveCheckedAssignment(req,lead, { branch_id: u.value });
      outcome = { restored: 1 };
    } else if (u.kind==="batch" && u.formal) {
      outcome=await withTransaction(async db=>{
        const {rows:[rec]}=await db.query("SELECT data FROM app_records WHERE id=$1 AND table_name='transfer_requests' FOR UPDATE",[u.formal]);
        const item=rec?.data;
        requireTransfer(item?.status==="accepted");
        const back={...item,reverse:true,source:item.destination,destination:item.source,source_name:item.destination_name,
          destination_name:item.source_name,from_id:item.to_id,to_id:item.from_id,from_name:item.to_name,to_name:item.from_name,reason:"Undo approved transfer"};
        const from=await transferPerson(back.from_id);
        requireTransfer(from);
        await moveFormal(db,req,back,from);
        await jsonUpsert("transfer_requests",{id:item.id,status:"reversed",steps:[...(item.steps||[]),step("reversed",req,await actorName(db,req.user.id))]},{client:db});
        await transferNotice(db,back,"reversed");
        return {restored:item.count};
      });
    } else if (u.kind === "batch") {
      const items = await pool.query("SELECT entity_id, detail FROM audit_log WHERE action = 'lead.transfer' AND detail->>'batch' = $1", [String(u.batch)]);
      let restored = 0;
      let left = 0;
      for (const item of items.rows) {
        const d = item.detail;
        const leadId = item.entity_id;
        const r = await undoLeadOwner(req,{ leadId, field: d.field, value: d.prev, expect: d.now, ...(d.movedToBranchId && d.branchId ? { branchId: d.branchId } : {}) });
        if (r === "done") restored += 1; else left += 1;
      }
      if (!restored) return res.status(409).json({ error: "Nothing could be restored: those records have changed since." });
      outcome = { restored, leftAlone: left };
    } else {
      return res.status(400).json({ error: "This cannot be undone." });
    }
    await audit(req, "undo", "audit_log", row.id, { of: row.action, ...outcome });
    res.json({ ok: true, ...outcome });
  } catch (error) {
    failRequest(res, error.status || 500, "request", error);
  }
});

/**
 * Carries out a transfer plan: moves every record, writes the history and the audit rows, tells the receiver.
 * Shared by a direct transfer and by an accepted request, so both behave and log identically.
 */
async function runTransferPlan(req, plan, from, to) {
  // Counseling ownership is stored against the counselor's record; telecalling against their login.
  const field = plan.kind === "counseling" ? "assigned_counselor_id" : "assigned_telecaller_id";
  const value = plan.kind === "counseling" ? (to.counselorRowId || to.id) : to.id;
  const moved = [];
  const batch = crypto.randomUUID();
  for (const lead of plan.move) {
    const before = { ...lead };
    const updated = await saveCheckedAssignment(req, lead, {
      [field]: value,
      status: "assigned",
      ...(lead.newBranchId ? { branch_id: lead.newBranchId } : {}),
    });
    if (!updated) {
      plan.skipped.push({ id: lead.id, reason: "Assignment changed or pending Super Admin selection" });
      continue;
    }
    await syncOwnershipOnAssignment(before, updated, { reason: plan.reason, batch: true });
    await audit(req, "lead.transfer", "student_leads", lead.id, {
      kind: plan.kind, from: from.id, to: to.id, reason: plan.reason, branchId: lead.branch_id || null,
      ...(lead.newBranchId ? { movedToBranchId: lead.newBranchId } : {}),
      batch, field, prev: before[field] ?? null, now: value,
    });
    moved.push(String(lead.id));
  }
  await audit(req, "staff.transfer_work", "auth_users", from.id, {
    kind: plan.kind, from: from.id, to: to.id, moved: moved.length, skipped: plan.skipped.length, reason: plan.reason,
    batch, ...(moved.length ? { undo: { kind: "batch", batch } } : {}),
  });
  if (moved.length) {
    await notify(
      to.id,
      plan.kind === "counseling" ? "Students transferred to you" : "Leads transferred to you",
      `${moved.length} ${plan.kind === "counseling" ? "student(s)" : "lead(s)"} from ${from.name} were transferred to you, with their history. Reason: ${transferCategory(plan.reason)}`,
      "info",
      plan.kind === "counseling" ? "/students" : await callerDestination(to.id),
    );
    await notify(from.id, "Work transferred",
      `${moved.length} case(s) transferred to ${to.name} · ${transferCategory(plan.reason)}`, "info",
      plan.kind === "counseling" ? "/students" : await callerDestination(from.id),
    );
  }
  return { moved, batch };
}

router.post("/api/transfer-work/:id", staffMoveAuth, async (req, res) => {
  try {
    const superAdmin=req.user.role===ROLES.SUPER_ADMIN;
    const toUserId = String(req.body.toUserId || "");
    if (!(await allow(res, checkStaffInScope(pool, req.scope, req.params.id)))) return;
    if (toUserId && !(await allow(res, checkStaffInScope(pool, req.scope, toUserId)))) return;
    const from = await transferPerson(req.params.id);
    const to = toUserId ? await transferPerson(toUserId) : null;
    if (superAdmin && to && from && (req.body.destination || !to.branchIds.some(b=>from.branchIds.includes(b)))) {
      return submitTransfer(req,res,from.id);
    }
    const leads = (await loadWorkLeads()).filter((l) => !l.branch_id || branchInScope(req.scope, l.branch_id));
    const why = readReason(req.body);
    const plan = planWorkTransfer({
      kind: req.body.kind,
      from,
      to,
      leads,
      leadIds: Array.isArray(req.body.leadIds) ? req.body.leadIds : null,
      reason: why.reason,
      allowCrossBranch: false,
      allowInactiveTarget: req.user?.role === ROLES.SUPER_ADMIN,
    });
    if (!plan.ok) return res.status(plan.status).json({ error: plan.error, code: plan.code });

    const { moved } = await runTransferPlan(req, plan, from, to);
    res.json({
      ok: true,
      moved: moved.length,
      movedIds: moved,
      skipped: plan.skipped.map((row) => ({ ...row, label: SKIP_REASONS[row.reason] || row.reason })),
    });
  } catch (error) {
    failRequest(res, error.status || 400, "request", error);
  }
});

// Both staff screens use the same transactional cross-branch path.
router.post("/api/transfer-requests", staffMoveAuth, (req,res)=>submitTransfer(req,res,req.body.fromId));

async function submitTransfer(req,res,sourceId) {
  try {
    if (!ADMIN_ROLES.includes(req.user.role)) return res.status(403).json({error:"Admin request required."});
    if (!(await switchOn(pool, "transfer_needs_approval"))) {
      return res.status(403).json({ error: "Moving work to another branch is switched off. Ask the owner." });
    }
    if (!(await allow(res, checkStaffInScope(pool, req.scope, String(sourceId || ""))))) return;
    const from = await transferPerson(String(sourceId || ""));
    const to = await transferPerson(String(req.body.toUserId || ""));
    const leads = (await loadWorkLeads()).filter((l) => !l.branch_id || branchInScope(req.scope, l.branch_id));
    const why = readReason(req.body);
    const plan = planWorkTransfer({
      kind: req.body.kind, from, to, leads,
      leadIds: Array.isArray(req.body.leadIds) ? req.body.leadIds : null,
      reason: why.reason, allowCrossBranch: true,
    });
    if (!plan.ok) return res.status(plan.status).json({ error: plan.error, code: plan.code });
    if (!plan.move.length) return res.status(400).json({ error: "There is nothing to move." });
    if (req.body.leadIds!==undefined && (!Array.isArray(req.body.leadIds) || !req.body.leadIds.length))
      return res.status(400).json({error:"Choose at least one case."});
    const source=plan.move[0].branch_id;
    const destination=req.body.destination || (to.branchIds.length===1?to.branchIds[0]:null);
    requireTransfer(source && destination && source!==destination && to.branchIds.includes(destination)
      && plan.move.every(l=>l.branch_id===source && !l.pending_counselor)
      && (!req.body.leadIds || new Set(req.body.leadIds).size===plan.move.length),
      "Select eligible cases in one source branch and a different receiving branch.");
    const id="treq:"+crypto.randomUUID();
    const lead_ids=plan.move.map(l=>String(l.id)).sort();
    requireTransfer(from.branchIds.includes(source),"The original owner does not cover that branch.");
    await withTransaction(async db=>{
      for(const key of lead_ids) await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",["transfer:"+key]);
      const current=await db.query("SELECT id FROM app_records WHERE table_name='student_leads' AND id=ANY($1) AND branch_id IS DISTINCT FROM $2 LIMIT 1",[lead_ids,source]);
      requireTransfer(!current.rowCount);
      const duplicate=await db.query(`SELECT 1 FROM app_records WHERE table_name='transfer_requests'
        AND data->>'status'='pending' AND (data->'lead_ids') ?| $1::text[] LIMIT 1`,[lead_ids]);
      requireTransfer(!duplicate.rowCount,"An approval is already pending for one of these cases.");
      const branches=(await db.query("SELECT id,name FROM branches WHERE id=ANY($1) AND is_active FOR SHARE",[[source,destination]])).rows;
      requireTransfer(branches.length===2);
      await checkedStaff(db,to.id,[to.role],destination);
      const row={id,status:"pending",kind:plan.kind,from_id:from.id,from_name:from.name,to_id:to.id,to_name:to.name,
        source,destination,source_name:branches.find(b=>b.id===source).name,destination_name:branches.find(b=>b.id===destination).name,
        lead_ids,count:lead_ids.length,...(lead_ids.length===1 && {lead_name:leadName(plan.move[0])}),...why,
        requested_by:req.user.id,requested_by_name:await staffFullName(db,req.user) || await actorName(db,req.user.id)};
      row.steps=[step("asked",req,row.requested_by_name,why)];
      await jsonUpsert("transfer_requests",row,{client:db});
      await auditOn(db,req,"transfer.request","transfer_requests",id,row);
      await historyLine(db,row,req,`Asked to move to ${row.to_name} in ${row.destination_name}. ${why.reason}`);
      if(req.user.role===ROLES.SUPER_ADMIN){
        await checkedStaff(db,from.id,[from.role],source);
        await moveFormal(db,req,row,from);
        await recordDecision(db,req,row,true);
      }else await transferNotice(db,row,"pending");
    });
    const accepted=req.user.role===ROLES.SUPER_ADMIN;
    res.json({ok:true,requestId:id,count:lead_ids.length,pending:!accepted,
      ...(accepted && {moved:lead_ids.length,movedIds:lead_ids,skipped:[]})});
  } catch(error) { failRequest(res,error.status || 400,"request",error,"Could not send the transfer request."); }
}

import {adminCoverage} from "../lib/adminCoverage.mjs";

router.get("/api/super/admin-coverage", superAdminAuth, async (_req,res)=>{
  res.set("Cache-Control","private, no-store");
  try { res.json(await adminCoverage(pool)); }
  catch { res.status(503).json({error:"Cannot check branch coverage. Please retry."}); }
});

const decisionAuth = [session,requireRole(["super_admin","branch_head"],"Transfer review"),branchScope];
// Between colleagues the other person answers, and a student's request first needs somebody to send it on.
const mayReview = (req,row) => row?.flow!=="person" && row?.stage!=="review" && (req.user.role==="super_admin" ||
  (req.user.role==="branch_head" && req.scope.branchIds.includes(row?.destination)));
const maySendOn = (req,row) => row?.flow==="student" && row.stage==="review" && ["admin","branch_head"].includes(req.user.role) && branchInScope(req.scope,row.source);

/** Requests of the reader's branches. Admin sees them and cannot decide. */
router.get("/api/super/transfer-requests", [session,requireRole(BRANCH_ADMIN_ROLES,"Transfer review"),branchScope], async (req, res) => {
  const status = String(req.query.status || "pending");
  const rows = (await jsonTable("transfer_requests"))
    .filter((r) => (status === "all" || r.status === status) && (req.user.role==="super_admin" || branchInScope(req.scope,r.source) || branchInScope(req.scope,r.destination)))
    .map((r) => ({ ...forReader(r,req.user), can: r.status!=="pending" ? null : mayReview(req,r) ? "decide" : maySendOn(req,r) ? "send_on" : null }))
    .sort((a, b) => Number(Boolean(b.can))-Number(Boolean(a.can)) || String(b.created_at).localeCompare(String(a.created_at)));
  res.json({ items: rows.slice(0, 100), total: status==="pending" ? rows.filter((r)=>r.can).length : rows.length });
});

router.post("/api/super/transfer-requests/:id/decide", decisionAuth, async (req, res) => {
  try {
    if(typeof req.body.accept!=="boolean") return res.status(400).json({error:"Choose approve or decline."});
    const accept=req.body.accept;
    const why=readAnswer(req.body,accept);
    const moved=await withTransaction(async db=>{
      const {rows:[record]}=await db.query("SELECT data FROM app_records WHERE table_name='transfer_requests' AND id=$1 FOR UPDATE",[req.params.id]);
      const row=record?.data;
      if(!mayReview(req,row)) throw Object.assign(new UserFacingError("Request unavailable."),{status:403});
      requireTransfer(row?.status==="pending","Request already decided or unavailable.");
      requireTransfer(row.requested_by!==req.user.id || (accept && req.user.role===ROLES.SUPER_ADMIN),"Another authorized reviewer must decide this request.");
      if(accept && row.branch_only){
        requireTransfer(await switchOn(db,"transfer_needs_approval"),"Cross-branch requests are disabled.");
        const result=await moveRecord(db,{user:req.user,headers:req.headers,ip:req.ip,scope:req.scope,params:{id:row.lead_ids[0]},body:{branchId:row.destination,reason:row.reason}},
          {...row,globalAdmin:row.requester_role==="admin"&&!adminScopeEnforced()});
        requireTransfer(result.ok);
      } else if(accept) {
        requireTransfer(row.source && row.destination,"Decline this legacy request and request again with explicit branches.");
        requireTransfer(await switchOn(db,"transfer_needs_approval"),"Cross-branch requests are disabled.");
        const requester=(await db.query("SELECT * FROM user_roles WHERE user_id=$1 FOR SHARE",[row.requested_by])).rows[0];
        requireTransfer(ADMIN_ROLES.includes(requester?.role) && requester.is_active,"Requester no longer has Admin access.");
        if(requester.role==="admin" && adminScopeEnforced()) await checkedStaff(db,row.requested_by,["admin"],row.source);
        const from=await transferPerson(row.from_id);
        requireTransfer(from?.branchIds.includes(row.source),"Original owner changed branch.");
        await moveFormal(db,req,row,from);
      }
      return recordDecision(db,req,row,accept,why);
    });
    res.json({ok:true,moved});
  } catch(error) { failRequest(res,error.status || 400,"request",error,"Transfer failed. Nothing was moved."); }
});

/**
 * Same branch: a telecaller or counselor asks a colleague to take one lead or student. The colleague accepts or says no.
 * Branch Head and Admin see it at once. Nothing moves before the answer.
 */
const workerAuth = [session, requireRole(["telecaller", "counselor"], "Staff"), branchScope];
const answers = (work) => async (req, res) => {
  try { res.json(await work(req)); }
  catch (error) { failRequest(res, error.status || 500, "save", error); }
};
/** The reader's own open work: the record, its kind and the reader as a person. */
async function myRecord(req, id) {
  const me = await transferPerson(req.user.id);
  const lead = (await loadWorkLeads()).find((row) => String(row.id) === String(id));
  const kind = lead && isConvertedForAssignment(lead) ? "counseling" : "telecalling";
  const owner = lead && String(lead[kind === "counseling" ? "assigned_counselor_id" : "assigned_telecaller_id"] || "");
  if (!me || !lead?.branch_id || !owner || ![me.id, ...me.keys].map(String).includes(owner)) stop(403, "This person is not in your list.");
  return { me, lead, kind };
}
const fits = (user, me, kind, branch) => user.is_active !== false && String(user.id) !== me.id && (user.branch_ids || []).map(String).includes(String(branch))
  && (kind === "counseling" ? user.role === "counselor" : user.role === "telecaller" || (me.role === "counselor" && user.role === "counselor"));

router.get("/api/transfers/people", workerAuth, answers(async (req) => {
  const { me, lead, kind } = await myRecord(req, req.query.lead);
  const [leads, counselors, users] = [await loadWorkLeads(), await loadCounselors(), await loadUsers()];
  const people = users.filter((user) => fits(user, me, kind, lead.branch_id)).map((user) => {
    const row = user.role === "counselor" && counselors.find((c) => [c.auth_user_id, c.id].map(String).includes(String(user.id)));
    const keys = new Set([String(user.id), ...(row ? counselorKeyIds(row) : [])]);
    return { id: String(user.id), name: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email, role: user.role,
      load: (kind === "counseling" ? studentsCounseledBy : leadsCalledBy)(leads, keys).length };
  }).sort((a, b) => a.load - b.load || a.name.localeCompare(b.name));
  return { kind, people };
}));

router.post("/api/transfers", workerAuth, answers(async (req) => {
  const why = readReason(req.body);
  const { me, lead, kind } = await myRecord(req, req.body?.leadId);
  const user = (await loadUsers()).find((row) => String(row.id) === String(req.body?.toId || ""));
  if (!user || !fits(user, me, kind, lead.branch_id)) stop(400, "Choose a colleague of your branch.");
  const to = await transferPerson(user.id);
  const row = await withTransaction(async (db) => {
    await lockRecord(db, lead.id);
    const branch = (await db.query("SELECT name FROM branches WHERE id=$1", [lead.branch_id])).rows[0]?.name || "";
    const request = { id: "treq:" + crypto.randomUUID(), flow: "person", status: "pending", kind, from_id: me.id, from_name: me.name, to_id: to.id, to_name: to.name,
      source: lead.branch_id, destination: lead.branch_id, source_name: branch, destination_name: branch, lead_ids: [String(lead.id)], count: 1, lead_name: leadName(lead), ...why,
      requested_by: me.id, requested_by_name: me.name, steps: [step("asked", req, me.name, why)] };
    await jsonUpsert("transfer_requests", request, { client: db });
    await auditOn(db, req, "transfer.request", "transfer_requests", request.id, request);
    await historyLine(db, request, req, `Asked ${to.name} to take over. ${why.reason}`);
    await jsonUpsert("notifications", { id: crypto.randomUUID(), user_id: to.id, transfer_id: request.id, asks: true, is_read: false, type: "info",
      title: `${me.name} asks you to take ${request.lead_name}`, message: why.reason, action_url: to.role === "telecaller" ? "/queue" : "/" }, { client: db, branchId: lead.branch_id });
    await tell(db, request, (await managersOf(db, [lead.branch_id])).map((person) => person.id), { title: "Transfer asked",
      message: `${request.lead_name}: ${me.name} to ${to.name}. ${why.reason}`, link: `/${kind === "counseling" ? "students" : "leads"}/${lead.id}` });
    return request;
  });
  return { ok: true, request: forReader(row, req.user) };
}));

/** Waiting for the reader, and what the reader asked for. */
router.get("/api/transfers", workerAuth, answers(async (req) => {
  const me = await transferPerson(req.user.id);
  const keys = [...new Set([String(req.user.id), ...(me?.keys || [])])];
  const { rows } = await pool.query(`SELECT r.data||jsonb_build_object('created_at',r.created_at) AS data,
      (r.data->>'flow'='student' AND r.data->>'stage'='review' AND r.data->>'status'='pending' AND EXISTS (SELECT 1 FROM app_records l WHERE l.table_name='student_leads' AND r.data->'lead_ids' ? l.id
        AND (CASE WHEN l.data->>'entity_type'='student' OR l.data->>'lead_status'='converted' THEN l.data->>'assigned_counselor_id' ELSE l.data->>'assigned_telecaller_id' END)=ANY($1))) AS review
    FROM app_records r WHERE r.table_name='transfer_requests' AND (r.data->>'status'='pending' OR r.updated_at>now()-interval '14 days') ORDER BY r.created_at DESC LIMIT 500`, [keys]);
  const open = (row) => row.data.status === "pending";
  return {
    waiting: rows.filter((row) => row.review || (open(row) && row.data.flow === "person" && keys.includes(String(row.data.to_id)))).map((row) => ({ ...forReader(row.data, req.user), can: row.review ? "send_on" : "answer" })),
    asked: rows.filter((row) => row.data.flow === "person" && keys.includes(String(row.data.requested_by))).slice(0, 20).map((row) => forReader(row.data, req.user)),
  };
}));

/** All requests about one record, newest first, for the people who work with it. */
router.get("/api/transfers/record/:id", [session, requireRole([...BRANCH_ADMIN_ROLES, "telecaller", "counselor"], "Staff"), branchScope], answers(async (req) => {
  if (["telecaller", "counselor"].includes(req.user.role)) await myRecord(req, req.params.id);
  else {
    const branch = (await pool.query("SELECT branch_id FROM app_records WHERE table_name='student_leads' AND id=$1", [String(req.params.id)])).rows[0]?.branch_id;
    if (!branchInScope(req.scope, branch)) stop(403, "This person is not in your branches.");
  }
  const { rows } = await pool.query("SELECT data FROM app_records WHERE table_name='transfer_requests' AND data->'lead_ids' ? $1 ORDER BY created_at DESC LIMIT 10", [String(req.params.id)]);
  return { items: rows.map((row) => ({ ...forReader(row.data, req.user),
    can: row.data.status !== "pending" ? null : String(row.data.requested_by) === String(req.user.id) ? "cancel" : maySendOn(req, row.data) ? "send_on" : mayReview(req, row.data) && ["super_admin", "branch_head"].includes(req.user.role) ? "decide" : null })) };
}));

router.post("/api/transfers/:id/answer", [session, requireRole(["telecaller", "counselor", "admin", "branch_head"], "Staff"), branchScope], answers(async (req) => {
  if (typeof req.body?.accept !== "boolean") stop(400, "Choose yes or no.");
  const accept = req.body.accept, why = readAnswer(req.body, accept);
  const name = await actorName(pool, req.user.id);
  const line = step(accept ? "accepted" : "declined", req, name, why);
  const result = await withTransaction(async (db) => {
    const row = await openRequest(db, req.params.id);
    if (row.flow === "student" && row.stage === "review") {
      if (!maySendOn(req, row)) await myRecord(req, row.lead_ids[0]);
      if (!accept) {
        await finish(db, row, "declined", line);
        await tell(db, row, [row.requested_by], { title: "Your branch stays the same", message: why.note, link: "/student/profile?section=branch" });
      } else {
        const next = { ...row, stage: "approval", steps: [...row.steps, { ...line, step: "sent_on" }] };
        await jsonUpsert("transfer_requests", next, { client: db });
        await closeAsks(db, row.id);
        await askApproval(db, next);
        await tell(db, row, [row.requested_by], { title: "Your request was sent on", message: `The ${row.destination_name} branch decides now.`, link: "/student/profile?section=branch" });
      }
      await historyLine(db, row, req, `${accept ? "Sent the student's request on to" : "Did not send the student's request on to"} ${row.destination_name}. ${why.reason}`);
      return { row, done: true };
    }
    if (row.flow !== "person" || String(row.to_id) !== String(req.user.id)) stop(403, "Only the person who was asked can answer.");
    if (accept) {
      // Another tap in the same minute does not move it twice.
      if (row.claimed_at && Date.now() - new Date(row.claimed_at) < 60000) stop(409, "This is being moved right now.");
      await jsonUpsert("transfer_requests", { ...row, claimed_at: new Date().toISOString() }, { client: db });
      return { row };
    }
    await finish(db, row, "declined", line);
    await historyLine(db, row, req, `Did not take over. ${why.reason}`);
    await tellResult(db, row, "Transfer declined", `${row.to_name} did not take ${row.lead_name}. ${why.reason}`);
    return { row, done: true };
  });
  if (result.done) return { ok: true };

  const { row } = result;
  const [from, to] = [await transferPerson(row.from_id), await transferPerson(row.to_id)];
  const plan = planWorkTransfer({ kind: row.kind, from, to, leads: (await loadWorkLeads()).filter((lead) => lead.branch_id === row.source), leadIds: row.lead_ids, reason: row.reason });
  const moved = plan.ok ? (await runTransferPlan(req, plan, from, to)).moved : [];
  await withTransaction(async (db) => {
    const fresh = await openRequest(db, row.id);
    if (!moved.length) return finish(db, fresh, "cancelled", { ...line, step: "cancelled", reason_code: undefined, note: "The record changed before the answer." });
    await finish(db, fresh, "accepted", line, { moved: 1 });
    await historyLine(db, fresh, req, `Took over from ${row.from_name}. ${why.reason}`);
    return tell(db, fresh, (await managersOf(db, [row.source])).map((person) => person.id).concat(row.requested_by), { title: "Transfer accepted", message: `${row.lead_name}: ${row.from_name} to ${row.to_name}` });
  });
  if (!moved.length) stop(409, plan.error || "This person was moved already, so the request is closed.");
  return { ok: true, leadId: row.lead_ids[0] };
}));

router.post("/api/transfers/:id/cancel", [session, requireRole([...BRANCH_ADMIN_ROLES, "telecaller", "counselor"], "Staff"), branchScope], answers(async (req) => withTransaction(async (db) => {
  const row = await openRequest(db, req.params.id);
  if (String(row.requested_by) !== String(req.user.id)) stop(403, "Only the person who asked can take it back.");
  await finish(db, row, "cancelled", step("cancelled", req, await actorName(db, req.user.id)));
  await historyLine(db, row, req, "Took the transfer request back.");
  return { ok: true };
})));

async function refuseCrossBranchTransfer(res, fromId, toId, req) {
  const users = await loadUsers();
  const branchesOf = (id) => (users.find((u) => String(u.id) === String(id))?.branch_ids || []).map(String);
  const counselors = await loadCounselors();
  const loginOf = (id) => {
    const c = counselors.find((row) => String(row.id) === String(id) || String(row.auth_user_id || "") === String(id));
    return c?.auth_user_id ? String(c.auth_user_id) : String(id);
  };
  const a = branchesOf(loginOf(fromId));
  const b = new Set(branchesOf(loginOf(toId)));
  if (a.length && (!b.size || !a.every((x) => b.has(x)))) {
    res.status(403).json({
      error: "These two people do not work in the same branch. Work can only move between colleagues in one branch.",
      code: "CROSS_BRANCH",
    });
    return true;
  }
  return false;
}

router.post("/api/telecallers/:id/remove", staffMoveAuth, async (req, res) => {
  try {
    const targetTelecallerId = req.body.targetTelecallerId ? String(req.body.targetTelecallerId) : "";
    if (!(await allow(res, checkStaffInScope(pool, req.scope, req.params.id)))) return;
    if (targetTelecallerId && !(await allow(res, checkStaffInScope(pool, req.scope, targetTelecallerId)))) return;
    if (targetTelecallerId && (await refuseCrossBranchTransfer(res, req.params.id, targetTelecallerId, req))) return;
    const users = await loadUsers();
    const telecaller = users.find((row) => row.id === req.params.id && row.role === "telecaller");
    if (!telecaller) return res.status(404).json({ error: "Telecaller not found." });
    const assigned = (await jsonTable("student_leads")).filter(
      (lead) => isOpenLeadRecord(lead) && leadOwnedByTelecaller(lead, telecaller.id),
    );

    if (assigned.length > 0 && targetTelecallerId) readReason(req.body);
    if (assigned.length > 0 && !targetTelecallerId) {
      return res.status(400).json({
        error: `${assigned.length} open lead(s) still assigned. Pick a telecaller to transfer them to, then remove.`,
      });
    }

    let transferred = 0;
    if (targetTelecallerId && assigned.length > 0) {
      transferred = await transferTelecallerLeads(req.params.id, targetTelecallerId, { req });
      if (transferred > 0) {
        await notify(
          targetTelecallerId,
          "Leads transferred",
          `${transferred} open lead(s) were transferred to you before the previous telecaller was removed.`,
          "info",
          "/queue",
        );
      }
    }

    await deactivateTelecaller(req.params.id);
    // Removal has to revoke access, not just tidy records: this is the flag sign-in reads.
    await setStaffAccess(pool, req.params.id, false);
    res.json({ ok: true, transferred });
  } catch (error) {
    failRequest(res, 400, "request", error);
  }
});

/**
 * Switches a staff account's access on or off.
 *
 * `user_roles.is_active` is the flag `resolveAccountIdentity` honours: with it false, sign-in answers
 * 403 ACCOUNT_DISABLED and every later request is refused, while the account and its history stay.
 * `auth_users` has no such column, which is why removal used to leave access intact
 * (scripts/acceptance-onboarding.mjs caught that: a removed Counselor could still sign in).
 *
 * Returns the number of role rows changed so a caller can tell "done" from "no such staff account".
 */
async function setStaffAccess(db, userId, active) {
  const authId = (await staffAuthId(db, userId)) || String(userId);
  const result = await db.query(
    "UPDATE user_roles SET is_active = $2 WHERE user_id = $1",
    [String(authId), Boolean(active)],
  );
  // Keep the profile flag in step. The staff list shows "Deactivated" when EITHER flag is false, and
  // the removal path used to set only the profile flag: the list said deactivated while the server
  // (which reads user_roles) still let the person sign in, and Restore could not clear the profile
  // flag again. One function now writes both, so the screen and the server cannot disagree.
  for (const profile of await jsonTable("profiles")) {
    if (String(profile.user_id) === String(authId) && (profile.is_active !== false) !== Boolean(active)) {
      await jsonUpsert("profiles", { ...profile, is_active: Boolean(active), updated_at: new Date().toISOString() });
    }
  }
  return { authId, changed: Number(result.rowCount || 0) };
}

/** Shared by suspend and restore: who may act, on whom, and the audit trail. */
async function changeStaffAccess(req, res, { active, action }) {
  const targetId = String(req.params.id || "");
  if (!targetId) return res.status(400).json({ error: "Which account?" });
  const authId = (await staffAuthId(pool, targetId)) || targetId;
  if (String(authId) === String(req.user.id)) {
    return res.status(400).json({ error: "You cannot change your own access." });
  }
  if (!(await allow(res, checkStaffInScope(pool, req.scope, targetId)))) return;
  const current = await pool.query("SELECT role FROM user_roles WHERE user_id = $1", [String(authId)]);
  const role = String(current.rows[0]?.role || "");
  if (!role) return res.status(404).json({ error: "That staff account could not be found." });
  if (role === ROLES.SUPER_ADMIN) {
    return res.status(403).json({ error: "A Super Admin account cannot be suspended here." });
  }
  const { changed } = await setStaffAccess(pool, authId, active);
  if (!changed) return res.status(404).json({ error: "That staff account could not be found." });
  await audit(req, action, "user_roles", authId, {
    role,
    active,
    reason: String(req.body?.reason || "").slice(0, 300),
  });
  res.json({ ok: true, id: authId, role, active });
}

/**
 * Suspend a staff account: they keep their record and their history, and cannot sign in.
 * Admin and Super Admin, within their branches (permission-matrix.md rule 6, the same class of action
 * as removing or transferring staff). You cannot suspend yourself or a Super Admin.
 */
router.post("/api/users/:id/suspend", staffMoveAuth, safely((req, res) =>
  changeStaffAccess(req, res, { active: false, action: "staff.suspend" })));

/** Undo a suspension, or a removal. The mirror of the route above. */
router.post("/api/users/:id/restore", staffMoveAuth, safely((req, res) =>
  changeStaffAccess(req, res, { active: true, action: "staff.restore" })));

router.post("/api/counselors/:id/remove", staffMoveAuth, async (req, res) => {
  try {
    const targetCounselorId = req.body.targetCounselorId ? String(req.body.targetCounselorId) : "";
    if (!(await allow(res, checkStaffInScope(pool, req.scope, req.params.id)))) return;
    if (targetCounselorId && !(await allow(res, checkStaffInScope(pool, req.scope, targetCounselorId)))) return;
    if (targetCounselorId && (await refuseCrossBranchTransfer(res, req.params.id, targetCounselorId, req))) return;
    const counselors = await loadCounselors();
    const counselor = counselors.find((row) => row.id === req.params.id || row.auth_user_id === req.params.id);
    if (!counselor) return res.status(404).json({ error: "Counselor not found." });
    const work = await loadWorkLeads();
    const aliases = counselorKeyIds(counselor);
    const open = work.filter(lead=>isOpenLeadRecord(lead) && (leadOwnedByCounselor(lead,counselor)
      || aliases.includes(String(lead.assigned_telecaller_id || ""))));
    const assigned = work.filter(lead=>isConvertedForAssignment(lead) && leadOwnedByCounselor(lead,counselor));
    if (open.length) return res.status(400).json({
      error: open.length+" open lead(s) and "+assigned.length+" student(s) still assigned. Move the open leads in Assign work first.",
    });

    if (assigned.length > 0 && targetCounselorId) readReason(req.body);
    if (assigned.length > 0 && !targetCounselorId) {
      return res.status(400).json({
        error: `${assigned.length} student(s) still assigned. Pick a counselor to transfer them to, then remove.`,
      });
    }

    let transferred = 0;
    if (targetCounselorId && assigned.length > 0) {
      transferred = await transferCounselorStudents(req.params.id, targetCounselorId, { req });
      if (transferred > 0) {
        await notify(
          targetCounselorId,
          "Students transferred",
          `${transferred} student(s) were transferred to you before the previous counselor was removed.`,
          "info",
          "/counselor/students",
        );
      }
    }

    await deactivateCounselor(req,req.params.id);
    // Removal has to revoke access, not just tidy records: this is the flag sign-in reads.
    await setStaffAccess(pool, counselor.auth_user_id || counselor.id, false);
    res.json({ ok: true, transferred });
  } catch (error) {
    failRequest(res, 400, "request", error);
  }
});

router.get("/api/university-catalog/countries", auth, async (_req, res) => {
  try {
    res.json(await catalogCountries());
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/university-catalog/universities", auth, async (req, res) => {
  try {
    const country = String(req.query.country || "").trim();
    if (!country) return res.status(400).json({ error: "Country is required." });
    res.json(await catalogUniversities(country));
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/university-catalog/degrees", auth, async (req, res) => {
  try {
    const country = String(req.query.country || "").trim();
    const university = String(req.query.university || "").trim();
    if (!country || !university) {
      return res.status(400).json({ error: "Country and university are required." });
    }
    res.json(await catalogDegrees(country, university));
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/university-programs", auth, async (req, res) => {
  try {
    const result = await searchUniversityPrograms({
      q: req.query.q,
      country: req.query.country,
      university: req.query.university,
      degree: req.query.degree,
      course: req.query.course,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.json(result);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.patch("/api/universities/:id", superAdminAuth, async (req, res) => {
  if ((await pool.query("SELECT 1 FROM catalog_resolved_ids WHERE old_id=$1 UNION ALL SELECT 1 FROM catalog_universities WHERE id=$1",[req.params.id])).rowCount)
    return res.status(409).json({error:"Update imported entries through catalogue imports."});
  const rows = await jsonTable("universities");
  const found = rows.find((row) => String(row.id) === String(req.params.id));
  if (!found) return res.status(404).json({ error: "University not found" });
  const next = { ...found, ...req.body, id: found.id, updated_at: new Date().toISOString() };
  await jsonUpsert("universities", next);
  res.json(next);
});

router.delete("/api/universities/:id", superAdminAuth, async (req, res) => {
  const result = await pool.query("DELETE FROM app_records WHERE table_name='universities' AND id=$1 AND NOT EXISTS(SELECT 1 FROM catalog_resolved_ids WHERE old_id=$1)",[req.params.id]);
  if (!result.rowCount) return res.status(404).json({error:"No editable legacy university."});
  res.json({ ok: true });
});

// The list of documents students must upload is company-wide, so a Branch Head cannot change it
// (permission-matrix.md, rule 7).
const adminOnlyAuth = [session, requireRole(ADMIN_ROLES, "Admin"), branchScope];
registerCoverage(router);
registerCaseAccess(router, adminOnlyAuth, { withTransaction, auditOn, safely, isUuid });

router.post("/api/checklists", adminOnlyAuth, async (req, res) => {
  const payload = {
    id: req.body.id || `dc-${crypto.randomUUID()}`,
    document_type: String(req.body.document_type || "").trim(),
    description: String(req.body.description || ""),
    is_required: req.body.is_required !== false,
    is_active: req.body.is_active !== false,
    max_file_size_mb: Number(req.body.max_file_size_mb || 20),
    allowed_file_types: Array.isArray(req.body.allowed_file_types)
      ? req.body.allowed_file_types
      : String(req.body.allowed_file_types || "pdf").split(",").map((item) => item.trim()).filter(Boolean),
    country: req.body.country || "All",
    countries: req.body.countries || ["All"],
    degree_type: req.body.degree_type || "All",
    degree_types: req.body.degree_types || ["All"],
    display_order: Number(req.body.display_order || 99),
  };
  if (!payload.document_type) return res.status(400).json({ error: "Document type is required." });
  try {
      await withTransaction(async client => {
        await checkDocumentName(client, payload.document_type, payload.countries, {setup:true});
        await jsonUpsert("document_checklists", payload, {client});
      });
    } catch (error) {
      if (error.status === 409) return failRequest(res,409,"request",error);
      throw error;
    }
  res.json(payload);
});

router.patch("/api/checklists/:id", adminOnlyAuth, async (req, res) => {
  const rows = await jsonTable("document_checklists");
  const found = rows.find((row) => String(row.id) === String(req.params.id));
  if (!found) return res.status(404).json({ error: "Checklist item not found" });
  // Only switch-style fields: who a document is aimed at (countries, students,
  // counsellor scope) is changed through /api/document-setup, which checks it.
  const patch = {};
  for (const field of ["is_active", "is_required"]) if (field in (req.body || {})) patch[field] = Boolean(req.body[field]);
  if ("description" in (req.body || {})) patch.description = String(req.body.description || "").slice(0, 2000);
  await jsonUpsert("document_checklists", { ...found, ...patch, id: found.id });
  res.json({ ok: true });
});

router.post("/api/notifications", auth, async (req, res) => {
  const userId = String(req.body.userId || "");
  const title = String(req.body.title || "").trim();
  const message = String(req.body.message || "").trim();
  if (!userId || !title) return res.status(400).json({ error: "Recipient and title are required." });
  if (!(await allow(res, checkRecipientInScope(pool, req.scope, userId)))) return;
  await notify(userId, title, message, req.body.type || "info", req.body.actionUrl || "");
  res.json({ ok: true });
});

router.post("/api/notifications/broadcast", auth, async (req, res) => {
  const title = String(req.body.title || "").trim();
  const message = String(req.body.message || "").trim();
  const audience = String(req.body.audience || "students");
  if (!title) return res.status(400).json({ error: "Title is required." });
  const g = requireGlobalScope(req.scope);
  if (!g.ok) return res.status(g.status).json({ error: g.error, code: g.code });
  const users = await loadUsers();
  const targets = users.filter((user) => {
    if (audience === "all") return true;
    if (audience === "students") return user.role === "student";
    if (audience === "counselors") return user.role === "counselor";
    return false;
  });
  for (const user of targets) {
    await notify(user.id, title, message, "info");
  }
  const counselors = await loadCounselors();
  if (audience === "counselors" || audience === "all") {
    for (const counselor of counselors) {
      if (isUuid(counselor.id) && !targets.some((user) => user.id === counselor.id || user.email === counselor.email)) {
        await notify(counselor.id, title, message, "info");
      }
    }
  }
  res.json({ ok: true, count: targets.length });
});

// ---------------------------------------------------------------------------
// WhatsApp — OTP verification (student portal) + staff inbox
// ---------------------------------------------------------------------------

router.post("/api/whatsapp/send-otp", studentAuth, async (req, res) => {
  try {
    const result = await whatsapp.sendOtp({
      userId: req.user.id,
      phone: req.body.phone,
    });
    res.json(result);
  } catch (error) {
    failRequest(res, error.status || 500, "request", error);
  }
});

router.post("/api/whatsapp/verify-otp", studentAuth, async (req, res) => {
  try {
    const result = await whatsapp.verifyOtp({
      userId: req.user.id,
      phone: req.body.phone,
      code: req.body.code,
    });
    res.json(result);
  } catch (error) {
    failRequest(res, error.status || 500, "request", error);
  }
});

router.get("/api/whatsapp/verification-status", studentAuth, async (req, res) => {
  try {
    res.json(await whatsapp.getVerificationStatus(req.user.id));
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/whatsapp/conversations", staffChatAuth, async (req, res) => {
  try {
    const counselors = await loadCounselors();
    const leads = await jsonTable("student_leads");
    let conversations = (await whatsapp.filterConversationsForStaff(req.user, counselors, leads))
      .filter((row) => managerSeesConversation(req.user, req.scope, row, leads));
    if (req.user.role === "telecaller") {
      // Assignment alone is not enough for a telecaller: the thread's lead must also be in their branches.
      const workLeads = await loadWorkLeads();
      const keep = await Promise.all(conversations.map((row) => telecallerOwnsThread(req, row, leads, workLeads)));
      conversations = conversations.filter((_row, index) => keep[index]);
    }
    if (req.user.role === "counselor") {
      // The same rule for a counselor's list.
      const keep = await Promise.all(conversations.map((row) => counselorOwnsThread(req, row, leads)));
      conversations = conversations.filter((_row, index) => keep[index]);
    }
    res.json(conversations.sort((a, b) => String(b.last_message_at || "").localeCompare(String(a.last_message_at || ""))));
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/whatsapp/conversations/:id/messages", staffChatAuth, async (req, res) => {
  try {
    const counselors = await loadCounselors();
    const leads = await jsonTable("student_leads");
    const conversations = await jsonTable("whatsapp_conversations");
    const conversation = conversations.find((row) => String(row.id) === String(req.params.id));
    if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    if (!managerSeesConversation(req.user, req.scope, conversation, leads)) {
      return res.status(403).json({ error: "That conversation is outside the branches you manage.", code: "OUT_OF_SCOPE" });
    }
    // managerSeesConversation leaves telecallers to assignment alone; their thread's lead must also be theirs now and in scope.
    if (req.user.role === "telecaller" && !(await telecallerOwnsThread(req, conversation, leads))) {
      return res.status(403).json({ error: "That conversation is not one of your leads in your branches.", code: "OUT_OF_SCOPE" });
    }
    // The same for a counselor: assignment alone is not enough, the lead must be in their branches now.
    if (req.user.role === "counselor" && !(await counselorOwnsThread(req, conversation, leads))) {
      return res.status(403).json({ error: "That conversation is not one of your students in your branches.", code: "OUT_OF_SCOPE" });
    }
    if (!whatsapp.staffCanViewConversation(conversation, req.user, counselors, leads)) {
      return res.status(403).json({ error: "You cannot view this conversation." });
    }
    const messages = (await jsonTable("whatsapp_messages"))
      .filter((row) => String(row.conversation_id) === String(req.params.id))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    res.json(messages);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/whatsapp/messages", staffChatAuth, async (req, res) => {
  try {
    const conversationId = String(req.body.conversationId || "");
    const leadId = String(req.body.leadId || req.body.lead_id || "");
    const body = String(req.body.message || req.body.body || "").trim();
    if (!body) {
      return res.status(400).json({ error: "Message cannot be empty." });
    }

    const counselors = await loadCounselors();
    const leads = await jsonTable("student_leads");

    // First outbound often has a lead but no conversation yet. Create the thread and send.
    if (leadId && req.user.role === "telecaller") {
      const owned = await ownedLead(req.user.id, leadId, req.scope);
      if (owned.error) return res.status(403).json({ error: owned.error });
      if (owned.lead.entity_type === "student" || owned.lead.lead_status === "converted") {
        return res.status(403).json({ error: "This chat has moved to the counselor." });
      }
      const result = await whatsapp.sendLeadMessage({
        lead: owned.lead,
        staffId: req.user.id,
        text: body,
      });
      return res.json(result.message);
    }

    if (leadId && req.user.role === "counselor") {
      const owned = await ownedCounselorLead(req.user.id, leadId);
      if (owned.error) return res.status(403).json({ error: owned.error });
      const result = await whatsapp.sendLeadMessage({
        lead: owned.lead,
        staffId: req.user.id,
        text: body,
      });
      return res.json(result.message);
    }

    if (!conversationId) {
      return res.status(400).json({ error: "Conversation and message are required." });
    }

    const conversations = await jsonTable("whatsapp_conversations");
    const conversation = conversations.find((row) => String(row.id) === conversationId);
    if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    if (!managerSeesConversation(req.user, req.scope, conversation, leads)) {
      return res.status(403).json({ error: "That conversation is outside the branches you manage.", code: "OUT_OF_SCOPE" });
    }
    // managerSeesConversation leaves telecallers to assignment alone; their thread's lead must also be theirs now and in scope.
    if (req.user.role === "telecaller" && !(await telecallerOwnsThread(req, conversation, leads))) {
      return res.status(403).json({ error: "That conversation is not one of your leads in your branches.", code: "OUT_OF_SCOPE" });
    }
    // The same for a counselor: assignment alone is not enough, the lead must be in their branches now.
    if (req.user.role === "counselor" && !(await counselorOwnsThread(req, conversation, leads))) {
      return res.status(403).json({ error: "That conversation is not one of your students in your branches.", code: "OUT_OF_SCOPE" });
    }
    if (!whatsapp.staffCanReplyConversation(conversation, req.user, counselors, leads)) {
      const unassigned = !conversation.assigned_staff_id;
      return res.status(403).json({
        error: unassigned
          ? "No telecaller or counselor is assigned yet. Assign staff from the lead profile — admins monitor only."
          : "Only the assigned telecaller or counselor can reply on WhatsApp.",
      });
    }

    const lead =
      leads.find((row) => String(row.id) === String(conversation.lead_id)) ||
      (await whatsapp.findLeadByPhone(conversation.phone_number));
    if (lead) {
      const result = await whatsapp.sendLeadMessage({
        lead,
        staffId: req.user.id,
        text: body,
      });
      return res.json(result.message);
    }

    const waMessageId = await whatsapp.sendTextMessage(conversation.phone_number, body);
    const created = await whatsapp.storeOutboundMessage({
      conversationId,
      body,
      staffId: req.user.id,
      waMessageId,
    });
    res.json(created);
  } catch (error) {
    failRequest(res, error.status || 500, "request", error);
  }
});

router.post("/api/whatsapp/conversations/:id/read", staffChatAuth, async (req, res) => {
  try {
    const counselors = await loadCounselors();
    const leads = await jsonTable("student_leads");
    const conversations = await jsonTable("whatsapp_conversations");
    const conversation = conversations.find((row) => String(row.id) === String(req.params.id));
    if (!conversation) return res.status(404).json({ error: "Conversation not found." });
    if (!managerSeesConversation(req.user, req.scope, conversation, leads)) {
      return res.status(403).json({ error: "That conversation is outside the branches you manage.", code: "OUT_OF_SCOPE" });
    }
    // managerSeesConversation leaves telecallers to assignment alone; their thread's lead must also be theirs now and in scope.
    if (req.user.role === "telecaller" && !(await telecallerOwnsThread(req, conversation, leads))) {
      return res.status(403).json({ error: "That conversation is not one of your leads in your branches.", code: "OUT_OF_SCOPE" });
    }
    // The same for a counselor: assignment alone is not enough, the lead must be in their branches now.
    if (req.user.role === "counselor" && !(await counselorOwnsThread(req, conversation, leads))) {
      return res.status(403).json({ error: "That conversation is not one of your students in your branches.", code: "OUT_OF_SCOPE" });
    }
    if (!whatsapp.staffCanViewConversation(conversation, req.user, counselors, leads)) {
      return res.status(403).json({ error: "You cannot update this conversation." });
    }

    const messages = await jsonTable("whatsapp_messages");
    const unread = messages.filter(
      (row) =>
        String(row.conversation_id) === String(req.params.id) &&
        row.direction === "inbound" &&
        !row.is_read,
    );
    for (const row of unread) {
      await jsonUpsert("whatsapp_messages", { ...row, is_read: true });
    }
    res.json({ ok: true, count: unread.length });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/whatsapp/sync-staff", auth, async (req, res) => {
  try {
    const global = requireGlobalScope(req.scope);
    if (!global.ok) return res.status(global.status).json({ error: global.error, code: global.code });
    const count = await whatsapp.syncAllConversationStaff();
    res.json({ ok: true, count });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

// WhatsApp webhook ownership is exclusively in server/student/whatsapp.ts.
// Do not mount an unsigned fallback when the student handler fails.

// (API 404 + SPA fallback moved to server/index.mjs, after all routers mount)

// ---------------------------------------------------------------------------
// Unassigned lead watcher
//
// A student can sign up on the student portal and sit there with nobody to call
// them. Nothing in this system runs on a timer, so nobody finds out. This job
// checks every ALERT_INTERVAL_HOURS and tells the admins.
//
// The hard part is not the timer, it is not spamming. State is kept per lead in
// app_records so a lead is announced once, then repeated at most once every
// ALERT_REPEAT_HOURS while it stays unassigned, and forgotten the moment somebody
// picks it up.
// ---------------------------------------------------------------------------

// Scheduled unassigned-lead reminders are retired. Keep manual Super Admin checks.
const ALERT_INTERVAL_HOURS = 0;
const ALERT_REPEAT_HOURS = Number(process.env.UNASSIGNED_REPEAT_HOURS || 24);
const ALERT_GRACE_MINUTES = Number(process.env.UNASSIGNED_GRACE_MINUTES || 15);
const ALERT_TABLE = "lead_alerts";
// A lead that a telecaller has not spoken to within this many days goes cold on its own,
// so nothing sits warm forever because somebody forgot to update it.
const COLD_AFTER_DAYS = Number(process.env.LEAD_COLD_AFTER_DAYS || 2);
// Telecaller assignment is manual by default — an admin picks who gets each lead.
// Assignment stays manual regardless of environment settings.
const TELECALLER_AUTO_ASSIGN = false; // Admin allocation is mandatory.

const alertStatus = {
  enabled: ALERT_INTERVAL_HOURS > 0,
  intervalHours: ALERT_INTERVAL_HOURS,
  coldAfterDays: COLD_AFTER_DAYS,
  cooledCount: 0,
  autoAssign: TELECALLER_AUTO_ASSIGN,
  assignedCount: 0,
  lastRunAt: null,
  lastError: null,
  unassignedCount: 0,
  notifiedCount: 0,
};

function hoursBetween(a, b) {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 3600000;
}

/** Skip duplicate reminders to the same person inside the repeat window. */
async function notifyOnce(userId, title, message, type = "info", actionUrl = "", repeatHours = ALERT_REPEAT_HOURS) {
  if (!userId) return;
  const notes = await jsonTable("notifications");
  const now = new Date().toISOString();
  const duplicate = notes.some(
    (row) =>
      String(row.user_id) === String(userId) &&
      row.title === title &&
      row.created_at &&
      hoursBetween(now, row.created_at) < repeatHours,
  );
  if (duplicate) return;
  await notify(userId, title, message, type, actionUrl);
}

/**
 * Any lead that has a telecaller but has gone quiet past COLD_AFTER_DAYS becomes cold.
 * The clock starts at the last logged call, or at assignment if there has never been one.
 * Converted students and leads already cold are left alone.
 */
/**
 * Hands every unowned open lead to the active telecaller with the fewest open leads.
 * Least-loaded rather than strict rotation, so somebody returning from leave is not
 * buried, and a new telecaller picks up work immediately.
 */
async function autoAssignTelecallers(req={user:{id:"system",role:"system"}}) {
  if (!TELECALLER_AUTO_ASSIGN) return 0;
  const users = await loadUsers();
  const telecallers = users.filter((row) => row.role === "telecaller" && row.is_active !== false);
  if (!telecallers.length) return 0;

  const leads = await jsonTable("student_leads");
  const open = leads.filter(
    (row) => row.entity_type !== "student" && row.lead_status !== "converted",
  );

  const load = new Map(telecallers.map((row) => [String(row.id), 0]));
  for (const lead of open) {
    const owner = String(lead.assigned_telecaller_id || "");
    if (load.has(owner)) load.set(owner, load.get(owner) + 1);
  }

  const waiting = open
    .filter((row) => !row.assigned_telecaller_id)
    .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));

  const telecallersById = new Map(telecallers.map((row) => [String(row.id), row]));

  let assigned = 0;
  for (const lead of waiting) {
    if(!lead.branch_id || (lead.branch_source==="default" && !lead.branch_confirmed_at)) continue;
    const candidateIds=[...load.keys()].filter(id=>telecallersById.get(id)?.branch_ids?.includes(String(lead.branch_id)));

    let target = null;
    let lowest = Infinity;
    for (const id of candidateIds) {
      const count = load.get(id) ?? 0;
      if (count < lowest) {
        lowest = count;
        target = id;
      }
    }
    if (!target) break;

    const updated = await saveCheckedAssignment(req, lead, { assigned_telecaller_id: target, status: "assigned" });
    if (!updated) continue;
    await whatsapp.syncConversationForLead(updated);
    load.set(target, lowest + 1);
    assigned += 1;

    const name = lead.first_name || lead.email || "A new lead";
    await notify(
      target,
      "New lead assigned",
      `${name} signed up and is waiting for your call.`,
      "info",
      "/queue",
    );
  }
  return assigned;
}

export async function coolStaleLeads(startedAt) {
  if (COLD_AFTER_DAYS <= 0) return 0;
  const leads = await jsonTable("student_leads");
  const cutoffHours = COLD_AFTER_DAYS * 24;
  let cooled = 0;

  for (const lead of leads) {
    if (lead.entity_type === "student" || lead.lead_status === "converted") continue;
    if (!lead.assigned_telecaller_id) continue;          // the unassigned sweep owns those
    if (lead.lead_status === "cold") continue;
    // A closed lead needs no call, and a lead with a next call planned is not forgotten.
    if (lead.closed_at || String(lead.next_follow_up_date || "").slice(0, 10) >= indiaDay()) continue;
    const since = lead.last_contact_date || lead.created_at;
    if (!since) continue;
    if (hoursBetween(startedAt, since) < cutoffHours) continue;

    await saveCheckedAssignment({user:{id:"system",role:"system"}},lead, {
      lead_status: "cold",
      lead_stage: "cold",
      cooled_at: startedAt,
      cooled_reason: `No contact logged for ${COLD_AFTER_DAYS} days.`,
    });
    const name = lead.first_name || lead.email || "A lead";
    await notify(
      lead.assigned_telecaller_id,
      "Lead went cold",
      `${name} has had no logged call for ${COLD_AFTER_DAYS} days and is now cold. Call them or hand it back.`,
      "warning",
      await callerDestination(lead.assigned_telecaller_id, lead.id), lead.id,
    );
    cooled += 1;
  }
  return cooled;
}

async function checkUnassignedLeads() {
  const startedAt = new Date().toISOString();
  try {
    alertStatus.assignedCount = TELECALLER_AUTO_ASSIGN
      ? await autoAssignTelecallers().catch((error) => {
          appLog.warn("[alerts] auto assign failed:", error.message);
          return 0;
        })
      : 0;
    const [leads, alerts, users] = await Promise.all([
      jsonTable("student_leads"),
      jsonTable(ALERT_TABLE),
      loadUsers(),
    ]);

    // Open leads only. A converted student is the counselor queue's problem, not this one.
    const open = leads.filter(
      (row) => row.entity_type !== "student" && row.lead_status !== "converted",
    );
    const unassigned = open.filter((row) => !row.assigned_telecaller_id && !row.assigned_counselor_id);
    const unassignedIds = new Set(unassigned.map((row) => String(row.id)));

    // Somebody picked these up. Forget them so they alert again if they are ever dropped.
    for (const alert of alerts) {
      if (!unassignedIds.has(String(alert.lead_id))) await jsonDelete(alert.id);
    }

    // A brand new signup deserves a few minutes before we shout about it.
    const ripe = unassigned.filter(
      (row) => !row.created_at || hoursBetween(startedAt, row.created_at) * 60 >= ALERT_GRACE_MINUTES,
    );

    const byLead = new Map(alerts.map((row) => [String(row.lead_id), row]));
    const due = ripe.filter((row) => {
      const alert = byLead.get(String(row.id));
      if (!alert) return true;
      return hoursBetween(startedAt, alert.last_alert_at) >= ALERT_REPEAT_HOURS;
    });

    alertStatus.unassignedCount = unassigned.length;
    alertStatus.notifiedCount = due.length;
    alertStatus.lastRunAt = startedAt;
    alertStatus.lastError = null;
    alertStatus.cooledCount = await coolStaleLeads(startedAt).catch((error) => {
      appLog.warn("[alerts] cold sweep failed:", error.message);
      return 0;
    });

    if (!due.length) return;

    for (const lead of due) {
      const existing = byLead.get(String(lead.id));
      await jsonUpsert(ALERT_TABLE, {
        id: existing?.id || `alert-${lead.id}`,
        lead_id: String(lead.id),
        first_alert_at: existing?.first_alert_at || startedAt,
        last_alert_at: startedAt,
        alert_count: (existing?.alert_count || 0) + 1,
      });
    }

    const oldest = ripe.reduce((worst, row) => {
      if (!row.created_at) return worst;
      if (!worst || row.created_at < worst) return row.created_at;
      return worst;
    }, null);
    const waitedHours = oldest ? Math.floor(hoursBetween(startedAt, oldest)) : 0;

    // One digest per admin, not one message per lead.
    const names = due
      .slice(0, 3)
      .map((row) => [row.first_name, row.last_name].filter(Boolean).join(" ") || row.email || "a new signup")
      .join(", ");
    const extra = due.length > 3 ? ` and ${due.length - 3} more` : "";
    const message =
      `${unassigned.length} lead${unassigned.length === 1 ? "" : "s"} have no telecaller or counselor. ` +
      `Waiting longest: ${waitedHours} hour${waitedHours === 1 ? "" : "s"}. New since the last check: ${names}${extra}.`;

    for (const admin of users.filter((row) => ADMIN_ROLES.includes(row.role))) {
      await notifyOnce(admin.id, "Leads waiting for assignment", message, "warning", "/admin/alerts");
    }
    appLog.log(`[alerts] ${due.length} unassigned lead(s) reported to admins`);
  } catch (error) {
    alertStatus.lastRunAt = startedAt;
    alertStatus.lastError = "Unassigned lead check failed";
    appLog.exception(error);
  }
}

export function startUnassignedWatcher() {
  // Preserve the independent cold-lead policy without scheduling reminder digests.
  const hours = Number(process.env.UNASSIGNED_ALERT_HOURS || 2);
  if (!(hours > 0) || COLD_AFTER_DAYS <= 0) return;
  const sweep = () => coolStaleLeads(new Date().toISOString()).catch(error =>
    reportFailure("job_failed",{job:"cold_leads"},error));
  setTimeout(sweep, 30000);
  setInterval(sweep, hours * 3600000);
}

// ---------------------------------------------------------------------------
// Branches
//
// CRM document: "Super Admin can create branch accounts directly and can also
// authorize selected Admins or Branch Heads to create branches within approved
// limits." Creation is therefore admin-and-above; branch heads read only.
// ---------------------------------------------------------------------------

/**
 * Team Status: Counselors, Telecallers, Branch Heads and Admins in one list.
 * Who may see whom is decided here, on the server, by the caller's branch scope: Super Admin sees
 * every branch; a scoped caller sees only people whose every branch is inside their own. The list
 * and the single-person request use the same rule, so nobody is listed that cannot be opened and
 * nobody can be opened by guessing an id.
 */
async function loadTeamContext() {
  const today = indiaNow().date;
  const [users, counselors, branches, attendance, leave, ever] = await Promise.all([
    loadUsers(),
    loadCounselors().catch(() => []),
    pool.query("SELECT id::text AS id, name FROM branches").then((r) => r.rows).catch(() => []),
    pool.query(
      `SELECT counselor_id::text AS counselor_id, date::text AS date, clock_in::text AS clock_in, clock_out::text AS clock_out, total_hours
         FROM counselor_attendance WHERE date >= ($1::date - 7) ORDER BY date DESC`,
      [today],
    ).then((r) => r.rows.map((row) => ({
      ...row,
      clock_in: row.clock_in ? String(row.clock_in).slice(0, 8) : null,
      clock_out: row.clock_out ? String(row.clock_out).slice(0, 8) : null,
      total_hours: row.total_hours == null ? null : Number(row.total_hours),
    }))).catch(() => []),
    pool.query(
      `SELECT counselor_id::text AS counselor_id, status, start_date::text AS start_date, end_date::text AS end_date, leave_type
         FROM counselor_leave_requests WHERE status = 'approved' AND start_date <= $1::date AND end_date >= $1::date`,
      [today],
    ).then((r) => r.rows).catch(() => []),
    pool.query("SELECT DISTINCT counselor_id::text AS counselor_id FROM counselor_attendance").then((r) => new Set(r.rows.map((row) => row.counselor_id))).catch(() => new Set()),
  ]);
  return { today, users, counselors, branches, attendance, leave, everClocked: ever };
}

router.get("/api/team-status", [session, requireRole(BRANCH_ADMIN_ROLES, "Admin"), branchScope], async (req, res) => {
  try {
    const ctx = await loadTeamContext();
    const employees = buildTeamList({ ...ctx, scope: req.scope });
    res.json({ today: ctx.today, employees, branches: [...new Map(employees.flatMap((e) => e.branches).map((b) => [b.id, b])).values()] });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/team-status/:id", [session, requireRole(BRANCH_ADMIN_ROLES, "Admin"), branchScope], async (req, res) => {
  try {
    const ctx = await loadTeamContext();
    const wanted = String(req.params.id);
    const employee = buildEmployees(ctx).find((e) => e.id === wanted || e.aliases.includes(wanted));
    if (!employee) return res.status(404).json({ error: "That employee could not be found.", code: "NOT_FOUND" });
    if (!employeeVisible(req.scope, employee)) {
      return res.status(403).json({ error: "That employee is outside the branches you manage.", code: "OUT_OF_SCOPE" });
    }
    const mine = new Set(employee.aliases);
    const history = ctx.attendance.filter((row) => mine.has(String(row.counselor_id))).slice(0, 7);
    const working = workingStatus(employee, ctx);
    // Workload counts only leads the caller may see (loadState applies the same branch scope).
    let workload = null;
    if (employee.role === "counselor" || employee.role === "telecaller") {
      const state = await loadState(req.scope.allBranches ? null : req.scope);
      const own = state.leads.filter((lead) => (employee.role === "counselor"
        ? mine.has(String(lead.assigned_counselor_id || ""))
        : mine.has(String(lead.assigned_telecaller_id || ""))));
      const converted = (lead) => lead.entity_type === "student" || lead.lead_status === "converted";
      workload = { openLeads: own.filter((lead) => !converted(lead)).length, students: own.filter(converted).length };
    }
    res.json({ employee: teamRow(employee, ctx), profile: { phone: employee.phone }, working, history, workload });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.get("/api/branches", [session, requireRole(STAFF_ROLES, "Staff"), branchScope], async (req, res) => {
  try {
    res.json({ branches: await listBranches(req.scope), adminScopeEnforced: adminScopeEnforced() });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/** What code would this branch get? Lets the form preview it before saving. */
router.get("/api/branches/suggest-code", auth, async (req, res) => {
  res.json({
    code: suggestBranchCode({
      name: req.query.name,
      city: req.query.city,
      area: req.query.area,
    }),
  });
});

router.post("/api/branches", superAdminAuth, async (req, res) => {
  try {
    // ACCESS-03B: creating a branch is a company-wide act, not available to a branch-limited caller.
    if (req.user.role !== ROLES.SUPER_ADMIN) return res.status(403).json({ error: "Creating a branch needs a Super Admin.", code: "NEEDS_HIGHER_AUTHORITY" });
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "A branch needs a name." });

    const city = String(req.body.city || "").trim();
    const area = String(req.body.area || "").trim();
    // A code someone typed is kept exactly as typed or refused with the reason. Only a code the server
    // picks itself may be adjusted to stay unique.
    const typed = String(req.body.code ?? "").trim().toUpperCase();
    if (typed && !/^[A-Z0-9](?:[A-Z0-9-]{0,10}[A-Z0-9])?$/.test(typed))
      return res.status(400).json({ error: "A branch code can use letters, numbers and hyphens, up to 12 characters." });
    if (typed && (await pool.query("SELECT 1 FROM branches WHERE upper(code) = $1", [typed])).rowCount)
      return res.status(409).json({ error: `Branch code ${typed} is already used. Choose a different code.`, code: "BRANCH_CODE_USED" });
    const code = typed || await allocateBranchCode({ name, city, area });

    const { rows } = await pool.query(
      `INSERT INTO branches (name, code, city, state, area, address, phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [name, code, city || null, String(req.body.state || "").trim() || null,
       area || null, String(req.body.address || "").trim() || null,
       String(req.body.phone || "").trim() || null],
    );

    await audit(req, "branch.create", "branches", rows[0].id, { name, code });
    res.json({ branch: rows[0] });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/** Who and what still belongs to a branch: active staff accounts, open leads and students. */
async function branchRemaining(branchId) {
  const [staff, leads] = await Promise.all([
    pool.query(
      `SELECT count(*)::int AS n FROM user_roles r
        WHERE r.is_active AND r.role = ANY($2::text[])
          AND (r.branch_id = $1::uuid OR EXISTS (SELECT 1 FROM user_branches ub WHERE ub.user_id = r.user_id AND ub.branch_id = $1::uuid))`,
      [branchId, ["admin", "branch_head", "counselor", "telecaller", "accountant"]],
    ),
    loadWorkLeads({ allBranches: false, branchIds: [branchId] }),
  ]);
  const open = leads.filter(isOpenLeadRecord).length;
  return { staff: staff.rows[0].n, leads: open, students: leads.length - open };
}

router.patch("/api/branches/:id", [session, requireRole(ADMIN_ROLES, "Admin"), branchScope], async (req, res) => {
  try {
    // ACCESS-03B: only a branch the caller manages.
    if (!branchInScope(req.scope, req.params.id)) return res.status(403).json({ error: "That branch is outside the branches you manage.", code: "OUT_OF_SCOPE" });
    // Closing or reopening a branch is a company-wide act: Super Admin only, and never while people or work remain.
    if (req.body.is_active !== undefined) {
      if (typeof req.body.is_active !== "boolean") return res.status(400).json({ error: "Choose whether the branch is open or closed." });
      const current = (await pool.query("SELECT is_active FROM branches WHERE id=$1", [req.params.id])).rows[0];
      if (current && current.is_active !== req.body.is_active && req.user.role !== "super_admin")
        return res.status(403).json({ error: "Only a Super Admin can close or reopen a branch.", code: "NEEDS_HIGHER_AUTHORITY" });
    }
    if(req.body.is_active===false && (await pool.query("SELECT is_head_office FROM branches WHERE id=$1",[req.params.id])).rows[0]?.is_head_office)
      return res.status(409).json({error:"Mark another Head Office before deactivating this branch."});
    if (req.body.is_active === false) {
      const remaining = await branchRemaining(req.params.id);
      if (remaining.staff || remaining.leads || remaining.students) {
        const say = (n, one, many) => `${n} ${n === 1 ? one : many}`;
        return res.status(409).json({
          error: `This branch still has ${say(remaining.staff, "active staff member", "active staff")}, ${say(remaining.leads, "open lead", "open leads")} and ${say(remaining.students, "student", "students")}. Move them to another branch before closing it.`,
          code: "BRANCH_NOT_EMPTY",
          remaining,
        });
      }
    }
    const fields = [];
    const params = [req.params.id];
    for (const key of ["name", "city", "state", "area", "address", "phone", "is_active"]) {
      if (req.body[key] === undefined) continue;
      params.push(req.body[key]);
      fields.push(`${key} = $${params.length}`);
    }
    if (!fields.length) return res.status(400).json({ error: "Nothing to update." });

    const { rows } = await pool.query(
      `UPDATE branches SET ${fields.join(", ")} WHERE id = $1 RETURNING *`,
      params,
    );
    if (!rows[0]) return res.status(404).json({ error: "Branch not found." });

    await audit(req, "branch.update", "branches", req.params.id, req.body);
    res.json({ branch: rows[0] });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/** Move a person between branches, or give a branch head a second branch. */
router.put("/api/users/:id/branches", [session, requireRole(ADMIN_ROLES, "Admin"), branchScope], async (req, res) => {
  try {
    const { branchIds, expectedBranchIds, expectedRole } = req.body;
    const reason = typeof req.body.reason === "string" ? req.body.reason.trim() : "";
    if (!Array.isArray(branchIds)) return res.status(400).json({ error: "Select branches." });
    const action = "staff.branches.change";
    const target = await authorizeAccountAction(req, res, action, { branchIds });
    if (!target) return;
    if (![...BRANCH_SCOPED_ROLES, "admin"].includes(target.role))
      return res.status(403).json({ error: "Only branch staff can have memberships." });
    if (!branchIds.length || !branchIds.every(id => typeof id === "string" && isUuid(id)) ||
        new Set(branchIds.map(id => id.toLowerCase())).size !== branchIds.length)
      return res.status(400).json({ error: "Choose one or more distinct branches." });
    if (!reason || reason.length > 500 || !Array.isArray(expectedBranchIds) || !expectedRole)
      return res.status(400).json({ error: "Refresh the account and provide a reason (1–500 characters)." });

    let detail;
    await setAccountBranches(pool, {
      userId: target.id, branchIds, assignedBy: req.user.id,
      async beforeChange(client) {
        // The account writer holds the role row lock until the audit commits.
        const current = await loadAccountTarget(client, target.id);
        const policy = decideAccountAction({ actor: { ...req.user, scope: req.scope }, action, target: current, requested: { branchIds } });
        if (!policy.ok) throw new AccountWriteError(policy.status, policy.error);
        const prior = current.branchIds;
        const same = (a, b) => a[0] === b[0] && a.length === b.length && a.every(id => b.includes(id));
        if (current.role !== expectedRole || !same(prior, expectedBranchIds))
          throw new AccountWriteError(409, "Membership or role changed. Refresh and review the current branches.");
        if (same(prior, branchIds)) throw new AccountWriteError(409, "No membership change.");
        const { rows } = await client.query("SELECT id, name, is_active FROM branches WHERE id=ANY($1::uuid[]) FOR SHARE", [[...prior, ...branchIds]]);
        const byId = new Map(rows.map(row => [row.id, row]));
        if (branchIds.some(id => !byId.get(id)?.is_active))
          throw new AccountWriteError(400, "Choose active branches only.");
        const names = ids => ids.map(id => byId.get(id)?.name || id);
        detail = { role: current.role, email: current.email, reason, previousBranchIds: prior, branchIds,
          previousBranches: names(prior), branches: names(branchIds), primaryBranchId: branchIds[0],
          adminScopeEnforced: adminScopeEnforced() };
      },
      afterChange: client => auditOn(client, req, "user.branches", "auth_users", target.id, detail),
    });
    res.json({ ok: true, branchIds });
  } catch (error) {
    if (error instanceof AccountWriteError) return res.status(error.status).json({ error: error.message });
    failRequest(res, 500, "request", error);
  }
});

/** Move a lead to another branch. Both the blob row and the table row. */
router.post("/api/leads/:id/branch", [session, requireRole(BRANCH_ADMIN_ROLES,"Branch management"), branchScope], safely(async(req,res)=>{
  if(!req.scope.allBranches && !req.scope.branchIds?.length) return res.status(403).json({error:"Branch coverage required."});
  const result=await withTransaction(db=>moveRecord(db,req));
  res.status(result.status||200).json(result);
}));

/**
 * The accountant's slice of the world.
 *
 * CRM document, section 7: the Accountant handles payroll, salaries,
 * reimbursements, commissions, invoices and payout tracking "across assigned
 * branches". They are deliberately NOT given /api/state — an accountant has no
 * business reading the whole lead pipeline, and hiding it in the menu while
 * leaving the endpoint open would not be a restriction at all.
 *
 * Same response shape as /api/state so the screens need no special casing;
 * everything outside finance and HR comes back empty.
 */
router.get("/api/hr/state", [session, requireRole([ROLES.ACCOUNTANT, ...ADMIN_ROLES], "Finance"), branchScope], async (req, res) => {
  if (!hrEnabled()) return hrOff(res);
  try {
    const [leave, attendance, salary, counselors, users] = await Promise.all([
      scopedRows("counselor_leave_requests", "applied_on DESC", req.scope, LEAVE_DAYS),
      scopedRows("counselor_attendance", "date DESC", req.scope),
      scopedRows("counselor_salary_records", "year DESC, month DESC", req.scope),
      loadCounselors(),
      loadUsers(),
    ]);

    const allowed = new Set((req.scope.branchIds || []).map(String));
    const inScope = (row) => req.scope.allBranches || allowed.has(String(row.branch_id || ""));
    // A user belongs to the caller's world if any of their branches overlaps.
    // An accountant restricted to one branch must not see the staff directory
    // of the others, not even names and emails.
    const userInScope = (row) => {
      if (req.scope.allBranches) return true;
      const theirs = (row.branch_ids || []).map(String);
      if (!theirs.length) return false;
      return theirs.some((id) => allowed.has(id));
    };

    res.json({
      users: users
        .filter((row) => ["counselor", "telecaller", "branch_head"].includes(row.role))
        .filter(userInScope),
      counselors: counselors.filter(inScope),
      telecallers: [],
      leads: [],
      documents: [],
      applications: [],
      shortlists: [],
      conversations: [],
      messages: [],
      leave: leave.rows,
      attendance: attendance.rows,
      salary: [],
      notifications: [],
      universities: [],
      checklists: [],
    });
  } catch (error) {
    if (databaseBusy(error)) return busyResponse(res);
    failRequest(res, 500, "request", error);
  }
});

// ---------------------------------------------------------------------------
// Partners — Agents and Freelancers
//
// One entity, two types. Created by an admin; the LOGIN is attached only by a
// Super Admin, matching the client's rule: "agents/freelancers will be very
// limited, that too upon activation from super admin only."
// ---------------------------------------------------------------------------

router.get("/api/partners", auth, async (req, res) => {
  try {
    res.json({ partners: await listPartners(req.scope) });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.post("/api/partners", auth, async (req, res) => {
  try {
    const fullName = String(req.body.fullName || "").trim();
    if (!fullName) return res.status(400).json({ error: "A partner needs a name." });

    const type = String(req.body.type || "agent");
    if (!["agent", "freelancer"].includes(type)) return res.status(400).json({ error: "Type must be agent or freelancer." });

    const branchId = req.body.branchId || (req.scope.allBranches ? null : req.scope.branchId);
    if (branchId && !(await branchExists(branchId))) return res.status(400).json({ error: "Unknown branch." });
    if (!req.scope.allBranches && !req.scope.branchIds.includes(String(branchId || ""))) {
      return res.status(403).json({ error: "You can only add partners to your own branches." });
    }

    const code = await allocateReferralCode(fullName);
    const { rows } = await pool.query(
      `INSERT INTO partners
         (type, referral_code, full_name, business_name, email, phone, branch_id,
          commission_rate, commission_basis, onboarded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        type, code, fullName,
        String(req.body.businessName || "").trim() || null,
        String(req.body.email || "").trim().toLowerCase() || null,
        String(req.body.phone || "").trim() || null,
        branchId,
        Number(req.body.commissionRate) || 0,
        String(req.body.commissionBasis || "per_enrollment"),
        req.user.id,
      ],
    );
    await audit(req, "partner.create", "partners", rows[0].id, { fullName, type, code });
    res.json({ partner: rows[0] });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

router.patch("/api/partners/:id", auth, async (req, res) => {
  try {
    if (!(await allow(res, checkRowInScope(pool, req.scope, "partners", req.params.id)))) return;
    const fields = [];
    const params = [req.params.id];
    const map = {
      fullName: "full_name", businessName: "business_name", email: "email", phone: "phone",
      commissionRate: "commission_rate", commissionBasis: "commission_basis",
      isActive: "is_active", verificationStatus: "verification_status",
    };
    for (const [key, column] of Object.entries(map)) {
      if (req.body[key] === undefined) continue;
      params.push(req.body[key]);
      fields.push(`${column} = $${params.length}`);
    }
    if (!fields.length) return res.status(400).json({ error: "Nothing to update." });

    const savePartner = async db => {
      const updated = await db.query(`UPDATE partners SET ${fields.join(", ")} WHERE id = $1 RETURNING *`, params);
      const partner = updated.rows[0];
      if (partner?.user_id && ("email" in req.body || "phone" in req.body)) {
        await db.query("UPDATE auth_users SET email=coalesce($2,email),normalized_phone=$3 WHERE id=$1",
          [partner.user_id,partner.email||null,partner.phone||null]);
      }
      return updated;
    };
    const { rows } = "email" in req.body || "phone" in req.body ? await withTransaction(savePartner) : await savePartner(pool);
    if (!rows[0]) return res.status(404).json({ error: "Partner not found." });
    await audit(req, "partner.update", "partners", req.params.id, req.body);
    res.json({ partner: rows[0] });
  } catch (error) {
    if (error.code==="23505") return res.status(409).json({error:"Email or mobile already registered."});
    failRequest(res, 500, "request", error);
  }
});

/**
 * Super Admin only: permanently delete a lead/student, an employee, or a partner.
 * The caller must send confirm: "DELETE". Everything removed is snapshotted into audit_log first,
 * and the delete refuses (409) rather than orphaning commissions, owned leads or referral history.
 */
router.post("/api/admin/delete/:kind/:id", superAdminAuth, async (req, res) => {
  const { kind, id } = req.params;
  if (!DELETE_KINDS.includes(kind)) return res.status(400).json({ error: "Unknown kind of record." });
  if (String(req.body?.confirm || "") !== "DELETE") {
    return res.status(400).json({ error: 'Type DELETE to confirm. Nothing was deleted.' });
  }
  try {
    // The audit row goes in through the delete's own transaction: audit_log holds the only copy of
    // what was removed, so if the entry cannot be written the delete rolls back instead of standing
    // unrecoverably. Nothing here is soft-deleted.
    const result = await runDelete(pool, kind, String(id), {
      actorId: req.user.id,
      writeAudit: (db, outcome) =>
        auditOn(db, req, `${kind}.delete`, kind, id, {
          snapshot: outcome.snapshot,
          removed: outcome.removed,
          reason: String(req.body?.reason || "").slice(0, 300),
        }),
    });
    res.json({ ok: true, removed: result.removed });
  } catch (error) {
    if (error instanceof DeleteRefused) return res.status(error.status).json({ error: error.message });
    appLog.error("delete failed", kind, error);
    res.status(500).json({ error: "Could not delete. Nothing was changed." });
  }
});

/**
 * Attach or revoke a partner's login. SUPER ADMIN ONLY.
 *
 * This is the gate the client asked for. It is also the moment an external
 * person gains access to data, so it is audited and nothing else in the system
 * can do it.
 */
router.put("/api/partners/:id/login", superAdminAuth, async (req, res) => {
  try {
    const { rows: found } = await pool.query("SELECT * FROM partners WHERE id = $1", [req.params.id]);
    const partner = found[0];
    if (!partner) return res.status(404).json({ error: "Partner not found." });

    if (req.body.enabled === false) {
      await pool.query("UPDATE partners SET login_enabled = FALSE WHERE id = $1", [partner.id]);
      await audit(req, "partner.login.revoke", "partners", partner.id, {});
      return res.json({ ok: true, loginEnabled: false });
    }

    const email = String(req.body.email || partner.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!email) return res.status(400).json({ error: "An email is required to create the login." });
    if ((!partner.user_id || password) && !strongPassword(password,email)) {
      return res.status(400).json({ error: "Set a password of at least 8 characters, different from the email and not all digits." });
    }

    if (partner.user_id && email!==String(partner.email||"").trim().toLowerCase())
      return res.status(400).json({error:"Change the account email through the partner profile first."});
    let userId = partner.user_id;
    if (!userId) {
      const existing = await pool.query("SELECT id FROM auth_users WHERE lower(email) = $1", [email]);
      if (existing.rows[0]) return res.status(400).json({ error: "An account with this email already exists." });
      userId = `partner-${crypto.randomUUID()}`;
      await createAccount(pool, {
        id: userId,
        email,
        passwordHash: hashPassword(password),
        metadata: { first_name: partner.full_name, last_name: "", phone: partner.phone },
        role: "partner",
        branchIds: partner.branch_id ? [partner.branch_id] : [],
      });
    } else if (strongPassword(password,email)) {
      await pool.query("UPDATE auth_users SET password = $2 WHERE id = $1", [userId, hashPassword(password)]);
    }

    await pool.query(
      `UPDATE partners
          SET user_id = $2, email = $3, login_enabled = TRUE,
              activated_by = $4, activated_at = now(),
              verification_status = CASE WHEN verification_status = 'pending' THEN 'verified' ELSE verification_status END,
              can_view_student_status = COALESCE($5, can_view_student_status)
        WHERE id = $1`,
      [partner.id, userId, email, req.user.id,
       req.body.canViewStudentStatus === undefined ? null : Boolean(req.body.canViewStudentStatus)],
    );
    await audit(req, "partner.login.activate", "partners", partner.id, { email });
    res.json({ ok: true, loginEnabled: true, userId });
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/**
 * Resolve a referral code without signing in.
 *
 * Used by the /r/<CODE> link and by the code box in the student chat, so the
 * student can be shown "Referred by Rajesh Kumar — is that right?" before the
 * code is committed. Confirming the name at entry is the cheapest moment to
 * catch a typo, and a mistyped code is a commission dispute later.
 */
router.get("/api/referral/:code", async (req, res) => {
  const partner = await partnerByCode(req.params.code);
  if (!partner) return res.status(404).json({ error: "That referral code was not recognised." });
  res.json({ valid: true, partner: { name: partner.business_name || partner.full_name, type: partner.type } });
});

/**
 * Re-attribute referrals whose sign-up attribution never landed.
 *
 * A sign-up keeps the code it was given on the lead and attributes it after the commit, so an
 * infrastructure failure at that moment leaves the code marked but unattributed. This walks those
 * leads and tries again. Super Admin only: it moves leads between branches and decides who is paid.
 */
router.post("/api/referrals/recover", superAdminAuth, safely(async (req, res) => {
  const report = await recoverPendingReferrals({ limit: Number(req.body?.limit) || 200 });
  await audit(req, "referral.recover", "student_leads", null, report);
  res.json(report);
}));

/** Attach a referral code to an existing lead. Admin-side correction path. */
router.post("/api/leads/:id/referral", auth, async (req, res) => {
  try {
    if (!(await allow(res, checkLeadInScope(pool, req.scope, req.params.id)))) return;
    const result = await attachReferral(req.params.id, req.body.code, { source: "manual" });
    await audit(req, "lead.referral", "student_leads", req.params.id, result);
    if (!result.ok) return res.status(400).json({ error: result.reason || "Referral not accepted.", outcome: result.outcome });
    res.json(result);
  } catch (error) {
    failRequest(res, 500, "request", error);
  }
});

/**
 * Exposed so the communications module (CRM 2.7) sends through the same
 * WhatsApp credentials and the same in-app notifier as the rest of the
 * platform, rather than standing up a second client with its own config.
 */
/**
 * One-time data fix for the open-lead rule (Dec 2026, see counselorHoldsOpenLead). Every lead record that
 * is NOT converted (judged on the merged lead, as loadWorkLeads) and still has assigned_counselor_id set
 * gets that person's login id as assigned_telecaller_id, assigned_counselor_id null, and no
 * converted_by_telecaller_id. Both stores are updated. Idempotent: a second run finds nothing.
 * With apply=false it only reports. The one-time script that ran it was removed (see git history).
 */
export async function fixCounselorHeldOpenLeads({ apply = false } = {}) {
  const merged = await loadWorkLeads();
  const [sqlRows, jsonRows] = await Promise.all([
    pool
      .query("SELECT id, user_id, first_name, last_name, entity_type, lead_status, assigned_counselor_id, assigned_telecaller_id FROM student_leads")
      .then((result) => result.rows)
      .catch(() => []),
    jsonTable("student_leads"),
  ]);
  const wholeOf = (row) => findInWorkLeads(merged, row.id) || (row.user_id ? findInWorkLeads(merged, row.user_id) : null) || row;
  const isOpen = (row) => isOpenLeadRecord(row) && isOpenLeadRecord(wholeOf(row));
  const changes = [];
  for (const [store, rows] of [["sql", sqlRows], ["json", jsonRows]]) {
    for (const row of rows) {
      const strayConvertedBy = store === "json" && Boolean(row.converted_by_telecaller_id);
      if (!(row.assigned_counselor_id || strayConvertedBy) || !isOpen(row)) continue;
      const login = row.assigned_counselor_id ? await counselorLoginId(row.assigned_counselor_id) : null;
      const telecallerBefore = row.assigned_telecaller_id ? String(row.assigned_telecaller_id) : null;
      changes.push({
        id: String(row.id),
        store,
        name: [row.first_name, row.last_name].filter(Boolean).join(" ") || null,
        counselorBefore: row.assigned_counselor_id ? String(row.assigned_counselor_id) : null,
        telecallerBefore,
        telecallerAfter: login || telecallerBefore,
        clearedConvertedBy: strayConvertedBy,
      });
      if (!apply) continue;
      if (store === "sql") {
        await pool.query(
          "UPDATE student_leads SET assigned_telecaller_id = $2, assigned_counselor_id = NULL, assigned_counselor_at = NULL WHERE id = $1",
          [row.id, isUuid(login) ? login : null],
        );
        continue;
      }
      const owner = login ? { assigned_telecaller_id: login, assigned_counselor_id: null, assigned_counselor_at: null } : {};
      // jsonb `-` drops converted_by_telecaller_id; the merge then writes the owner fields.
      await pool.query(
        "UPDATE app_records SET data = (data - 'converted_by_telecaller_id') || $2::jsonb, updated_at = now() WHERE table_name = 'student_leads' AND id = $1",
        [String(row.id), JSON.stringify(owner)],
      );
    }
  }
  return changes;
}

export { whatsapp, notify };

export default router;
