/**
 * Counselor API.
 *
 * Ported from flymaster-counselor-portal/server/index.mjs, which ran as its own
 * Express service, against the same database, with its own JWT secret and an
 * auth middleware that verified the token but checked no role at all — any valid
 * counselor-realm token reached every counselor route.
 *
 * Here every route runs on the shared counselorAuth stack (session -> role gate
 * -> branch scope), and routes are namespaced under /api/counselor/* so they no
 * longer shadow the shared endpoints in core.mjs.
 */
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "crypto";

/**
 * The key to use in the SQL tables whose counselor_id column is a UUID. A person created as a telecaller
 * (or other staff) and later made a counselor keeps a login id of the form "user-<uuid>", which those
 * columns reject: every query with it failed and the whole counselor portal stopped loading. A real UUID
 * is used as is; anything else maps to a fixed UUID derived from it, so the same person always gets the
 * same key.
 */
export function sqlCounselorKey(id) {
  const value = String(id || "");
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return value;
  const h = createHash("sha1").update(`counselor:${value}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
import { readFileSync, existsSync } from "fs";
import path from "path";
import { sendVerificationEmail } from "../lib/email.mjs";
import { syncConversationFromLead } from "../lib/whatsappStore.mjs";
import { pool, jsonTable, jsonUpsert } from "../lib/db.mjs";
import { createAccount } from "../lib/accountWrites.mjs";
import { counselorHrEnabled, hrOff } from "../lib/hrSwitch.mjs";
import { documentAppliesToStudent, staffOnlyDocumentTypes, studentForTargeting } from "../lib/documentTargeting.mjs";
import { staffOnlyForStudentRef } from "../lib/staffOnlyDocuments.mjs";
import {
  applyApplicationStatus, applicationIdFor, buildApplicationEvent, findExistingOpenApplication, shortlistApplicationPatch,
} from "../lib/applicationWorkflow.mjs";
import { commonCountryDocumentsFor, countryDocumentsEnabled } from "../lib/countryDocumentApproval.mjs";
import {
  ROOT as root,
  IS_PRODUCTION,
  JWT_SECRET,
  COUNSELOR_SIGNUP_CODE,
  EMAIL_VERIFICATION_EXPIRY_MINUTES,
} from "../lib/env.mjs";
import { ROLES, issueSession, session, requireRole, branchScope, audit, counselorAuth } from "../lib/auth.mjs";

async function roleForAuthUser(userId) {
  const result = await pool.query("SELECT role FROM user_roles WHERE user_id = $1", [String(userId)]);
  return result.rows[0]?.role || "student";
}





function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name || "",
    lastName: row.last_name || "",
    phone: row.phone || "",
  };
}

const SHARED_STUDENT_COUNSELOR_ID = "local-counselor-1";

function mergeById(...lists) {
  const map = new Map();
  for (const list of lists) {
    for (const row of list || []) {
      if (row?.id == null) continue;
      const key = String(row.id);
      const current = map.get(key);
      if (!current) {
        map.set(key, row);
        continue;
      }
      const currentUpdated = Date.parse(String(current.updated_at || current.created_at || "")) || 0;
      const nextUpdated = Date.parse(String(row.updated_at || row.created_at || "")) || 0;
      map.set(key, nextUpdated >= currentUpdated ? row : current);
    }
  }
  return [...map.values()];
}

function emailLocalKey(value) {
  return String(value || "").trim().toLowerCase().split("@")[0].replace(/[^a-z0-9]/g, "");
}

function isLeadConverted(row) {
  if (!row) return false;
  return row.lead_status === "converted" || row.lead_stage === "converted";
}

function pickPortalUserId(current, row) {
  if (isPortalStudent(row) && row.user_id) return String(row.user_id);
  if (isPortalStudent(current) && current.user_id) return String(current.user_id);
  if (row.entity_type === "student" && row.user_id) return String(row.user_id);
  if (current.entity_type === "student" && current.user_id) return String(current.user_id);
  return current.user_id || row.user_id;
}

function mergeStudents(...lists) {
  const byUser = new Map();
  const byEmail = new Map();
  const byEmailKey = new Map();
  // WhatsApp-only students have no portal account and no email. They used to be dropped
  // here, so a counselor was assigned a student and never saw them in their list.
  const byId = new Map();

  const attach = (row) => {
    const uid = row.user_id ? String(row.user_id) : "";
    const email = String(row.email || "").trim().toLowerCase();
    const key = emailLocalKey(email);
    const current = (uid && byUser.get(uid))
      || (email && byEmail.get(email))
      || (!uid && !email && row.id ? byId.get(String(row.id)) : null)
      || null;
    const converted = isLeadConverted(row) || isLeadConverted(current);
    const convertedRow = isLeadConverted(current) ? current : isLeadConverted(row) ? row : null;
    const merged = current
      ? {
          ...row,
          ...current,
          id: current.id || row.id,
          user_id: pickPortalUserId(current, row),
          first_name: current.first_name || row.first_name,
          last_name: current.last_name || row.last_name,
          email: current.email || row.email,
          phone: current.phone || row.phone,
          preferred_countries: (Array.isArray(current.preferred_countries) && current.preferred_countries.length)
            ? current.preferred_countries
            : (Array.isArray(row.preferred_countries) && row.preferred_countries.length ? row.preferred_countries : []),
          assigned_counselor_id: current.assigned_counselor_id || row.assigned_counselor_id,
          entity_type: converted || current.entity_type === "student" || row.entity_type === "student" ? "student" : "lead",
          lead_status: converted ? "converted" : (current.lead_status || row.lead_status),
          lead_stage: converted ? "converted" : (current.lead_stage || row.lead_stage),
          conversion_date: convertedRow?.conversion_date || current.conversion_date || row.conversion_date,
          lead_source: current.lead_source === "student_site" || row.lead_source === "student_site"
            ? "student_site"
            : (current.lead_source || row.lead_source),
          created_at: current.created_at || row.created_at,
        }
      : row;
    if (merged.user_id) byUser.set(String(merged.user_id), merged);
    if (!merged.user_id && !String(merged.email || "").trim() && merged.id) byId.set(String(merged.id), merged);
    const nextEmail = String(merged.email || "").trim().toLowerCase();
    if (nextEmail) byEmail.set(nextEmail, merged);
    const nextKey = emailLocalKey(nextEmail);
  };

  for (const list of lists) {
    for (const row of list || []) attach(row);
  }

  const seen = new Set();
  const out = [];
  for (const row of [...byUser.values(), ...byEmail.values(), ...byId.values()]) {
    const key = row.user_id ? `u:${row.user_id}` : (String(row.email || "").trim() ? `e:${String(row.email).trim().toLowerCase()}` : `i:${row.id}`);
    if (!key.endsWith(":") && seen.has(key)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function sortByCreated(rows) {
  return [...(rows || [])].sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
}

function sortNotifications(rows) {
  return [...(rows || [])].sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
}

function asNotification(row, fallbackUserId = "") {
  const type = row.type || row.notification_type || "info";
  const title = String(row.title || "Notification");
  let actionUrl = row.action_url || "";
  if (!actionUrl) {
    const lower = title.toLowerCase();
    if (type === "chat" || lower.includes("message")) actionUrl = "/counselor/chat";
    else if (lower.includes("document")) actionUrl = "/counselor/documents";
    else if (lower.includes("lead")) actionUrl = "/counselor/leads";
    else if (lower.includes("student")) actionUrl = "/counselor/students";
  }
  return {
    id: String(row.id),
    user_id: String(row.user_id || fallbackUserId),
    title,
    message: row.message || row.body || "",
    is_read: Boolean(row.is_read),
    created_at: row.created_at || new Date().toISOString(),
    type,
    category: row.category || (type === "chat" ? "chat" : row.notification_type ? "document" : "general"),
    action_url: actionUrl,
  };
}

async function notifyCounselor(userId, title, message, type = "info", actionUrl = "", category = "general") {
  if (!userId) return;
  const now = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(),
    user_id: String(userId),
    title,
    message,
    type,
    category,
    action_url: actionUrl,
    created_at: now,
    is_read: false,
  };
  await jsonUpsert("notifications", row);
  if (isUuid(userId)) {
    await pool.query(
      "INSERT INTO notifications (id, user_id, title, message, is_read, created_at) VALUES ($1,$2,$3,$4,false,$5) ON CONFLICT (id) DO NOTHING",
      [row.id, userId, title, message, now],
    ).catch(() => {});
  }
}

async function syncChatNotifications(counselorId, conversations, messages, leads) {
  const existing = await jsonTable("notifications").catch(() => []);
  const seenMessageIds = new Set(
    existing
      .filter((row) => String(row.user_id) === String(counselorId) && row.source_message_id)
      .map((row) => String(row.source_message_id)),
  );

  for (const msg of messages || []) {
    if (String(msg.receiver_id) !== String(counselorId)) continue;
    if (msg.is_read) continue;
    if (seenMessageIds.has(String(msg.id))) continue;

    const conv = (conversations || []).find((row) => String(row.id) === String(msg.conversation_id));
    const studentId = conv?.student_id ? String(conv.student_id) : "";
    const lead = (leads || []).find((row) => String(row.user_id) === studentId);
    const studentName = [lead?.first_name, lead?.last_name].filter(Boolean).join(" ").trim() || lead?.email || "A student";
    const preview = String(msg.message || "").trim();
    const shortPreview = preview.length > 140 ? `${preview.slice(0, 137)}...` : preview;
    const now = msg.created_at || new Date().toISOString();
    const notifId = `chat_${msg.id}`;

    await jsonUpsert("notifications", {
      id: notifId,
      user_id: String(counselorId),
      title: `New message from ${studentName}`,
      message: shortPreview || "Open Student Chat to read the message.",
      type: "chat",
      category: "chat",
      source_message_id: String(msg.id),
      action_url: studentId ? `/counselor/chat?student=${studentId}` : "/counselor/chat",
      created_at: now,
      is_read: false,
    });
    if (isUuid(counselorId)) {
      await pool.query(
        "INSERT INTO notifications (id, user_id, title, message, is_read, created_at) VALUES ($1,$2,$3,$4,false,$5) ON CONFLICT (id) DO NOTHING",
        [notifId, counselorId, `New message from ${studentName}`, shortPreview || "Open Student Chat to read the message.", now],
      ).catch(() => {});
    }
    seenMessageIds.add(String(msg.id));
  }
}

async function markNotificationReadForUser(userId, notificationId) {
  await pool.query("UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2", [notificationId, userId]).catch(() => {});
  const notes = await jsonTable("notifications").catch(() => []);
  const found = notes.find((row) => String(row.id) === String(notificationId));
  if (found) await jsonUpsert("notifications", { ...found, is_read: true });
  const docNotes = await jsonTable("document_notifications").catch(() => []);
  const docFound = docNotes.find((row) => String(row.id) === String(notificationId));
  if (docFound) await jsonUpsert("document_notifications", { ...docFound, is_read: true });
}

/**
 * The students an admin has actually assigned to this counselor (by any of
 * the counselor's own ids). Everything a counselor can see or change is
 * limited to these. The old shared placeholder id ("local-counselor-1",
 * meaning "any counselor") no longer grants access — such students wait in
 * the admin's assignment list.
 */
export async function myAssignedLeads(counselorId, scope = null) {
  const own = await resolveCounselorAliases(counselorId);
  const [sqlLeads, jsonLeads] = await Promise.all([
    pool.query("SELECT * FROM student_leads").catch(() => ({ rows: [] })),
    jsonTable("student_leads", { scope }).catch(() => []),
  ]);
  // Assignment alone is not enough (Stream 1, M1.2): when the caller's scope is given, the lead must
  // also sit in a branch they belong to NOW, so a stale assignment cannot reach another branch. A
  // lead with no branch stays out of every branch-limited view.
  const limited = Boolean(scope) && !scope.allBranches;
  const allowedBranches = new Set((scope?.branchIds || []).map(String));
  const inScope = (row) => !limited || allowedBranches.has(String(row.branch_id || ""));
  // A counsellor can also be given telecaller work on a lead (admin picks
  // them in the telecaller list), so a lead is theirs either way.
  const mine = (row) => (own.has(String(row.assigned_counselor_id || ""))
    || own.has(String(row.assigned_telecaller_id || "")))
    && inScope(row);
  const leads = mergeStudents(
    sqlLeads.rows.filter(mine).map((row) => asLead(row, counselorId, own)),
    jsonLeads.filter(mine).map((row) => asLead(row, counselorId, own)),
  );
  const leadIds = new Set();
  const userIds = new Set();
  const emails = new Set();
  for (const lead of leads) {
    if (lead.id) leadIds.add(String(lead.id));
    if (lead.user_id) userIds.add(String(lead.user_id));
    if (lead.email) emails.add(String(lead.email).trim().toLowerCase());
  }
  // A student's documents/applications are keyed by their portal user id;
  // older rows sometimes used the lead id.
  const studentKeys = new Set([...leadIds, ...userIds]);
  return { leads, leadIds, userIds, emails, studentKeys, aliases: own };
}

function remapSharedCounselorId(value, counselorId) {
  if (value == null || value === "") return value;
  return String(value) === SHARED_STUDENT_COUNSELOR_ID ? counselorId : value;
}

const SELF_SERVE_SOURCES = ["student_site", "student_chat"];

function isPortalStudent(row) {
  const source = String(row.lead_source || "");
  return SELF_SERVE_SOURCES.includes(source);
}

export async function resolveCounselorAliases(portalCounselorId) {
  const aliases = new Set([String(portalCounselorId)]);
  // portalCounselorId is req.user.id, i.e. the counselor's real login id
  // (auth_users.id) by construction — look it up there first. A counselor
  // created directly also happens to have a matching counselor_users.id, so
  // that lookup used to work by coincidence; it silently returns nothing for
  // a counselor who was *promoted* from another role (their counselor_users
  // row was minted with an unrelated id — see resolveCounselorId in
  // core.mjs), which left this whole alias set — and therefore their leads
  // — invisible to them.
  const authRow = await pool.query("SELECT email FROM auth_users WHERE id = $1", [portalCounselorId]).catch(() => ({ rows: [] }));
  let email = String(authRow.rows[0]?.email || "").trim().toLowerCase();
  if (!email) {
    const found = await pool.query("SELECT email FROM counselor_users WHERE id = $1", [portalCounselorId]).catch(() => ({ rows: [] }));
    email = String(found.rows[0]?.email || "").trim().toLowerCase();
  }
  if (email) {
    const auth = await pool.query("SELECT id, email FROM auth_users WHERE lower(email) = $1", [email]).catch(() => ({ rows: [] }));
    for (const row of auth.rows) {
      if (row.id) {
        aliases.add(String(row.id));
        aliases.add(`counselor-${row.id}`);
      }
    }
    // (This used to add every counselor's user id, which made every
    // counselor "own" every other counselor's students.)
    const counselors = await jsonTable("counselors").catch(() => []);
    for (const row of counselors) {
      const rowEmail = String(row.email || "").trim().toLowerCase();
      const rowUserId = String(row.user_id || "");
      const rowId = String(row.id || "");
      const authMatch = auth.rows.some((item) => String(item.id) === rowUserId);
      if (rowEmail === email || authMatch || rowUserId === String(portalCounselorId)) {
        if (rowId) aliases.add(rowId);
        if (rowUserId) aliases.add(rowUserId);
        if (row.auth_user_id) aliases.add(String(row.auth_user_id));
      }
    }
    const sqlCounselors = await pool.query("SELECT id FROM counselor_users WHERE lower(email) = $1", [email]).catch(() => ({ rows: [] }));
    for (const row of sqlCounselors.rows) {
      if (row.id) aliases.add(String(row.id));
    }
  }
  return aliases;
}

function normalizeAssignedCounselorId(assignedId, portalCounselorId, aliases) {
  const mapped = remapSharedCounselorId(assignedId, portalCounselorId);
  if (!mapped || !portalCounselorId) return mapped;
  return aliases.has(String(mapped)) ? String(portalCounselorId) : mapped;
}

function asLead(row, counselorId, counselorAliases = null) {
  const selfServe = isPortalStudent(row);
  const converted = isLeadConverted(row);
  const openStatus = selfServe ? "hot" : "warm";
  const aliases = counselorAliases || new Set([String(counselorId || "")]);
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
    preferred_countries: Array.isArray(row.preferred_countries) ? row.preferred_countries : [],
    assigned_counselor_id: normalizeAssignedCounselorId(row.assigned_counselor_id, counselorId, aliases),
    // This counsellor may be the lead's telecaller too; show it as their id.
    assigned_telecaller_id: row.assigned_telecaller_id && aliases.has(String(row.assigned_telecaller_id))
      ? String(counselorId)
      : (row.assigned_telecaller_id ?? null),
    entity_type: converted || row.entity_type === "student" ? "student" : "lead",
    lead_status: row.lead_status || (converted ? "converted" : openStatus),
    lead_stage: row.lead_stage || row.lead_status || (converted ? "converted" : openStatus),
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
    priority_level: row.priority_level || "medium",
    status,
    notes: row.notes || "",
    counselor_comments: row.counselor_comments || "",
    created_at: row.created_at || null,
  };
}

function asShortlist(row, counselorId) {
  return {
    ...row,
    id: String(row.id),
    student_id: row.student_id == null ? row.student_id : String(row.student_id),
    student_email: row.student_email || row.email || "",
    counselor_id: remapSharedCounselorId(row.counselor_id, counselorId),
    university_name: row.university_name || "",
    course_name: row.course_name || "",
    location: row.location || "",
    counselor_notes: row.counselor_notes || "",
  };
}

function asConversation(row, counselorId) {
  return {
    ...row,
    id: String(row.id),
    student_id: String(row.student_id),
    counselor_id: remapSharedCounselorId(row.counselor_id, counselorId),
  };
}

function asMessage(row, counselorId) {
  return {
    ...row,
    id: String(row.id),
    conversation_id: String(row.conversation_id),
    sender_id: remapSharedCounselorId(row.sender_id, counselorId),
    receiver_id: remapSharedCounselorId(row.receiver_id, counselorId),
    is_read: Boolean(row.is_read),
  };
}




function hashAuthPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function verifyAuthPassword(password, stored) {
  if (!password || !stored) return false;
  if (String(stored).startsWith("scrypt:")) {
    const parts = String(stored).split(":");
    const salt = parts[1];
    const hash = parts[2];
    if (!salt || !hash) return false;
    const next = scryptSync(password, salt, 64);
    const prev = Buffer.from(hash, "hex");
    return next.length === prev.length && timingSafeEqual(next, prev);
  }
  return false; // a password stored as plain text is never accepted
}

async function verifyPasswordHash(password, stored) {
  if (!password || !stored) return false;
  const value = String(stored);
  try {
    if (value.startsWith("$2")) return bcrypt.compare(password, value);
  } catch {
    /* fall through */
  }
  return verifyAuthPassword(password, value);
}

function generateVerificationCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function hashVerificationCode(code) {
  return bcrypt.hash(code, 10);
}

async function consumeEmailVerificationCode(email, code) {
  const normalized = String(email || "").trim().toLowerCase();
  const input = String(code || "").trim();
  if (!normalized || !/^\d{6}$/.test(input)) {
    return { ok: false, error: "Enter the 6-digit verification code sent to your email." };
  }

  const found = await pool.query(
    `SELECT id, code_hash, expires_at, used_at
     FROM email_verifications
     WHERE lower(email) = $1 AND used_at IS NULL
     ORDER BY created_at DESC
     LIMIT 5`,
    [normalized],
  );

  const now = Date.now();
  for (const row of found.rows) {
    if (row.used_at) continue;
    if (new Date(row.expires_at).getTime() < now) continue;
    const match = await bcrypt.compare(input, row.code_hash);
    if (!match) continue;
    await pool.query("UPDATE email_verifications SET used_at = now() WHERE id = $1", [row.id]);
    return { ok: true };
  }

  return { ok: false, error: "Invalid or expired verification code. Request a new code and try again." };
}


async function ensurePortalUserFromAuth(authRow, passwordPlain) {
  const email = String(authRow.email || "").trim().toLowerCase();
  const profiles = await jsonTable("profiles");
  const profile = profiles.find((item) => String(item.user_id) === String(authRow.id));
  const meta = authRow.user_metadata || {};
  const firstName = profile?.first_name || meta.first_name || "";
  const lastName = profile?.last_name || meta.last_name || "";
  const phone = profile?.phone || "";
  const hash = passwordPlain ? await bcrypt.hash(passwordPlain, 10) : (authRow.password || await bcrypt.hash(crypto.randomUUID(), 10));
  const id = isUuid(authRow.id) ? authRow.id : crypto.randomUUID();
  const created = await pool.query(
    `INSERT INTO counselor_users (id, email, password_hash, first_name, last_name, phone)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (email) DO UPDATE SET
       password_hash = CASE WHEN $7 THEN EXCLUDED.password_hash ELSE counselor_users.password_hash END,
       first_name = COALESCE(NULLIF(EXCLUDED.first_name, ''), counselor_users.first_name),
       last_name = COALESCE(NULLIF(EXCLUDED.last_name, ''), counselor_users.last_name),
       phone = COALESCE(NULLIF(EXCLUDED.phone, ''), counselor_users.phone)
     RETURNING *`,
    [id, email, hash, firstName, lastName, phone, Boolean(passwordPlain)],
  );
  return created.rows[0];
}

async function publishCounselorAccount(row, passwordPlain) {
  const email = String(row.email || "").trim().toLowerCase();
  if (!email) return;
  const now = new Date().toISOString();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      user_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `).catch(() => {});
  const existing = await pool.query("SELECT id FROM auth_users WHERE lower(email) = $1", [email]).catch(() => ({ rows: [] }));
  let authId = existing.rows[0]?.id ? String(existing.rows[0].id) : "";
  const meta = JSON.stringify({
    first_name: row.first_name || "",
    last_name: row.last_name || "",
  });
  if (!authId) {
    authId = String(row.id);
    // New login: account, counselor role and branch (if the profile has one) are written in ONE
    // transaction, so a failure cannot leave a login with no role. A profile with no branch yet
    // is created pending: it has no branch access until an admin assigns one.
    await createAccount(pool, {
      id: authId,
      email,
      passwordHash: hashAuthPassword(passwordPlain || crypto.randomUUID()),
      metadata: JSON.parse(meta),
      role: "counselor",
      branchIds: row.branch_id ? [row.branch_id] : [],
      allowUnassigned: true,
    });
  } else {
    await pool.query("UPDATE auth_users SET user_metadata = $2::jsonb WHERE id = $1", [authId, meta]);
  }
  const confirmed = await pool.query("SELECT id FROM auth_users WHERE lower(email) = $1", [email]);
  if (confirmed.rows[0]?.id) authId = String(confirmed.rows[0].id);

  const profiles = await jsonTable("profiles");
  const profile = profiles.find((item) => String(item.user_id) === authId) || { id: `profile-${authId}`, user_id: authId };
  await jsonUpsert("profiles", {
    ...profile,
    user_id: authId,
    first_name: row.first_name || profile.first_name || "",
    last_name: row.last_name || profile.last_name || "",
    phone: row.phone || profile.phone || "",
    country: profile.country || "India",
    created_at: profile.created_at || now,
    updated_at: now,
  });

  const counselors = await jsonTable("counselors");
  const counselor = counselors.find((item) => String(item.user_id) === authId || String(item.user_id) === String(row.id))
    || { id: `counselor-${authId}`, user_id: authId };
  await jsonUpsert("counselors", {
    ...counselor,
    user_id: authId,
    is_active: true,
    specializations: row.specializations?.length ? row.specializations : (counselor.specializations || []),
    created_at: counselor.created_at || now,
    updated_at: now,
  });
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

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

async function resolveStudentUserId(studentId, emailHint = "") {
  const id = String(studentId || "");
  const hint = String(emailHint || "").trim();
  const directory = await studentDirectory();
  const byEmail = directory.find((person) => emailsMatch(person.email, hint));
  if (byEmail) return byEmail.user_id;
  const direct = directory.find((person) => person.user_id === id);
  if (direct) return direct.user_id;

  const jsonLeads = await jsonTable("student_leads");
  let sqlLeads = [];
  try {
    const found = await pool.query(
      "SELECT * FROM student_leads WHERE id::text = $1 OR user_id::text = $1 OR ($2 <> '' AND lower(email) = lower($2))",
      [id || "00000000-0000-0000-0000-000000000000", hint],
    );
    sqlLeads = found.rows;
  } catch {
    sqlLeads = [];
  }
  const lead = jsonLeads.find((row) => String(row.id) === id || String(row.user_id) === id || emailsMatch(row.email, hint))
    || sqlLeads.find((row) => emailsMatch(row.email, hint))
    || sqlLeads[0];
  const email = hint || lead?.email || (id.includes("@") ? id : "");
  const matched = directory.find((person) => emailsMatch(person.email, email) || emailsMatch(person.email, lead?.email));
  if (matched) return matched.user_id;
  return lead?.user_id || id;
}

function studentShortlistRecord(row, studentId, studentEmail = "") {
  const created = row.created_at instanceof Date ? row.created_at.toISOString() : (row.created_at || new Date().toISOString());
  return {
    id: String(row.id || crypto.randomUUID()),
    student_id: studentId,
    student_email: studentEmail || row.student_email || "",
    counselor_id: SHARED_STUDENT_COUNSELOR_ID,
    source_counselor_id: row.counselor_id || row.source_counselor_id || null,
    university_id: row.university_id || `uni-${row.id}`,
    university_name: row.university_name || "",
    course_name: row.course_name || "",
    location: row.location || "",
    counselor_notes: row.counselor_notes || "",
    status: !row.status || row.status === "draft" ? "recommended" : row.status,
    priority_level: row.priority_level || "medium",
    student_consent: Boolean(row.student_consent),
    student_consent_date: row.student_consent_date || null,
    shortlisted_at: row.shortlisted_at || created,
    created_at: created,
    updated_at: new Date().toISOString(),
  };
}

async function publishShortlist(row, options = {}) {
  const studentId = await resolveStudentUserId(row.student_id, row.student_email || row.email || "");
  const directory = await studentDirectory();
  const student = directory.find((person) => person.user_id === studentId)
    || directory.find((person) => emailsMatch(person.email, row.student_email || row.email));
  const built = studentShortlistRecord(row, student?.user_id || studentId, student?.email || row.student_email || row.email || "");
  // Re-publishing (the counsellor state endpoint does this to repair emails)
  // must never wipe what the student decided or what the counsellor started:
  // the SQL row has no status/consent columns, so keep the stored ones.
  const stored = (await pool.query(
    "SELECT data FROM app_records WHERE table_name = 'university_shortlists' AND id = $1",
    [String(built.id)],
  ).catch(() => ({ rows: [] }))).rows[0]?.data;
  const payload = stored
    ? {
        ...built,
        status: stored.status || built.status,
        student_consent: Boolean(stored.student_consent),
        student_consent_date: stored.student_consent_date || null,
        student_decision: stored.student_decision || null,
        student_decision_at: stored.student_decision_at || null,
        // A repair pass re-publishes the SQL row, which has no university_id or priority
        // column: keep the catalogue programme id the counselor chose, or View University
        // would lose the record it points at.
        university_id: row.university_id || stored.university_id || built.university_id,
        priority_level: row.priority_level || stored.priority_level || built.priority_level,
        application_id: stored.application_id || null,
        application_start_requested_at: stored.application_start_requested_at || null,
        source: stored.source || built.source,
      }
    : built;
  await jsonUpsert("university_shortlists", payload);
  if (row.id && payload.student_id && isUuid(payload.student_id) && String(payload.student_id) !== String(row.student_id)) {
    await pool.query("UPDATE university_shortlists SET student_id = $1 WHERE id = $2", [payload.student_id, row.id]).catch(() => null);
  }
  if (options.notify && studentId) {
    const now = new Date().toISOString();
    const title = "New university shortlist";
    const message = `Your counselor added ${payload.university_name}${payload.course_name ? ` — ${payload.course_name}` : ""} to your shortlist.`;
    await jsonUpsert("notifications", {
      id: crypto.randomUUID(),
      user_id: studentId,
      title,
      message,
      type: "info",
      action_url: "/student/shortlists",
      created_at: now,
      is_read: false,
    });
    await jsonUpsert("document_notifications", {
      id: crypto.randomUUID(),
      user_id: studentId,
      title,
      message,
      notification_type: "info",
      action_url: "/student/shortlists",
      created_at: now,
      is_read: false,
    });
  }
  return payload;
}

async function studentDirectory() {
  const profiles = await jsonTable("profiles");
  let users = [];
  try {
    const result = await pool.query("SELECT id, email, user_metadata FROM auth_users");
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
      email: user.email || "",
      first_name: profile?.first_name || meta.first_name || "",
      last_name: profile?.last_name || meta.last_name || "",
      phone: profile?.phone || "",
      country: profile?.country || "",
    };
  });
}

async function syncCounselorNameToStudentChat(counselorId) {
  const found = await pool.query("SELECT first_name, last_name, phone FROM counselor_users WHERE id = $1", [counselorId]);
  const row = found.rows[0];
  if (!row) return;
  const profiles = await jsonTable("profiles");
  const existing = profiles.find((item) => String(item.user_id) === SHARED_STUDENT_COUNSELOR_ID)
    || profiles.find((item) => String(item.user_id) === String(counselorId));
  await jsonUpsert("profiles", {
    id: existing?.id || crypto.randomUUID(),
    user_id: SHARED_STUDENT_COUNSELOR_ID,
    first_name: row.first_name || existing?.first_name || "Counselor",
    last_name: row.last_name || existing?.last_name || "",
    phone: row.phone || existing?.phone || "",
    country: existing?.country || "India",
    created_at: existing?.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
}

async function loadSharedChat(counselorId) {
  const [jsonLeads, jsonConversations, jsonMessages, jsonDocuments, jsonShortlists, jsonRoles, jsonDocNotes, jsonApplications, jsonApplicationEvents, directory] = await Promise.all([
    jsonTable("student_leads"),
    jsonTable("private_conversations"),
    jsonTable("private_messages"),
    jsonTable("documents"),
    jsonTable("university_shortlists"),
    jsonTable("user_roles"),
    jsonTable("document_notifications"),
    jsonTable("applications"),
    jsonTable("application_status_updates"),
    studentDirectory(),
  ]);

  const studentIds = new Set(
    jsonRoles.filter((row) => row.role === "student").map((row) => String(row.user_id)),
  );

  const leads = jsonLeads.map((row) => {
    const person = directory.find((item) => item.user_id === String(row.user_id));
    return asLead({
      ...row,
      first_name: row.first_name || person?.first_name || "",
      last_name: row.last_name || person?.last_name || "",
      email: row.email || person?.email || "",
      phone: row.phone || person?.phone || "",
    }, counselorId);
  });
  const conversations = jsonConversations.map((row) => asConversation(row, counselorId));
  const messages = jsonMessages.map((row) => asMessage(row, counselorId));

  const addStudent = (person, source, createdAt) => {
    if (!person?.user_id) return;
    if (leads.some((lead) => String(lead.user_id) === person.user_id)) return;
    if (leads.some((lead) => emailsMatch(lead.email, person.email))) return;
    leads.push(asLead({
      id: person.id || person.user_id,
      user_id: person.user_id,
      email: person.email || "",
      first_name: person.first_name || "",
      last_name: person.last_name || "",
      phone: person.phone || "",
      assigned_counselor_id: SHARED_STUDENT_COUNSELOR_ID,
      lead_source: source,
      status: "assigned",
      entity_type: "lead",
      created_at: createdAt || new Date().toISOString(),
    }, counselorId));
  };

  for (const conversation of jsonConversations) {
    const studentId = String(conversation.student_id);
    const person = directory.find((item) => item.user_id === studentId) || { id: studentId, user_id: studentId };
    addStudent(person, "student_chat", conversation.created_at);
  }

  for (const person of directory) {
    if (!studentIds.has(person.user_id)) continue;
    addStudent(person, "student_site");
  }

  return {
    leads: mergeStudents(leads),
    conversations,
    messages,
    documents: jsonDocuments.map(asDocument),
    shortlists: jsonShortlists.map((row) => asShortlist(row, counselorId)),
    applications: jsonApplications.map(asApplication),
    application_events: jsonApplicationEvents.filter((row) => row.application_id),
    notifications: jsonDocNotes
      .filter((row) => remapSharedCounselorId(row.user_id, counselorId) === counselorId)
      .map((row) => asNotification({
        ...row,
        user_id: counselorId,
        type: row.notification_type || "info",
        category: row.notification_type === "chat" ? "chat" : "document",
        action_url: row.action_url || (row.notification_type === "chat" ? "/counselor/chat" : "/counselor/documents"),
      }, counselorId)),
  };
}

const router = express.Router();


const COUNSELOR_SIGNUP_CLOSED = "Counselor accounts are created by an admin. Ask your admin to add you, then sign in.";

// Closed at launch: nobody creates a counselor account here, so no code is sent either.
router.post("/api/counselor/auth/send-verification-code", async (req, res) => {
  res.status(403).json({ error: COUNSELOR_SIGNUP_CLOSED });
});


router.post("/api/counselor/auth/signup", async (req, res) => {
  // Closed for everyone. The portal does not use it, and it let anyone guess a counselor's password with no
  // attempt limit (and accepted a plain-text stored password). Accounts are made by an admin.
  return res.status(403).json({ error: COUNSELOR_SIGNUP_CLOSED });
  // eslint-disable-next-line no-unreachable
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!email || password.length < 6) {
      return res.status(400).json({ error: "Email and a password of at least 6 characters are required." });
    }

    const authFound = await pool.query("SELECT * FROM auth_users WHERE lower(email) = $1", [email]).catch(() => ({ rows: [] }));
    const authRow = authFound.rows[0];
    const role = await roleForAuthUser(authRow?.id);
    if (role === "admin" || role === "super_admin") {
      return res.status(403).json({ error: "This email is an admin account. Use the admin portal." });
    }
    if (authRow && role !== "counselor") {
      return res.status(400).json({
        error: "This email is already in the admin portal. Ask an admin to set the role to Counselor, then sign in.",
      });
    }
    if (authRow && role === "counselor") {
      if (!verifyAuthPassword(password, authRow.password) && !(await verifyPasswordHash(password, authRow.password))) {
        return res.status(401).json({ error: "This counselor already exists. Sign in with the password from the admin portal." });
      }
      const row = await ensurePortalUserFromAuth(authRow, password);
      await publishCounselorAccount(row, password);
      return res.json({ ...(await issueSession(row)), user: publicUser(row) });
    }

    // Counselor accounts are created by an admin (Admin > Users). This page signs in a counselor
    // who already has an account (above) and never creates one.
    return res.status(403).json({ error: COUNSELOR_SIGNUP_CLOSED });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not create account" });
  }
});


router.get("/api/counselor/me", counselorAuth, async (req, res) => {
  let found = await pool.query("SELECT * FROM counselor_users WHERE id::text = $1", [String(req.user.id)]);
  // Older counselor accounts have a different id in counselor_users than in
  // the sign-in table; the email is the same.
  if (!found.rows[0] && req.user.email) {
    found = await pool.query("SELECT * FROM counselor_users WHERE lower(email) = lower($1)", [req.user.email]);
  }
  if (!found.rows[0]) {
    // Signed in as a counselor but no counselor profile row yet: still a counselor.
    return res.json({ user: { id: req.user.id, email: req.user.email, firstName: "", lastName: "", phone: "" } });
  }
  await publishCounselorAccount(found.rows[0]).catch((error) => console.warn("Counselor publish failed:", error.message));
  res.json({ user: publicUser(found.rows[0]) });
});

router.put("/api/counselor/profile", counselorAuth, async (req, res) => {
  try {
    const firstName = req.body.firstName == null ? null : String(req.body.firstName);
    const lastName = req.body.lastName == null ? null : String(req.body.lastName);
    let phone = req.body.phone == null ? "" : String(req.body.phone).trim();
    phone = phone.replace(/\D/g, "");
    if (phone.length === 12 && phone.startsWith("91")) phone = phone.slice(2);
    if (phone.length === 11 && phone.startsWith("0")) phone = phone.slice(1);
    if (req.body.phone !== undefined && (!phone || phone.length !== 10)) {
      return res.status(400).json({ error: "Enter a 10-digit phone number" });
    }
    const bio = req.body.bio == null ? null : String(req.body.bio);
    const specs = req.body.specializations === undefined
      ? null
      : Array.isArray(req.body.specializations)
        ? req.body.specializations
        : String(req.body.specializations).split(",").map((item) => item.trim()).filter(Boolean);
    const updated = await pool.query(
      `UPDATE counselor_users
       SET first_name = COALESCE($2, first_name),
           last_name = COALESCE($3, last_name),
           phone = $4,
           bio = COALESCE($5, bio),
           specializations = COALESCE($6, specializations)
       WHERE id = $1
       RETURNING *`,
      [req.user.id, firstName, lastName, phone, bio, specs],
    );
    if (!updated.rows[0]) return res.status(404).json({ error: "Account not found" });
    await publishCounselorAccount(updated.rows[0]).catch((error) => console.warn("Counselor publish failed:", error.message));
    res.json({ user: publicUser(updated.rows[0]) });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not save profile" });
  }
});

router.get("/api/counselor/state", counselorAuth, async (req, res) => {
  const id = req.user.id;
  const sqlId = sqlCounselorKey(id);
  const counselorAliases = await resolveCounselorAliases(id);
  await syncCounselorNameToStudentChat(id).catch(() => {});
  const shared = await loadSharedChat(id).catch(() => ({ leads: [], conversations: [], messages: [], documents: [], shortlists: [], notifications: [], applications: [], application_events: [] }));
  const [leads, conversations, messages, notifications, documents, shortlists, leave, attendance, salary, extras] = await Promise.all([
    pool.query("SELECT * FROM student_leads ORDER BY created_at DESC"),
    pool.query("SELECT * FROM private_conversations WHERE counselor_id = $1 ORDER BY last_message_at DESC NULLS LAST", [sqlId]),
    pool.query(
      `SELECT m.* FROM private_messages m
       JOIN private_conversations c ON c.id = m.conversation_id
       WHERE c.counselor_id = $1
       ORDER BY m.created_at ASC`,
      [sqlId],
    ),
    pool.query("SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC", [sqlId]),
    pool.query("SELECT * FROM documents ORDER BY created_at DESC"),
    pool.query("SELECT * FROM university_shortlists WHERE counselor_id = $1 ORDER BY created_at DESC", [sqlId]),
    pool.query("SELECT * FROM counselor_leave_requests WHERE counselor_id = $1 ORDER BY applied_on DESC", [sqlId]),
    pool.query(
      `SELECT id, counselor_id, date::text AS date, clock_in::text AS clock_in, clock_out::text AS clock_out, total_hours, status
       FROM counselor_attendance WHERE counselor_id = $1 ORDER BY date DESC`,
      [sqlId],
    ),
    pool.query("SELECT * FROM counselor_salary_records WHERE counselor_id = $1 ORDER BY year DESC, month DESC", [sqlId]),
    pool.query("SELECT id, bio, specializations, phone FROM counselor_users WHERE id = $1", [sqlId]),
  ]);

  const extra = extras.rows[0];
  // Only this counselor's assigned students — and their records — leave the server.
  const mineSet = await myAssignedLeads(id, req.scope);
  const ownsStudent = (studentId, email) =>
    mineSet.studentKeys.has(String(studentId || "")) ||
    (email ? mineSet.emails.has(String(email).trim().toLowerCase()) : false);
  const jsonLeads = shared.leads || [];
  const directory = await studentDirectory().catch(() => []);
  await Promise.all(shortlists.rows.map((row) => {
    const current = (shared.shortlists || []).find((item) => String(item.id) === String(row.id));
    const known = directory.find((person) =>
      person.user_id === String(current?.student_id || row.student_id)
      || emailsMatch(person.email, current?.student_email),
    );
    if (known && current?.student_email && emailsMatch(known.email, current.student_email)) return null;
    const lead = [...leads.rows, ...jsonLeads].find(
      (item) =>
        String(item.user_id) === String(row.student_id)
        || String(item.id) === String(row.student_id)
        || emailsMatch(item.email, current?.student_email),
    );
    return publishShortlist({
      ...row,
      student_email: (known && !emailsMatch(known.email, current?.student_email) ? known.email : null) || lead?.email || current?.student_email || "",
    }).catch(() => null);
  }));
  const mergedLeads = mineSet.leads;
  const mergedConversations = sortByCreated(mergeById(
    conversations.rows.map((row) => asConversation(row, id)),
    shared.conversations,
  )).filter((c) => ownsStudent(c.student_id));
  const mergedMessages = sortByCreated((() => {
    const sqlConversationIds = new Set(conversations.rows.map((row) => String(row.id)));
    const sqlOnly = messages.rows
      .filter((row) => sqlConversationIds.has(String(row.conversation_id)))
      .map((row) => asMessage(row, id));
    const allowed = new Set(mergedConversations.map((c) => String(c.id)));
    return mergeById(sqlOnly, shared.messages).filter((m) => allowed.has(String(m.conversation_id)));
  })());

  await syncChatNotifications(id, mergedConversations, mergedMessages, mergedLeads).catch(() => {});

  const [jsonNotifications, jsonDocNotifications] = await Promise.all([
    jsonTable("notifications").catch(() => []),
    jsonTable("document_notifications").catch(() => []),
  ]);

  res.json({
    leads: mergedLeads,
    conversations: mergedConversations,
    messages: mergedMessages,
    notifications: sortNotifications(mergeById(
      notifications.rows.map((row) => asNotification(row, id)),
      jsonNotifications.filter((row) => String(row.user_id) === String(id)).map((row) => asNotification(row, id)),
      jsonDocNotifications
        .filter((row) => remapSharedCounselorId(row.user_id, id) === id)
        .map((row) => asNotification({
          ...row,
          user_id: id,
          type: row.notification_type || "info",
          category: row.notification_type === "chat" ? "chat" : "document",
          action_url: row.action_url || (row.notification_type === "chat" ? "/counselor/chat" : "/counselor/documents"),
        }, id)),
      (shared.notifications || []).map((row) => asNotification(row, id)),
    )),
    documents: mergeById(
      documents.rows.map(asDocument),
      shared.documents,
    ).filter((d) => ownsStudent(d.user_id)),
    shortlists: mergeById(
      shortlists.rows.map((row) => asShortlist(row, id)),
      shared.shortlists,
    ).filter((sl) => ownsStudent(sl.student_id, sl.student_email)),
    applications: (shared.applications || []).filter((a) => ownsStudent(a.user_id)),
    application_events: (shared.application_events || []).filter((e) => ownsStudent(e.student_id)),
    leave: counselorHrEnabled() ? leave.rows : [],
    attendance: (counselorHrEnabled() ? attendance.rows : []).map((row) => ({
      ...row,
      clock_in: row.clock_in ? String(row.clock_in).slice(0, 8) : null,
      clock_out: row.clock_out ? String(row.clock_out).slice(0, 8) : null,
      date: String(row.date || "").slice(0, 10),
      total_hours: row.total_hours == null ? null : Number(row.total_hours),
    })),
    salary: (counselorHrEnabled() ? salary.rows : []).map((row) => ({
      ...row,
      net_salary: Number(row.net_salary || 0),
    })),
    counselorExtras: extra
      ? [{ user_id: extra.id, bio: extra.bio || "", specializations: extra.specializations || [], phone: extra.phone || "" }]
      : [],
  });
});

// Retired (28 Sep 2026): a counselor creating a lead and self-assigning it
// skips admin intake and telecaller qualification entirely — the exact
// bypass the client flagged. No screen in the counselor portal calls this
// (grepped the frontend, nothing wires to it), so this is a server-side
// close of an unused door rather than a UI change. New leads go through
// admin intake / the student application, per the intended journey.
router.post("/api/counselor/leads", counselorAuth, async (req, res) => {
  res.status(403).json({
    error: "Counselors can no longer create and self-assign leads. New leads go through admin intake.",
  });
});

router.patch("/api/counselor/leads/:id", counselorAuth, async (req, res) => {
  const allowed = [
    "lead_status", "lead_stage", "notes", "next_follow_up_date", "last_contact_date",
    "conversion_date", "entity_type", "assigned_counselor_id", "status",
  ];
  const patch = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
  if (!Object.keys(patch).length) return res.json({ ok: true });

  const counselorAliases = await resolveCounselorAliases(req.user.id);
  const [sqlLeads, jsonLeads] = await Promise.all([
    pool.query("SELECT * FROM student_leads WHERE id::text = $1", [req.params.id]).catch(() => ({ rows: [] })),
    jsonTable("student_leads").catch(() => []),
  ]);
  const current = jsonLeads.find((row) => String(row.id) === String(req.params.id)) || sqlLeads.rows[0];
  if (!current) return res.status(404).json({ error: "Lead not found." });

  const owned = counselorAliases.has(String(current.assigned_counselor_id || ""))
    || counselorAliases.has(String(current.assigned_telecaller_id || ""));
  if (!owned) return res.status(403).json({ error: "This lead is not assigned to you." });

  // Conversion is no longer a counselor action (28 Sep 2026). In the intended
  // journey a counselor only ever receives a lead an admin has already routed
  // to them after telecaller qualification, so it is already a student by
  // the time it reaches here — a counselor "converting" one was really the
  // sign of an out-of-process lead (see platform-merge/07-...). Block it
  // outright instead of silently taking ownership, same as the telecaller
  // PATCH route already blocks a telecaller from touching assigned_counselor_id.
  const converting = patch.lead_status === "converted" || patch.entity_type === "student"
    || patch.lead_stage === "converted";
  if (converting) {
    return res.status(403).json({
      error: "Only the assigned telecaller (or an admin) can convert a lead to a student.",
    });
  }
  delete patch.assigned_counselor_id;
  delete patch.entity_type;
  if (!Object.keys(patch).length) return res.json({ ok: true });

  const sets = Object.keys(patch).map((key, index) => `${key} = $${index + 2}`);
  const values = Object.values(patch);
  await pool.query(`UPDATE student_leads SET ${sets.join(", ")} WHERE id = $1`, [req.params.id, ...values]).catch(() => {});
  const updated = { ...current, ...patch, id: current.id || req.params.id };
  await jsonUpsert("student_leads", updated);
  await syncConversationFromLead(pool, updated).catch(() => {});
  res.json({ ok: true });
});

// Counselor self-claim, fully retired (28 Sep 2026). This started with no
// check at all — any counselor could take ANY lead, converted or not. A
// same-day fix added an ownership/conversion check, but the client's
// intended journey is stricter still: counselor <-> student assignment is an
// admin action, full stop, the same way telecaller <-> lead assignment is.
// A counselor picking their own students — even only already-converted,
// unclaimed ones — is a second, informal assignment path that can silently
// disagree with branch, language, or workload decisions the admin is
// supposed to be making. So this endpoint no longer assigns anything; it
// exists only to give counselors still on an old client build a clear error
// instead of a 404. See platform-merge/07-... in the project docs.
router.post("/api/counselor/leads/:id/claim", counselorAuth, async (req, res) => {
  res.status(403).json({
    error: "Counselor self-assignment has been removed. Ask an admin to assign this student to you.",
  });
});

/**
 * What the counselor portal may show. The sidebar asks this on load rather than being built with the
 * answer baked in: a build-time flag cannot be checked against the server that actually holds the
 * data, so the two drifted apart - the screens were hidden here while the server was happily
 * returning attendance rows. GET /api/version reports the same switch without signing in.
 */
router.get("/api/counselor/me/features", counselorAuth, (_req, res) => {
  res.json({ hr: counselorHrEnabled() });
});

router.post("/api/counselor/leave", counselorAuth, async (req, res) => {
  if (!counselorHrEnabled()) return hrOff(res);
  await pool.query(
    `INSERT INTO counselor_leave_requests (counselor_id, leave_type, start_date, end_date, reason, total_days, status)
     VALUES ($1,$2,$3,$4,$5,$6,'pending')`,
    [sqlCounselorKey(req.user.id), req.body.leave_type, req.body.start_date, req.body.end_date, req.body.reason, req.body.total_days],
  );
  res.json({ ok: true });
});

router.post("/api/counselor/attendance", counselorAuth, async (req, res) => {
  if (!counselorHrEnabled()) return hrOff(res);
  const date = String(req.body.date || "").slice(0, 10);
  const clockIn = String(req.body.clock_in || "").slice(0, 8);
  const existing = await pool.query(
    "SELECT id FROM counselor_attendance WHERE counselor_id = $1 AND date = $2",
    [sqlCounselorKey(req.user.id), date],
  );
  if (existing.rows[0]) return res.json({ ok: true, id: existing.rows[0].id });
  // No ON CONFLICT: the table has no unique (counselor_id, date) index on every database,
  // and an unmatched ON CONFLICT is a hard error that took the whole API down.
  await pool.query(
    `INSERT INTO counselor_attendance (counselor_id, date, clock_in, status)
     SELECT $1, $2, $3, 'present'
      WHERE NOT EXISTS (SELECT 1 FROM counselor_attendance WHERE counselor_id = $1 AND date = $2)`,
    [sqlCounselorKey(req.user.id), date, clockIn],
  );
  res.json({ ok: true });
});

router.patch("/api/counselor/attendance/:id", counselorAuth, async (req, res) => {
  if (!counselorHrEnabled()) return hrOff(res);
  await pool.query(
    `UPDATE counselor_attendance SET clock_out = $2, total_hours = $3 WHERE id = $1`,
    [req.params.id, req.body.clock_out, req.body.total_hours],
  );
  res.json({ ok: true });
});

router.post("/api/counselor/shortlists", counselorAuth, async (req, res) => {
  try {
    const studentId = String(req.body.student_id || "").trim();
    const studentEmail = String(req.body.student_email || "").trim();
    const universityName = String(req.body.university_name || "").trim();
    const courseName = String(req.body.course_name || "").trim();
    const location = String(req.body.location || "").trim();
    if (!studentId || !universityName || !courseName) {
      return res.status(400).json({ error: "Student, university, and course are required." });
    }
    const resolvedId = await resolveStudentUserId(studentId, studentEmail);
    if (!(await counselorOwnsStudent(req.user.id, resolvedId, req.scope)) && !(await counselorOwnsStudent(req.user.id, studentId, req.scope))) {
      return res.status(403).json({ error: "This student is not assigned to you." });
    }
    const directory = await studentDirectory();
    const portal = directory.find((person) => person.user_id === resolvedId)
      || directory.find((person) => emailsMatch(person.email, studentEmail));
    const portalId = portal?.user_id || (isUuid(resolvedId) ? resolvedId : "");
    const portalEmail = portal?.email || studentEmail;
    const rowId = crypto.randomUUID();
    let sqlRow = {
      id: rowId,
      student_id: portalId || studentId,
      counselor_id: req.user.id,
      university_name: universityName,
      course_name: courseName,
      location,
      counselor_notes: req.body.counselor_notes || "",
      created_at: new Date().toISOString(),
    };
    const sqlStudentId = portalId && isUuid(portalId) ? portalId : "";
    if (sqlStudentId) {
      const inserted = await pool.query(
        `INSERT INTO university_shortlists (id, student_id, counselor_id, university_name, course_name, location, counselor_notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [rowId, sqlStudentId, sqlCounselorKey(req.user.id), universityName, courseName, location, req.body.counselor_notes || ""],
      );
      sqlRow = inserted.rows[0];
    }
    const payload = await publishShortlist({
      ...sqlRow,
      student_id: portalId || studentId,
      student_email: portalEmail,
      university_id: req.body.university_id || null,
      priority_level: req.body.priority_level || "medium",
    }, { notify: true });
    res.json({ ok: true, shortlist: asShortlist(payload, req.user.id) });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not save shortlist" });
  }
});

/** The document, if it belongs to one of this counselor's students; else null. */
async function ownedDocument(counselorId, documentId, scope) {
  const docs = await jsonTable("documents");
  let found = docs.find((row) => String(row.id) === String(documentId));
  if (!found) {
    const sql = await pool.query("SELECT * FROM documents WHERE id::text = $1", [String(documentId)]).catch(() => ({ rows: [] }));
    found = sql.rows[0] || null;
  }
  if (!found) return { found: null, allowed: false };
  return { found, allowed: await counselorOwnsStudent(counselorId, found.user_id, scope) };
}

router.patch("/api/counselor/documents/:id", counselorAuth, async (req, res) => {
  const status = String(req.body.status || "").trim();
  const comments = req.body.comments == null ? undefined : String(req.body.comments);
  if (!["uploaded", "approved", "rejected", "pending"].includes(status)) {
    return res.status(400).json({ error: "Status must be approved or rejected." });
  }
  const owned = await ownedDocument(req.user.id, req.params.id, req.scope);
  if (!owned.found) return res.status(404).json({ error: "Document not found." });
  if (!owned.allowed) return res.status(403).json({ error: "This student is not one of yours in your branches." });
  const now = new Date().toISOString();
  await pool.query("UPDATE documents SET status = $2 WHERE id::text = $1", [req.params.id, status]).catch(() => {});
  const docs = await jsonTable("documents");
  const found = docs.find((row) => String(row.id) === String(req.params.id));
  if (found) {
    const next = {
      ...found,
      status,
      admin_comments: comments !== undefined ? comments : found.admin_comments,
      reviewed_by: req.user.id,
      reviewed_at: now,
      updated_at: now,
    };
    await jsonUpsert("documents", next);
    // A staff-only document is reviewed quietly: the student is not told it exists.
    if (await staffOnlyForStudentRef(found.user_id, found.document_type)) return res.json({ ok: true, notified: false });
  await jsonUpsert("document_notifications", {
      id: crypto.randomUUID(),
      user_id: found.user_id,
      notification_type: status,
      title: status === "approved" ? "Document approved" : "Document rejected",
      message: comments
        || (status === "approved"
          ? `${found.document_type} was approved by your counselor.`
          : `${found.document_type} was rejected. Please upload a corrected file.`),
      created_at: now,
      is_read: false,
      action_url: "/student/documents",
    });
    await jsonUpsert("notifications", {
      id: crypto.randomUUID(),
      user_id: found.user_id,
      title: status === "approved" ? "Document approved" : "Document rejected",
      message: comments
        || (status === "approved"
          ? `${found.document_type} was approved by your counselor.`
          : `${found.document_type} was rejected. Please upload a corrected file.`),
      type: status === "approved" ? "success" : "error",
      action_url: "/student/documents",
      created_at: now,
      is_read: false,
    });
  }
  res.json({ ok: true });
});

router.get("/api/counselor/documents/:id/file", counselorAuth, async (req, res) => {
  const { found, allowed } = await ownedDocument(req.user.id, req.params.id, req.scope);
  if (!found?.file_path) return res.status(404).json({ error: "File not found" });
  if (!allowed) return res.status(403).json({ error: "This student is not assigned to you." });
  const file = await pool.query("SELECT data_url FROM app_storage WHERE path = $1", [found.file_path]);
  if (!file.rows[0]?.data_url) return res.status(404).json({ error: "File not found" });
  res.json({ fileName: found.file_name || "document", dataUrl: file.rows[0].data_url });
});

/*
 * The counsellor runs the application now (the student only ticks or crosses
 * a university on their shortlist). These are the steps they move it through;
 * the old approve/return pair stays accepted for applications students
 * started before the change.
 */
const APPLICATION_STEPS = {
  in_progress: { title: "Application in progress", line: (uni) => `Your counsellor is preparing your application to ${uni}. Nothing has been sent to the university yet.` },
  submitted_to_university: { title: "Application submitted", line: (uni) => `Your application to ${uni} has been submitted to the university.` },
  offer_received: { title: "Offer received", line: (uni) => `Good news — ${uni} has sent you an offer. Your counsellor will walk you through it.` },
  offer_accepted: { title: "Offer accepted", line: (uni) => `Your offer from ${uni} has been accepted.` },
  enrolled: { title: "Enrolled", line: (uni) => `You are enrolled at ${uni}. Congratulations!` },
  rejected: { title: "Application unsuccessful", line: (uni) => `${uni} did not offer a place this time. Your counsellor will discuss next steps.` },
  withdrawn: { title: "Application withdrawn", line: (uni) => `Your application to ${uni} was withdrawn.` },
  counselor_approved: { title: "Application approved by your counsellor", line: (uni) => `Your application to ${uni} was approved by your counsellor. It has not been submitted to the university yet.` },
  returned: { title: "Application returned", line: (uni) => `${uni} was returned by your counsellor.` },
};

async function tellStudent(studentUserId, title, message, actionUrl = "/student/applications") {
  const now = new Date().toISOString();
  await jsonUpsert("notifications", {
    id: crypto.randomUUID(),
    user_id: studentUserId,
    title,
    message,
    type: "info",
    action_url: actionUrl,
    created_at: now,
    is_read: false,
  });
  const portalUrl = String(process.env.PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  await import("./cases.mjs")
    .then(({ notifyStudentChat }) => notifyStudentChat(
      studentUserId,
      `🎓 ${title}: ${message}${portalUrl ? ` (${portalUrl}${actionUrl})` : ""}`,
      `app:${studentUserId}:${title}:${now}`,
    ))
    .catch(() => null);
}

router.patch("/api/counselor/applications/:id", counselorAuth, async (req, res) => {
  const status = String(req.body.status || "").trim();
  const comments = req.body.comments == null ? "" : String(req.body.comments);
  const step = APPLICATION_STEPS[status];
  if (!step) {
    return res.status(400).json({ error: "Choose a valid application status." });
  }
  const now = new Date().toISOString();
  const apps = await jsonTable("applications");
  const found = apps.find((row) => String(row.id) === String(req.params.id));
  if (!found) return res.status(404).json({ error: "Application not found" });
  if (!(await counselorOwnsStudent(req.user.id, found.user_id, req.scope))) {
    return res.status(403).json({ error: "This student is not assigned to you." });
  }
  const actor = { id: req.user.id, role: "counselor", name: "" };
  const changed = applyApplicationStatus(found, status, { comments, actor, at: now });
  if (changed.error) return res.status(409).json({ error: changed.error });
  const next = changed.next;
  await jsonUpsert("applications", next);
  // Every change is written to the application's own timeline, which the
  // student, counselor and admin all read.
  if (status !== found.status || comments.trim()) {
    await jsonUpsert("application_status_updates", buildApplicationEvent({
      application: next, fromStatus: found.status, status,
      type: status === found.status ? "note" : "status", note: comments, actor, at: now,
    }));
  }
  // The student shortlist is a persisted summary, not a frontend cache. Only
  // touch the application explicitly linked to this shortlist.
  const shortlists = await jsonTable("university_shortlists");
  const shortlist = shortlists.find((row) => String(row.id) === String(found.shortlist_id || ""))
    || shortlists.find((row) => String(row.application_id || "") === String(found.id));
  if (shortlist) await jsonUpsert("university_shortlists", shortlistApplicationPatch(shortlist, next, now));
  const uni = found.university_name || "your university";
  await tellStudent(found.user_id, step.title, comments || step.line(uni)).catch(() => null);
  res.json({ ok: true, application: asApplication(next) });
});

// The only way an application is created. The student ticked a university
// (or picked it themselves); the counsellor takes it forward. Creates the
// application (once per student and university), writes its first timeline
// event and marks the shortlist "applied". A save or a recommendation alone
// never reaches this.
router.post("/api/counselor/shortlists/:id/start-application", counselorAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, data FROM app_records WHERE table_name = 'university_shortlists' AND id = $1",
      [String(req.params.id)],
    );
    if (!rows[0]) return res.status(404).json({ error: "Shortlist entry not found." });
    const shortlist = { ...rows[0].data, id: rows[0].id };
    const studentId = await resolveStudentUserId(shortlist.student_id, shortlist.student_email || "");
    if (!(await counselorOwnsStudent(req.user.id, studentId, req.scope)) && !(await counselorOwnsStudent(req.user.id, shortlist.student_id, req.scope))) {
      return res.status(403).json({ error: "This student is not assigned to you." });
    }
    if (!shortlist.student_consent) {
      return res.status(409).json({ error: "The student has not accepted this university yet." });
    }
    if (String(shortlist.status || "") === "declined" || shortlist.student_decision === "declined") {
      return res.status(409).json({ error: "The student declined this university." });
    }
    const apps = await jsonTable("applications");
    const studentKey = String(studentId || shortlist.student_id);
    // One application per student and university: a retry, a second click or a
    // second shortlist row for the same university reuses the existing one.
    const existing = apps.find((row) => String(row.shortlist_id || "") === String(shortlist.id))
      || findExistingOpenApplication(apps, {
        userId: studentKey, shortlistId: shortlist.id, universityId: shortlist.university_id, universityName: shortlist.university_name,
      });
    if (existing) {
      const now = new Date().toISOString();
      await jsonUpsert("university_shortlists", shortlistApplicationPatch(shortlist, existing, now));
      return res.json({ ok: true, application: asApplication(existing), already: true });
    }

    const now = new Date().toISOString();
    const location = String(shortlist.location || "");
    const parts = location.split(",").map((part) => part.trim()).filter(Boolean);
    const application = {
      id: applicationIdFor({ userId: studentKey, shortlistId: shortlist.id }),
      user_id: studentKey,
      student_email: shortlist.student_email || null,
      shortlist_id: String(shortlist.id),
      university_id: shortlist.university_id || null,
      university_name: shortlist.university_name || "",
      course_name: shortlist.course_name || "",
      country: parts.length ? parts[parts.length - 1] : "",
      city: parts.length > 1 ? parts[0] : "",
      intake_term: String(req.body?.intake_term || "").slice(0, 40),
      priority_level: shortlist.priority_level || "medium",
      status: "in_progress",
      notes: "",
      counselor_comments: String(req.body?.notes || "").slice(0, 2000),
      counselor_id: req.user.id,
      started_by: "counselor",
      status_changed_at: now,
      created_at: now,
      updated_at: now,
    };
    await jsonUpsert("applications", application);
    await jsonUpsert("application_status_updates", buildApplicationEvent({
      application, status: "in_progress", type: "started", key: "started",
      note: application.counselor_comments, actor: { id: req.user.id, role: "counselor", name: "" }, at: now,
    }));
    await jsonUpsert("university_shortlists", shortlistApplicationPatch(shortlist, application, now));
    const uni = [application.university_name, application.course_name].filter(Boolean).join(" — ") || "your university";
    await tellStudent(application.user_id, "Application started", `Your counsellor has started your application to ${uni}.`).catch(() => null);
    res.json({ ok: true, application: asApplication(application) });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not start the application." });
  }
});

router.post("/api/counselor/notifications/read", counselorAuth, async (req, res) => {
  await pool.query("UPDATE notifications SET is_read = true WHERE user_id = $1", [req.user.id]).catch(() => {});
  const [notes, docNotes] = await Promise.all([
    jsonTable("notifications").catch(() => []),
    jsonTable("document_notifications").catch(() => []),
  ]);
  await Promise.all([
    ...notes.filter((row) => String(row.user_id) === String(req.user.id)).map((row) => jsonUpsert("notifications", { ...row, is_read: true })),
    ...docNotes.filter((row) => remapSharedCounselorId(row.user_id, req.user.id) === String(req.user.id)).map((row) => jsonUpsert("document_notifications", { ...row, is_read: true })),
  ]);
  res.json({ ok: true });
});

router.post("/api/counselor/notifications/:id/read", counselorAuth, async (req, res) => {
  await markNotificationReadForUser(req.user.id, req.params.id);
  res.json({ ok: true });
});

router.post("/api/counselor/conversations", counselorAuth, async (req, res) => {
  const studentId = String(req.body.studentId || "");
  if (!(await counselorOwnsStudent(req.user.id, studentId, req.scope))) {
    return res.status(403).json({ error: "This student is not one of yours in your branches." });
  }
  const jsonConversations = await jsonTable("private_conversations");
  const shared = jsonConversations.find((row) => String(row.student_id) === studentId);
  if (shared) return res.json(asConversation(shared, req.user.id));

  const existing = await pool.query(
    "SELECT * FROM private_conversations WHERE counselor_id = $1 AND student_id = $2",
    [sqlCounselorKey(req.user.id), studentId],
  );
  if (existing.rows[0]) return res.json(asConversation(existing.rows[0], req.user.id));
  const created = await pool.query(
    `INSERT INTO private_conversations (counselor_id, student_id, last_message_at)
     VALUES ($1,$2,now()) RETURNING *`,
    [sqlCounselorKey(req.user.id), studentId],
  );
  res.json(asConversation(created.rows[0], req.user.id));
});

router.post("/api/counselor/messages", counselorAuth, async (req, res) => {
  const conversationId = String(req.body.conversationId || "");
  const receiverId = String(req.body.receiverId || "");
  const text = String(req.body.message || "").trim();
  if (!conversationId || !receiverId || !text) {
    return res.status(400).json({ error: "Message, conversation, and student are required." });
  }
  if (!(await counselorOwnsStudent(req.user.id, receiverId, req.scope))) {
    return res.status(403).json({ error: "This student is not one of yours in your branches." });
  }

  const now = new Date().toISOString();
  const jsonConversations = await jsonTable("private_conversations");
  const sharedConversation = jsonConversations.find((row) => String(row.id) === conversationId);
  const senderId = sharedConversation?.counselor_id || req.user.id;
  const row = {
    id: crypto.randomUUID(),
    conversation_id: conversationId,
    sender_id: senderId,
    receiver_id: receiverId,
    message: text,
    is_read: false,
    created_at: now,
    updated_at: now,
  };

  await jsonUpsert("private_messages", row);
  if (sharedConversation) {
    await jsonUpsert("private_conversations", {
      ...sharedConversation,
      last_message_at: now,
      updated_at: now,
    });
  } else {
    try {
      await pool.query(
        `INSERT INTO private_messages (id, conversation_id, sender_id, receiver_id, message)
         VALUES ($1,$2,$3,$4,$5)`,
        [row.id, conversationId, req.user.id, receiverId, text],
      );
      await pool.query("UPDATE private_conversations SET last_message_at = now() WHERE id = $1", [conversationId]);
    } catch {
      // Student-originated threads live in app_records, not the UUID counselor tables.
    }
  }

  await jsonUpsert("notifications", {
    id: crypto.randomUUID(),
    user_id: receiverId,
    title: "New message from your counselor",
    message: text.length > 140 ? `${text.slice(0, 137)}...` : text,
    type: "info",
    action_url: "/student/chat",
    created_at: now,
    is_read: false,
  });
  await jsonUpsert("document_notifications", {
    id: crypto.randomUUID(),
    user_id: receiverId,
    title: "New message from your counselor",
    message: text.length > 140 ? `${text.slice(0, 137)}...` : text,
    notification_type: "chat",
    action_url: "/student/chat",
    created_at: now,
    is_read: false,
  });

  res.json(asMessage(row, req.user.id));
});

router.patch("/api/counselor/messages/:id", counselorAuth, async (req, res) => {
  const messageId = String(req.params.id);
  const text = String(req.body.message || "").trim();
  if (!text) {
    return res.status(400).json({ error: "Message text is required." });
  }

  const jsonMessages = await jsonTable("private_messages");
  const existing = jsonMessages.find((row) => String(row.id) === messageId);
  const sqlResult = await pool
    .query("SELECT * FROM private_messages WHERE id = $1", [messageId])
    .catch(() => ({ rows: [] }));
  const sqlRow = sqlResult.rows[0];

  if (!existing && !sqlRow) {
    return res.status(404).json({ error: "Message not found." });
  }

  const senderId = existing?.sender_id ?? sqlRow?.sender_id;
  if (remapSharedCounselorId(senderId, req.user.id) !== req.user.id) {
    return res.status(403).json({ error: "You can only edit your own messages." });
  }
  // Own message is not enough: the thread's student must still be theirs, in a branch they hold now.
  const threadId = existing?.conversation_id ?? sqlRow?.conversation_id;
  if (!(await counselorOwnsConversation(req.user.id, threadId, req.scope))) {
    return res.status(403).json({ error: "That conversation is not one of your students in your branches." });
  }

  const now = new Date().toISOString();
  let updated = null;

  if (existing) {
    updated = { ...existing, message: text, updated_at: now };
    await jsonUpsert("private_messages", updated);
  }

  if (sqlRow) {
    const sqlUpdated = await pool.query(
      "UPDATE private_messages SET message = $1 WHERE id = $2 RETURNING *",
      [text, messageId],
    );
    updated = updated ? { ...updated, ...sqlUpdated.rows[0] } : { ...sqlRow, message: text, updated_at: now };
  }

  return res.json(asMessage(updated, req.user.id));
});

router.post("/api/counselor/conversations/:id/read", counselorAuth, async (req, res) => {
  if (!(await counselorOwnsConversation(req.user.id, req.params.id, req.scope))) {
    return res.status(403).json({ error: "That conversation is not one of your students in your branches." });
  }
  await pool.query(
    "UPDATE private_messages SET is_read = true WHERE conversation_id = $1 AND receiver_id = $2",
    [req.params.id, req.user.id],
  ).catch(() => {});
  const messages = await jsonTable("private_messages");
  const unreadInThread = messages.filter(
    (row) => String(row.conversation_id) === String(req.params.id)
      && [req.user.id, SHARED_STUDENT_COUNSELOR_ID].includes(String(row.receiver_id)),
  );
  await Promise.all(unreadInThread.map((row) => jsonUpsert("private_messages", { ...row, is_read: true })));
  await Promise.all(unreadInThread.map((row) => markNotificationReadForUser(req.user.id, `chat_${row.id}`).catch(() => {})));
  res.json({ ok: true });
});

function catalogFilters({ q = "", country = "", university = "", degree = "", course = "" } = {}) {
  const clauses = [];
  const params = ["university_programs"];
  let index = 2;

  const exact = [
    ["country", country],
    ["university_name", university],
    ["degree", degree],
    ["course", course],
  ];
  for (const [field, value] of exact) {
    const text = String(value || "").trim();
    if (!text) continue;
    clauses.push(`lower(data->>'${field}') = lower($${index})`);
    params.push(text);
    index += 1;
  }

  const needle = String(q || "").trim().toLowerCase();
  if (needle) {
    clauses.push(`(
      lower(data->>'university_name') LIKE $${index} OR
      lower(data->>'program_name') LIKE $${index} OR
      lower(data->>'country') LIKE $${index} OR
      lower(data->>'course') LIKE $${index} OR
      lower(data->>'specialization') LIKE $${index} OR
      lower(data->>'location') LIKE $${index}
    )`);
    params.push(`%${needle}%`);
    index += 1;
  }

  const where = clauses.length ? `AND ${clauses.join(" AND ")}` : "";
  return { where, params, nextIndex: index };
}

async function searchUniversityPrograms({
  q = "",
  country = "",
  university = "",
  degree = "",
  course = "",
  limit = 100,
  offset = 0,
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const { where, params } = catalogFilters({ q, country, university, degree, course });
  const listParams = [...params, safeLimit, safeOffset];
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const [rowsResult, countResult] = await Promise.all([
    pool.query(
      `SELECT id, data
       FROM app_records
       WHERE table_name = $1
       ${where}
       ORDER BY lower(data->>'course'), lower(data->>'specialization'), lower(data->>'program_name')
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      listParams,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM app_records
       WHERE table_name = $1
       ${where}`,
      params,
    ),
  ]);
  return {
    rows: rowsResult.rows.map((row) => {
      const data = row.data && typeof row.data === "object" ? row.data : {};
      return { ...data, id: data.id || row.id };
    }),
    total: Number(countResult.rows[0]?.count || 0),
    limit: safeLimit,
    offset: safeOffset,
  };
}

async function catalogCountries() {
  const result = await pool.query(
    `SELECT
       data->>'country' AS name,
       COUNT(DISTINCT data->>'university_name')::int AS university_count,
       COUNT(*)::int AS program_count
     FROM app_records
     WHERE table_name = $1 AND coalesce(data->>'country', '') <> ''
     GROUP BY data->>'country'
     ORDER BY lower(data->>'country')`,
    ["university_programs"],
  );
  return result.rows.map((row) => ({
    name: row.name || "Unknown",
    university_count: Number(row.university_count || 0),
    program_count: Number(row.program_count || 0),
  }));
}

async function catalogUniversities(country) {
  const result = await pool.query(
    `SELECT
       data->>'university_name' AS name,
       MAX(data->>'location') AS location,
       COUNT(*)::int AS program_count
     FROM app_records
     WHERE table_name = $1 AND lower(data->>'country') = lower($2)
     GROUP BY data->>'university_name'
     ORDER BY lower(data->>'university_name')`,
    ["university_programs", country],
  );
  return result.rows.map((row) => ({
    name: row.name || "Unknown",
    location: row.location || "",
    program_count: Number(row.program_count || 0),
  }));
}

async function catalogDegrees(country, university) {
  const result = await pool.query(
    `SELECT
       coalesce(nullif(data->>'degree', ''), 'Other') AS name,
       COUNT(*)::int AS program_count
     FROM app_records
     WHERE table_name = $1
       AND lower(data->>'country') = lower($2)
       AND lower(data->>'university_name') = lower($3)
     GROUP BY coalesce(nullif(data->>'degree', ''), 'Other')
     ORDER BY lower(coalesce(nullif(data->>'degree', ''), 'Other'))`,
    ["university_programs", country, university],
  );
  return result.rows.map((row) => ({
    name: row.name || "Other",
    program_count: Number(row.program_count || 0),
  }));
}

function checklistApplies(item, student) {
  // One rule for every checklist (see lib/documentTargeting.mjs): named
  // students, a counsellor's own students, countries; staff-only rows are
  // never asked of a student.
  return documentAppliesToStudent(item, studentForTargeting(student));
}

/**
 * A student is this counselor's only when their lead is assigned to the counselor NOW and sits in a
 * branch the counselor belongs to NOW. `scope` is required (as it is for the telecaller checks), so a
 * new route cannot omit it and quietly fall back to assignment alone.
 */
async function counselorOwnsStudent(counselorId, studentRef, scope) {
  if (scope === undefined) throw new Error("A counselor student access check needs the caller's branch scope.");
  const ref = String(studentRef || "");
  if (!ref) return false;
  const { leadIds, userIds } = await myAssignedLeads(counselorId, scope);
  return leadIds.has(ref) || userIds.has(ref);
}

/** The same rule for a chat thread: its student must be one the counselor holds now, in scope now. */
async function counselorOwnsConversation(counselorId, conversationId, scope) {
  const id = String(conversationId || "");
  if (!id) return false;
  const shared = (await jsonTable("private_conversations")).find((row) => String(row.id) === id);
  let studentId = shared?.student_id;
  if (!studentId) {
    const sql = await pool
      .query("SELECT student_id FROM private_conversations WHERE id::text = $1", [id])
      .catch(() => ({ rows: [] }));
    studentId = sql.rows[0]?.student_id;
  }
  if (!studentId) return false;
  return counselorOwnsStudent(counselorId, studentId, scope);
}

router.get("/api/counselor/university-catalog/countries", counselorAuth, async (_req, res) => {
  try {
    res.json(await catalogCountries());
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not load countries." });
  }
});

router.get("/api/counselor/university-catalog/universities", counselorAuth, async (req, res) => {
  try {
    const country = String(req.query.country || "").trim();
    if (!country) return res.status(400).json({ error: "Country is required." });
    res.json(await catalogUniversities(country));
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not load universities." });
  }
});

router.get("/api/counselor/university-catalog/degrees", counselorAuth, async (req, res) => {
  try {
    const country = String(req.query.country || "").trim();
    const university = String(req.query.university || "").trim();
    if (!country || !university) {
      return res.status(400).json({ error: "Country and university are required." });
    }
    res.json(await catalogDegrees(country, university));
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not load degree types." });
  }
});

router.get("/api/counselor/university-programs", counselorAuth, async (req, res) => {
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
    res.status(500).json({ error: error.message || "Could not load university programs." });
  }
});

router.get("/api/counselor/students/:id/checklist", counselorAuth, async (req, res) => {
  try {
    const owns = await counselorOwnsStudent(req.user.id, req.params.id, req.scope);
    if (!owns) return res.status(403).json({ error: "This student is not assigned to you." });

    const [sqlLeads, jsonLeads] = await Promise.all([
      pool.query("SELECT * FROM student_leads").catch(() => ({ rows: [] })),
      jsonTable("student_leads").catch(() => []),
    ]);
    const leads = mergeStudents(
      sqlLeads.rows.map((row) => asLead(row, req.user.id)),
      jsonLeads,
    );
    const student = leads.find(
      (row) => String(row.id) === String(req.params.id) || String(row.user_id) === String(req.params.id),
    );
    if (!student) return res.status(404).json({ error: "Student not found." });

    const [items, sqlDocs, jsonDocs, requests] = await Promise.all([
      jsonTable("document_checklists"),
      pool.query("SELECT * FROM documents").catch(() => ({ rows: [] })),
      jsonTable("documents"),
      jsonTable("document_requests").catch(() => []),
    ]);

    const ownsDoc = (ownerId) =>
      ownerId != null &&
      (String(ownerId) === String(student.user_id) || String(ownerId) === String(student.id));
    const docs = mergeById(sqlDocs.rows.map(asDocument), jsonDocs.map(asDocument))
      .filter((doc) => !doc.archived && ownsDoc(doc.user_id));

    const countries = student.preferred_countries || [];
    const degree = student.qualification_level || student.degree_level || "";

    const countryDocumentsAreEnabled = await countryDocumentsEnabled(student);
    const commonCountry = new Set(commonCountryDocumentsFor(student, items).map((item) => String(item.id)));
    const applicable = items
      .filter((item) => item.is_active !== false)
      .filter((item) => checklistApplies(item, student))
      .filter((item) => countryDocumentsAreEnabled || !commonCountry.has(String(item.id)))
      .sort((a, b) => Number(a.display_order || 99) - Number(b.display_order || 99));

    const studentUserId = String(student.user_id || student.id);
    const pendingRequests = requests.filter(
      (row) => String(row.student_id) === studentUserId && String(row.status || "pending") === "pending",
    );

    const checklist = applicable.map((item) => {
      const match = docs.find(
        (doc) => String(doc.document_type || "").trim().toLowerCase() === String(item.document_type).trim().toLowerCase(),
      );
      const request = pendingRequests.find(
        (row) => String(row.document_type || "").trim().toLowerCase() === String(item.document_type).trim().toLowerCase(),
      );
      return {
        document_type: item.document_type,
        description: item.description || "",
        is_required: item.is_required !== false,
        allowed_file_types: item.allowed_file_types || [],
        max_file_size_mb: item.max_file_size_mb || 20,
        status: match ? match.status : "requested",
        document_id: match?.id || null,
        file_name: match?.file_name || null,
        admin_comments: match?.admin_comments || "",
        uploaded_at: match?.created_at || null,
        request_id: request?.id || null,
        request_sent: Boolean(request),
        request_sent_at: request?.created_at || null,
      };
    });

    const required = checklist.filter((row) => row.is_required);
    res.json({
      student_id: studentUserId,
      country_documents_enabled: countryDocumentsAreEnabled,
      countries,
      degree,
      items: checklist,
      required_total: required.length,
      required_approved: required.filter((row) => row.status === "approved").length,
      awaiting_review: checklist.filter((row) => row.status === "uploaded" || row.status === "pending").length,
      not_uploaded: checklist.filter((row) => row.status === "requested").length,
      complete: required.length > 0 && required.every((row) => row.status === "approved"),
    });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not build the checklist." });
  }
});

async function resolveAssignedStudent(counselorId, studentRef, scope) {
  const { leads } = await myAssignedLeads(counselorId, scope);
  return leads.find((row) => String(row.id) === String(studentRef) || String(row.user_id) === String(studentRef));
}

function needsDocumentRequest(status) {
  return !status || status === "requested" || status === "rejected";
}

router.post("/api/counselor/students/:id/document-requests", counselorAuth, async (req, res) => {
  try {
    const student = await resolveAssignedStudent(req.user.id, req.params.id, req.scope);
    if (!student) return res.status(403).json({ error: "This student is not assigned to you." });

    const requestedTypes = Array.isArray(req.body.document_types)
      ? req.body.document_types.map((item) => String(item || "").trim()).filter(Boolean)
      : String(req.body.document_type || "").trim()
        ? [String(req.body.document_type).trim()]
        : [];
    if (!requestedTypes.length) {
      return res.status(400).json({ error: "Select at least one document to request." });
    }

    const studentUserId = String(student.user_id || student.id);
    const [checklistItems, existingRequests, sqlDocs, jsonDocs] = await Promise.all([
      jsonTable("document_checklists"),
      jsonTable("document_requests").catch(() => []),
      pool.query("SELECT * FROM documents").catch(() => ({ rows: [] })),
      jsonTable("documents"),
    ]);

    const ownsDoc = (ownerId) =>
      ownerId != null &&
      (String(ownerId) === studentUserId || String(ownerId) === String(student.id));
    const docs = mergeById(sqlDocs.rows.map(asDocument), jsonDocs.map(asDocument))
      .filter((doc) => !doc.archived && ownsDoc(doc.user_id));

    // A staff-only document is never asked of a student. Reject the whole
    // request (nothing is created) rather than quietly dropping it, so a
    // counselor is told - and so this does not depend on the UI hiding it.
    const staffOnlyNow = staffOnlyDocumentTypes(checklistItems, studentForTargeting(student));
    const refused = requestedTypes.filter((type) => staffOnlyNow.has(type.trim().toLowerCase()));
    if (refused.length) {
      return res.status(400).json({
        error: `${refused.join(", ")} ${refused.length === 1 ? "is a staff-only document" : "are staff-only documents"} and cannot be requested from the student.`,
        staff_only: refused,
      });
    }

    const now = new Date().toISOString();
    const created = [];
    const skipped = [];

    for (const documentType of requestedTypes) {
      const checklistItem = checklistItems.find(
        (item) => String(item.document_type || "").trim().toLowerCase() === documentType.trim().toLowerCase(),
      );
      const match = docs.find(
        (doc) => String(doc.document_type || "").trim().toLowerCase() === documentType.trim().toLowerCase(),
      );
      const currentStatus = match ? match.status : "requested";
      if (!needsDocumentRequest(currentStatus)) {
        skipped.push({ document_type: documentType, reason: "already_submitted" });
        continue;
      }

      const existing = existingRequests.find(
        (row) =>
          String(row.student_id) === studentUserId &&
          String(row.document_type || "").trim().toLowerCase() === documentType.trim().toLowerCase() &&
          String(row.status || "pending") === "pending",
      );
      if (existing) {
        const refreshed = { ...existing, updated_at: now };
        await jsonUpsert("document_requests", refreshed);
        created.push(refreshed);
        continue;
      }

      const payload = {
        id: crypto.randomUUID(),
        student_id: studentUserId,
        requested_by: req.user.id,
        document_type: checklistItem?.document_type || documentType,
        description: checklistItem?.description || "",
        is_mandatory: checklistItem?.is_required !== false,
        max_file_size_mb: checklistItem?.max_file_size_mb || 20,
        allowed_file_types: checklistItem?.allowed_file_types || ["pdf", "jpg", "jpeg", "png"],
        status: "pending",
        created_at: now,
        updated_at: now,
      };
      await jsonUpsert("document_requests", payload);
      created.push(payload);
    }

    if (!created.length) {
      return res.status(400).json({
        error: skipped.length
          ? "These documents were already submitted or are awaiting review."
          : "No documents could be requested.",
        skipped,
      });
    }

    const names = created.map((row) => row.document_type).join(", ");
    const title = created.length === 1 ? "Document requested" : "Documents requested";
    const message = created.length === 1
      ? `Your counselor has requested ${names}. Please upload it in your student portal.`
      : `Your counselor has requested these documents: ${names}. Please upload them in your student portal.`;

    await jsonUpsert("document_notifications", {
      id: crypto.randomUUID(),
      user_id: studentUserId,
      notification_type: "request",
      title,
      message,
      action_url: "/student/documents",
      created_at: now,
      is_read: false,
    });
    await jsonUpsert("notifications", {
      id: crypto.randomUUID(),
      user_id: studentUserId,
      title,
      message,
      type: "warning",
      action_url: "/student/documents",
      created_at: now,
      is_read: false,
    });

    // Also tell the student in their chat — it reaches WhatsApp (template if the 24h window is closed).
    const portalUrl = String(process.env.PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
    await import("./cases.mjs")
      .then(({ notifyStudentChat }) => notifyStudentChat(
        studentUserId,
        `📄 ${created.length === 1 ? "Document requested" : "Documents requested"}: ${names}. Please upload ${created.length === 1 ? "it" : "them"} in the Documents section of your Fly Masters student portal${portalUrl ? ` (${portalUrl}/student/documents)` : ""}.`,
        `doc-request:${studentUserId}:${created.map((row) => row.id).join(",")}`,
      ))
      .catch(() => null);

    res.json({ ok: true, requests: created, skipped });
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not send document request." });
  }
});

router.get("/api/counselor/checklists", counselorAuth, async (_req, res) => {
  try {
    const items = await jsonTable("document_checklists");
    items.sort((a, b) => Number(a.display_order || 99) - Number(b.display_order || 99));
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not load document types." });
  }
});

router.post("/api/counselor/checklists", counselorAuth, async (req, res) => {
  try {
    const allowed = Array.isArray(req.body.allowed_file_types)
      ? req.body.allowed_file_types
      : String(req.body.allowed_file_types || "pdf,jpg,png")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
    const countries = Array.isArray(req.body.countries)
      ? req.body.countries
      : String(req.body.countries || req.body.country || "All")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
    const degreeTypes = Array.isArray(req.body.degree_types)
      ? req.body.degree_types
      : String(req.body.degree_types || req.body.degree_type || "All")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
    const payload = {
      id: req.body.id || `dc-${crypto.randomUUID()}`,
      document_type: String(req.body.document_type || "").trim(),
      description: String(req.body.description || ""),
      is_required: req.body.is_required !== false,
      is_active: req.body.is_active !== false,
      max_file_size_mb: Number(req.body.max_file_size_mb || 20),
      allowed_file_types: allowed,
      country: countries[0] || "All",
      countries: countries.length ? countries : ["All"],
      degree_type: degreeTypes[0] || "All",
      degree_types: degreeTypes.length ? degreeTypes : ["All"],
      display_order: Number(req.body.display_order || 99),
    };
    if (!payload.document_type) return res.status(400).json({ error: "Document type is required." });
    await jsonUpsert("document_checklists", payload);
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not add document type." });
  }
});

router.patch("/api/counselor/checklists/:id", counselorAuth, async (req, res) => {
  try {
    const items = await jsonTable("document_checklists");
    const found = items.find((row) => String(row.id) === String(req.params.id));
    if (!found) return res.status(404).json({ error: "Document type not found." });
    // Switch-style fields only; targeting (countries/students) goes through /api/counselor/document-setup.
    const patch = {};
    for (const field of ["is_active", "is_required"]) if (field in (req.body || {})) patch[field] = Boolean(req.body[field]);
    if ("description" in (req.body || {})) patch.description = String(req.body.description || "").slice(0, 2000);
    const next = { ...found, ...patch, id: found.id };
    await jsonUpsert("document_checklists", next);
    res.json(next);
  } catch (error) {
    res.status(500).json({ error: error.message || "Could not update document type." });
  }
});


/*
 * The counselor service mounted a SECOND WhatsApp implementation here, on the
 * same database as the one in routes/core.mjs. Every path it registered
 * (/api/whatsapp/webhook, /send-otp, /verify-otp, /conversations, /messages,
 * /conversations/:id/read) already exists in core.mjs, so with both services
 * live the behaviour depended on which one a given portal happened to call.
 * Core's copy is now the single implementation and counselors reach it through
 * the shared staff stack.
 *
 * Three endpoints existed ONLY in this copy and are not yet ported:
 *     GET  /api/whatsapp/status
 *     POST /api/whatsapp/app-message
 *     GET  /api/whatsapp/my-thread
 * Confirm whether any portal calls them before deleting lib/whatsappRoutes.mjs.
 *
 * It also had a real privilege bug: verifyJwt returned { ...claims, role:
 * "counselor" } for ANY valid token, so a student or telecaller token reached
 * staff-only chat routes. The shared session() reads the role from the database
 * instead.
 */


export default router;
