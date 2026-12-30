import {readOr} from "../lib/operations.mjs";
import { appLog } from "../lib/log.mjs";
import { strongPassword, passwordMessage } from "../../src/shared/identity.mjs";
import { personMatch } from "../lib/personMatch.mjs";
import { normalizeEmail, validEmail, normalizePhone } from "../../src/shared/identity.mjs";
import { createHash, randomBytes, randomInt } from "crypto";
import { isEmailConfigured, sendVerificationEmail } from "./emailVerification";
import { hashPassword, needsRehash, verifyPassword } from "./password";
import { ensureSchema, getPool } from "./postgres";
import { switchCached } from "../lib/switches.mjs";
import { upsertUserRole } from "../lib/accountWrites.mjs";
import { attachReferral } from "../lib/partners.mjs";
import { noteWarnings, resolveAccountIdentity } from "../lib/accountIdentity.mjs";
import { beginLoginMfa } from "../lib/loginMfa.mjs";
import { revokeAllForUser } from "../lib/refreshTokens.mjs";

const SESSION_DAYS = 30;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export type PublicUser = {
  id: string;
  email: string;
  user_metadata: Record<string, any>;
};

export type AuthSession = {
  access_token: string;
  expires_at: string;
  user: PublicUser;
};



function emailLocalPart(value: string) {
  return normalizeEmail(value).split("@")[0].replace(/[^a-z0-9]/g, "");
}

function publicUser(row: any): PublicUser {
  const {pending_case, pending_mobile, pending_referral, pending_city, ...safe} = row.user_metadata || {};
  return {
    id: String(row.id),
    email: String(row.email || ""),
    user_metadata: safe,
  };
}

function checkRateLimit(key: string, limit = 12, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const current = loginAttempts.get(key);
  if (!current || current.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

async function findAuthUser(emailInput: string) {
  const email = normalizeEmail(emailInput);
  if (!email) return { user: null as any, ambiguous: false };
  const phone=normalizePhone(email);
  if(phone) {
    const matches=await getPool().query("SELECT id,email,password,user_metadata FROM auth_users WHERE normalized_phone=$1",[phone]);
    return {user:matches.rows[0] || null,ambiguous:matches.rows.length>1};
  }
  const local = emailLocalPart(email);
  const result = await getPool().query(
    `SELECT id, email, password, user_metadata
     FROM auth_users
     WHERE lower(email) = $1
        OR lower(split_part(email, '@', 1)) = $2`,
    [email, email.includes("@") ? email.split("@")[0] : email]
  );
  const exact = result.rows.find((row) => String(row.email || "").toLowerCase() === email);
  if (exact) return { user: exact, ambiguous: false };
  if (email.includes("@")) return { user:null, ambiguous:false };
  const localMatches = result.rows.filter((row) => emailLocalPart(row.email) === local);
  if (localMatches.length === 1) return { user: localMatches[0], ambiguous: false };
  if (localMatches.length > 1) return { user: null, ambiguous: true };
  return { user: null, ambiguous: false };
}

export async function loginBucket(input:string) {
  const {user}=await findAuthUser(input);
  return user?.id || normalizePhone(input) || normalizeEmail(input);
}

async function createSession(user: PublicUser): Promise<AuthSession> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await getPool().query(
    `INSERT INTO auth_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
    [token, user.id, expires.toISOString()]
  );
  return {
    access_token: token,
    expires_at: expires.toISOString(),
    user,
  };
}

export async function getSessionByToken(token: string | null | undefined): Promise<AuthSession | null> {
  const value = String(token || "").trim();
  if (!value) return null;
  await ensureSchema();
  const found = await getPool().query(
    `SELECT s.token, s.expires_at, u.id, u.email, u.user_metadata
     FROM auth_sessions s
     JOIN auth_users u ON u.id = s.user_id
     WHERE s.token = $1
     LIMIT 1`,
    [value]
  );
  const row = found.rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await getPool().query("DELETE FROM auth_sessions WHERE token = $1", [value]);
    return null;
  }
  // A disabled or misconfigured account loses access immediately, not when its session expires.
  const access = await accountAccess(row.id);
  if (access.ok === false) {
    if (access.code === "ACCOUNT_DISABLED") {
      await getPool().query("DELETE FROM auth_sessions WHERE user_id = $1", [row.id]).catch(() => null);
    }
    return null;
  }
  await getPool().query("UPDATE auth_sessions SET last_seen_at = now() WHERE token = $1", [value]).catch(() => null);
  return {
    access_token: value,
    expires_at: new Date(row.expires_at).toISOString(),
    user: publicUser(row),
  };
}

/**
 * Whether an account may use the student portal, decided by the same resolver as every other
 * path (accountIdentity.mjs): disabled, missing and misconfigured accounts are refused alike,
 * and a failed lookup throws rather than reading as "allowed".
 */
async function accountAccess(userId: string): Promise<{ ok: true; role: string } | { ok: false; code: string }> {
  const result: any = await resolveAccountIdentity(getPool(), String(userId));
  if (result.ok) {
    noteWarnings(result.identity);
    return { ok: true, role: String(result.identity?.role || "student") };
  }
  return { ok: false, code: String(result.code) };
}

/** Ends every session of a user (password change, disable). */
export async function destroyAllSessions(userId: string) {
  await getPool().query("DELETE FROM auth_sessions WHERE user_id = $1", [String(userId)]);
}

export async function destroySession(token: string | null | undefined) {
  const value = String(token || "").trim();
  if (!value) return;
  await ensureSchema();
  await getPool().query("DELETE FROM auth_sessions WHERE token = $1", [value]);
}

export type SendCode = (number: string, code: string) => Promise<unknown>;

export async function signInUser(
  emailInput: string,
  password: string,
  sendCode?: SendCode,
): Promise<{ session?: AuthSession; mfa?: { challengeId: string; masked: string }; error?: string; status?: number }> {
  await ensureSchema();
  const email = normalizeEmail(emailInput);
  if (!email || !password) return { error: "Email and password are required.", status: 400 };
  // Counted on the name before the @ as well: sign-in matches on it, so changing only the domain must not
  // earn a fresh set of tries against the same account.
  if (!checkRateLimit(`login:${email}`, 8) || !checkRateLimit(`login-name:${emailLocalPart(email)}`, 20)) {
    return { error: "Too many sign-in attempts. Try again in a few minutes.", status: 429 };
  }
  const { user, ambiguous } = await findAuthUser(email);
  if (ambiguous) {
    return { error: "That login matches more than one student. Use your full email address.", status: 400 };
  }
  if (!user || !verifyPassword(password, user.password)) {
    return { error: "Invalid email or password", status: 401 };
  }
  const access = await accountAccess(user.id);
  if (access.ok === false) {
    return access.code === "ACCOUNT_DISABLED"
      ? { error: "This account is disabled. Contact Fly Masters.", status: 403 }
      : { error: "Account access is not configured. Contact Fly Masters.", status: 403 };
  }
  if (access.role !== "student") return { error: "Use the staff portal to sign in to this account.", status: 403 };
  if (needsRehash(user.password)) {
    await getPool().query("UPDATE auth_users SET password = $1 WHERE id = $2", [hashPassword(password), user.id]);
  }
  loginAttempts.delete(`login:${email}`);
  // With WhatsApp sign-in codes on, the session is held back until the code is entered (completeMfaSignIn).
  if (sendCode) {
    const mfa: any = await beginLoginMfa({ pool: getPool(), userId: user.id, role: access.role, send: sendCode });
    if (mfa.error) return { error: mfa.error, status: mfa.status };
    if (mfa.required) return { mfa: { challengeId: mfa.challengeId, masked: mfa.masked } };
  }
  return { session: await createSession(publicUser(user)) };
}

/** The session for a person who has just entered the right WhatsApp code. Same account checks as a password sign-in. */
export async function completeMfaSignIn(userId: string): Promise<{ session?: AuthSession; error?: string; status?: number }> {
  await ensureSchema();
  const found = await getPool().query("SELECT * FROM auth_users WHERE id = $1", [userId]);
  const user = found.rows[0];
  if (!user) return { error: "Wrong or expired code.", status: 400 };
  const access = await accountAccess(user.id);
  if (access.ok && access.role !== "student") return { error: "Use the staff portal to sign in to this account.", status: 403 };
  if (!access.ok) return { error: "This account cannot sign in. Contact Fly Masters.", status: 403 };
  return { session: await createSession(publicUser(user)) };
}

import {activeBranches,placement} from "../lib/branchRouting.mjs";
export async function signUpUser(input: {
  branch_id?: string;
  home_city?: string;
  email: string;
  password: string;
  user_metadata?: Record<string, any>;
  /** Code from a /r/<CODE> link or typed on the sign-up form. Optional. */
  referral_code?: string;
}): Promise<{ session?: AuthSession; error?: string; status?: number }> {
  await ensureSchema();
  const email = normalizeEmail(input.email);
  const password = String(input.password || "");
  const supplied = input.user_metadata?.phone;
  const phone = normalizePhone(supplied);
  if (supplied && !phone) return {error:"Enter a valid mobile number.",status:400};
  const referralCode = String(input.referral_code || "").trim().slice(0, 40);
  const firstName = String(input.user_metadata?.first_name || "").trim();
  const lastName = String(input.user_metadata?.last_name || "").trim();
  if (!validEmail(email)) return { error: "Enter a valid email address.", status: 400 };
  if (!strongPassword(password,email)) return { error: passwordMessage, status: 400 };
  if (!checkRateLimit(`signup:${email}`, 8)) {
    return { error: "Too many sign-up attempts. Try again in a few minutes.", status: 429 };
  }

  // The "registration on hold" switch (Admin settings) is enforced here,
  // not only on the sign-up page.
  const setting = await getPool().query(
    "SELECT data->'value' AS value FROM app_records WHERE table_name = 'system_settings' AND data->>'key' = 'registration_enabled' LIMIT 1",
  ).catch(readOr("system_settings"));
  const reg = setting.rows[0]?.value;
  if (reg && typeof reg === "object" && reg.enabled === false) {
    return { error: String(reg.message || "New registrations are on hold right now."), status: 403 };
  }

  const existing = await getPool().query("SELECT id FROM auth_users WHERE lower(email) = $1 LIMIT 1", [email]);
  if (existing.rows[0]) return { error: "This email or phone is already registered. Sign in or reset your password.", status: 409 };

  const user = {
    id: crypto.randomUUID(),
    email,
    password: hashPassword(password),
    user_metadata: {
      first_name: firstName,
      last_name: lastName,
      ...(phone ? {phone} : {}),
    },
  };

  // Account, profile, role and lead are written together: either all of
  // them exist or none do, so a failure can't leave half a student behind.
  const now = new Date().toISOString();
  const record = (table: string, data: { id: string } & Record<string, unknown>) => ({ table, data: { ...data, created_at: now, updated_at: now } });
  const home_city=String(input.home_city ?? input.user_metadata?.home_city ?? "");
  const routing=placement(await activeBranches(getPool()),{branch_id:input.branch_id ?? input.user_metadata?.branch_id,home_city});
  if(!routing) return {status:400,error:"Choose a branch from the list."};
  const leadId = crypto.randomUUID();
  let linkedLater = false;
  const records = [
    record("profiles", { id: crypto.randomUUID(), user_id: user.id, first_name: firstName, last_name: lastName, phone, student_self_signup: true }),
    record("student_leads", {
      id: leadId, phone, home_city, ...routing,
      user_id: user.id,
      email,
      first_name: firstName,
      last_name: lastName,
      // A signup is a HOT LEAD, not a student. The person found us and registered
      // themselves, which is the strongest intent we get — so they go to the top of the
      // telecaller queue. They only become a student when a telecaller converts them,
      // and only an admin attaches a counselor after that.
      assigned_counselor_id: null,
      assigned_telecaller_id: null,
      lead_source: "student_site",
      entity_type: "lead",
      lead_status: "hot",
      lead_stage: "hot",
      status: "new",
      // The code this person signed up with, stored INSIDE the sign-up transaction. Attribution runs
      // after the commit (a bad code must never block a sign-up), so if that step fails this marker is
      // the only thing left to attribute from. attachReferral clears it when it captures, and
      // recoverPendingReferrals() retries whatever is still marked.
      ...(referralCode ? { referral_code_submitted: referralCode.toUpperCase() } : {}),
    }),
  ];
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO auth_users (id, email, password, user_metadata, normalized_phone) VALUES ($1, $2, $3, $4::jsonb,$5)",
      [user.id, user.email, user.password, JSON.stringify(user.user_metadata),phone]
    );
    // The role is a real row in the same transaction as the account: a signup can never
    // exist without one, and no legacy JSON role record is created.
    await upsertUserRole(client, { userId: user.id, role: "student" });
    // Do not grant ownership of a pre-existing case on an unproved email match.
    const match = await personMatch(client, {email,phone});
    if (match) {
      linkedLater = true;
      const contact = match.data.whatsapp_number || match.data.phone;
      const expected = normalizePhone(contact) || normalizePhone("+"+contact);
      if (match.ambiguous || !expected || (phone && expected !== phone) ||
          (await client.query("SELECT id FROM auth_users WHERE id=$1",[match.data.user_id])).rowCount) {
        await client.query("ROLLBACK");
        return {status:409,error:"This email or phone is already registered. Sign in or reset your password."};
      }
      await client.query("UPDATE auth_users SET user_metadata=user_metadata || jsonb_build_object('pending_case', $2::text,'pending_mobile',$3::text,'pending_referral',$4::text,'pending_city',$5::text) WHERE id=$1",[user.id,match.id,expected,referralCode.toUpperCase(),home_city.trim().slice(0,100)]);
    }
    for (const r of records) {
      if (match && r.table === "student_leads") continue;
      await client.query("INSERT INTO app_records (id, table_name, data,branch_id) VALUES ($1, $2, $3::jsonb,$4)", [r.data.id, r.table, JSON.stringify(r.data),r.table==="student_leads"?routing.branch_id:null]);
    }
    await client.query("COMMIT");
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    if (String(error?.code) === "23505") return { error: "This email or phone is already registered. Sign in or reset your password.", status: 409 };
    throw error;
  } finally {
    client.release();
  }

  // Attribute the referral only after the account is safely committed. This is
  // best-effort on purpose: a bad or expired code must never block a sign-up.
  // attachReferral writes every attempt (accepted or refused) to referral_events.
  //
  // A failure here no longer loses the referral: the code is already on the lead as
  // referral_code_submitted (above), and recoverPendingReferrals() in server/lib/partners.mjs
  // attributes whatever is still marked. Run it after an outage, or from
  // POST /api/referrals/recover.
  if (referralCode && !linkedLater) {
    try {
      await attachReferral(leadId, referralCode, { source: "signup" });
    } catch (error) {
      appLog.error("referral attach failed at sign-up; kept for recovery", error);
    }
  }

  return { session: await createSession(publicUser(user)) };
}

// ---------------------------------------------------------- password reset
//
// "Forgot password": a single-use link, valid for 30 minutes, emailed to the
// account's address. Only a hash of the token is stored. Using it sets the
// new password and signs the account out everywhere.

const RESET_TTL_MS = 30 * 60 * 1000;
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

async function ensureResetTable() {
  await getPool().query(`CREATE TABLE IF NOT EXISTS auth_password_resets (
    token_hash text PRIMARY KEY,
    user_id text NOT NULL,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`);
}

/** Public address used in the emailed link (never taken from the request's Host header alone). */
function siteUrl(fallbackHost?: string) {
  const configured = String(process.env.PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  if (configured) return configured;
  const railway = String(process.env.RAILWAY_PUBLIC_DOMAIN || "").trim();
  if (railway) return `https://${railway}`;
  return fallbackHost ? `http://${fallbackHost}` : "";
}

export async function requestPasswordReset(emailInput: string, fallbackHost?: string): Promise<{ ok?: boolean; error?: string; status?: number }> {
  await ensureSchema();
  const email = normalizeEmail(emailInput);
  if (!validEmail(email)) return { error: "Enter your email address.", status: 400 };
  await ensureResetTable();
  if (!checkRateLimit(`reset:${email}`, 3)) {
    return { error: "A reset link was already requested. Check your inbox (and spam), or try again in a few minutes.", status: 429 };
  }
  if (!isEmailConfigured()) {
    return {
      error: "Password reset by email isn't available yet. Message Fly Masters on WhatsApp at +91 95021 27788 and we'll reset it for you.",
      status: 503,
    };
  }
  await ensureResetTable();
  const found = await getPool().query("SELECT id FROM auth_users WHERE lower(email) = $1 LIMIT 1", [email]);
  const userId = found.rows[0]?.id;
  // Same answer whether or not the account exists, so the form can't be
  // used to find out who has one.
  if (!userId) return { ok: true };
  const token = randomBytes(32).toString("hex");
  await getPool().query(
    "INSERT INTO auth_password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [sha256(token), String(userId), new Date(Date.now() + RESET_TTL_MS).toISOString()],
  );
  const link = `${siteUrl(fallbackHost)}/auth?type=recovery&reset_token=${token}`;
  await sendVerificationEmail({
    to: email,
    subject: "Reset your Fly Masters password",
    text: `Open this link within 30 minutes to choose a new password: ${link}\n\nIf you didn't ask for this, ignore this email — your password stays the same.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px">
      <h2 style="color:#1e40af;margin-bottom:8px">Reset your password</h2>
      <p style="color:#475569">Click the button within 30 minutes to choose a new password. The link works once.</p>
      <p style="padding:12px 0"><a href="${link}" style="background:#2563eb;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Choose a new password</a></p>
      <p style="color:#64748b;font-size:13px">If you didn't ask for this, ignore this email — your password stays the same.</p>
    </div>`,
  });
  return { ok: true };
}

export const whatsappResetEnabled = () => switchCached("student_whatsapp_reset", getPool());

export async function requestMobileReset(phone:string,send:SendCode) {
  if(!whatsappResetEnabled())return {status:404,error:"Unavailable"};
  await ensureResetTable();
  const challengeId=randomBytes(24).toString('hex');
  const code=String(randomInt(100000,1000000));
  const tokenHash=sha256("mobile:"+phone+":"+challengeId+":"+code);
  const result=await getPool().query(`INSERT INTO auth_password_resets(token_hash,user_id,expires_at)
    SELECT $1,u.id,now()+interval '5 minutes' FROM auth_users u
    JOIN user_roles r ON r.user_id=u.id AND r.role='student' AND r.is_active IS NOT FALSE
    WHERE u.normalized_phone=$2 AND EXISTS(SELECT FROM app_records p WHERE p.table_name='profiles'
      AND p.data->>'user_id'=u.id AND p.data->>'whatsapp_verified'='true' AND coalesce(p.data->>'whatsapp_check_skipped','')<>'true'
      AND fm_mobile(p.data->>'whatsapp_number')=$2) RETURNING user_id`,[tokenHash,"+"+phone]);
  if(result.rowCount) {
    try {await send(phone,code);}
    catch {await getPool().query('UPDATE auth_password_resets SET used_at=now() WHERE token_hash=$1',[tokenHash]);}
  }
  return {status:200,challengeId,message:"If eligible, a code will arrive on your verified WhatsApp number."};
}

export async function resetPasswordWithToken(token: string, password: string, verifiedPhone?:string): Promise<{ ok?: boolean; error?: string; status?: number }> {
  await ensureSchema();
  await ensureResetTable();
  if (!password || !strongPassword(password)) return { error: passwordMessage, status: 400 };
  if(!verifiedPhone && String(token).startsWith("mobile:")) return {error:"Invalid reset token.",status:400};
  const hash = sha256(String(token || ""));
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // Claiming the token and using it happen together: a link works once.
    const { rows } = await client.query(
      `UPDATE auth_password_resets SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
          AND ($2::text IS NULL OR EXISTS(SELECT FROM auth_users u JOIN user_roles r ON r.user_id=u.id
            WHERE u.id=auth_password_resets.user_id AND u.normalized_phone=$2 AND r.role='student' AND r.is_active IS NOT FALSE))
        RETURNING user_id`,
      [hash,verifiedPhone || null],
    );
    if (!rows[0]) {
      await client.query("ROLLBACK");
      return { error: "This reset link has expired or was already used. Ask for a new one.", status: 400 };
    }
    const target = await client.query("SELECT email FROM auth_users WHERE id=$1",[rows[0].user_id]);
    if (!strongPassword(password,target.rows[0]?.email)) {
      await client.query("ROLLBACK");
      return {error:passwordMessage,status:400};
    }
    await client.query("UPDATE auth_users SET password = $1 WHERE id = $2", [hashPassword(password), rows[0].user_id]);
    await client.query("DELETE FROM auth_sessions WHERE user_id = $1", [rows[0].user_id]);
    await client.query("COMMIT");
    // Staff sign-ins (refresh tokens) end too: a reset must lock out whoever had the old password.
    await revokeAllForUser(getPool(), rows[0].user_id, "password reset").catch(() => null);
    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function updatePasswordForToken(token: string, password: string) {
  const session = await getSessionByToken(token);
  if (!session) return { error: "Please sign in again.", status: 401 };
  if (!password || !strongPassword(password)) return { error: passwordMessage, status: 400 };
  if (!strongPassword(password,session.user.email)) return {error:passwordMessage,status:400};
  await getPool().query("UPDATE auth_users SET password = $1 WHERE id = $2", [hashPassword(password), session.user.id]);
  // Changing the password signs out every OTHER device, keeping this one.
  await getPool().query("DELETE FROM auth_sessions WHERE user_id = $1 AND token <> $2", [session.user.id, String(token)]);
  await revokeAllForUser(getPool(), session.user.id, "password changed").catch(() => null);
  return { user: session.user };
}

export function readBearerToken(req: { headers?: Record<string, any>; url?: string }) {
  const header = String(req.headers?.authorization || req.headers?.Authorization || "");
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return "";
}
