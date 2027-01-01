// Name, phone and counselor details of an employee, changed by a manager.
// The same facts live in several places (sign-in account, profile, counselor login), so they are
// written together in one transaction: every screen and the sign-in code use the new values, or none do.
import crypto from "crypto";
import { UserFacingError } from "./UserFacingError.mjs";
import { decideAccountAction } from "./accessPolicy.mjs";
import { loadAccountTarget } from "./accountTargets.mjs";
import { jsonUpsert, pool, withTransaction } from "./db.mjs";
import { verifyPassword } from "./password.mjs";
import { auditOn } from "./auth.mjs";
import { mfaEnabled, toWhatsAppNumber } from "./loginMfa.mjs";
import { normalizePhone } from "../../src/shared/identity.mjs";

const STAFF = ["super_admin", "admin", "branch_head", "counselor", "telecaller", "accountant"];
const fail = (status, message, code) => {
  throw Object.assign(new UserFacingError(message), { status, code });
};
const last4 = (phone) => (phone ? "…" + String(phone).slice(-4) : "none");

/** Checks the form. Only the fields that were sent are returned. */
export function staffProfileInput(input) {
  const allowed = ["firstName", "lastName", "phone", "bio", "specializations", "languages"];
  if (!input || typeof input !== "object" || Object.keys(input).some((key) => !allowed.includes(key))) fail(400, "Unexpected profile fields.");
  const out = {};
  for (const [key, max] of [["firstName", 80], ["lastName", 80], ["bio", 1000]]) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== "string" || input[key].trim().length > max) fail(400, "Check the name and bio.");
    out[key] = input[key].trim();
  }
  if (out.firstName === "") fail(400, "Enter a first name.");
  if (input.phone !== undefined) {
    out.phone = normalizePhone(input.phone);
    if (!out.phone) fail(400, "Enter a valid Indian mobile number or use + and the country code.");
  }
  if (input.specializations !== undefined) {
    const list = input.specializations;
    if (!Array.isArray(list) || !list.length || list.length > 50 || list.some((v) => typeof v !== "string" || !v.trim() || v.length > 100)) {
      fail(400, "Choose at least one country specialization.");
    }
    out.specializations = [...new Set(list.map((v) => v.trim()))];
  }
  if (input.languages !== undefined) {
    const list = input.languages;
    if (!Array.isArray(list) || list.length > 12 || list.some((v) => typeof v !== "string" || !v.trim() || v.trim().length > 40)) fail(400, "Check the languages.");
    out.languages = [...new Set(list.map((v) => v.trim()))];
  }
  if (!Object.keys(out).length) fail(400, "Nothing to update.");
  return out;
}

/**
 * A staff member changes their own details. The phone receives the sign-in code, so a new number also
 * needs the password: an unlocked computer alone must not be enough. Email, role and branch stay with managers.
 */
export async function saveOwnProfile(req) {
  const { password, ...body } = req.body || {};
  if (body.phone !== undefined) {
    const { rows } = await pool.query("SELECT password FROM auth_users WHERE id = $1", [String(req.user.id)]);
    if (!password || !verifyPassword(String(password), rows[0]?.password || "")) fail(403, "Enter your current password to change the phone number.", "PASSWORD_NEEDED");
  }
  return saveStaffProfile(Object.assign(Object.create(req), { body }), req.user.id, { self: true });
}

export async function saveStaffProfile(req, id, { self = false } = {}) {
  const fields = staffProfileInput(req.body);
  try {
    return await withTransaction(async (client) => {
      const account = (await client.query(
        "SELECT id, email, user_metadata, normalized_phone FROM auth_users WHERE id = $1 FOR UPDATE", [String(id)])).rows[0];
      const target = account && await loadAccountTarget(client, id);
      if (!target) fail(404, "That account does not exist.");
      const decision = self ? { ok: true } : decideAccountAction({
        actor: { id: req.user.id, role: req.user.role, scope: req.scope }, action: "staff.profile.edit", target,
      });
      if (!decision.ok) fail(decision.status, decision.error, decision.code);
      if (!STAFF.includes(target.role)) fail(409, "Only employee profiles can be changed here.");
      if (target.role !== "counselor" && (fields.specializations || (!self && fields.bio !== undefined))) {
        fail(400, "Bio and specializations are for counselors only.");
      }

      const profiles = (await client.query(
        "SELECT id, data FROM app_records WHERE table_name = 'profiles' AND data->>'user_id' = $1 FOR UPDATE", [String(id)])).rows;
      if (profiles.length > 1) fail(409, "This person has more than one profile. Ask support to review it.");
      const portal = target.role === "counselor" ? (await client.query(
        `SELECT c.* FROM counselor_users c WHERE lower(c.email) = lower($1)
           AND NOT EXISTS (SELECT 1 FROM auth_users other WHERE other.id = c.id::text AND other.id <> $2)
         FOR UPDATE`, [account.email, String(id)])).rows : [];
      if (target.role === "counselor" && portal.length !== 1) fail(409, "This counselor's login needs review before it can be edited.");

      const profile = profiles[0]?.data || {};
      const meta = account.user_metadata || {};
      const before = {
        firstName: portal[0]?.first_name || profile.first_name || meta.first_name || "",
        lastName: portal[0]?.last_name || profile.last_name || meta.last_name || "",
        phone: portal[0]?.phone || profile.phone || meta.phone || "",
        bio: portal[0] ? portal[0].bio || "" : profile.bio || "",
        languages: profile.languages || [],
        specializations: portal[0]?.specializations || [],
      };
      const same = (key) => key === "phone"
        ? normalizePhone(before.phone) === fields.phone && account.normalized_phone === fields.phone
        : JSON.stringify(before[key]) === JSON.stringify(fields[key]);
      const changed = Object.keys(fields).filter((key) => !same(key));
      if (!changed.length) return { ok: true, changed };

      const next = { ...before, ...fields };
      const phoneChanged = changed.includes("phone");
      if (phoneChanged) {
        // A staff sign-in code can only reach an Indian mobile, so any other number would lock them out.
        if (!toWhatsAppNumber(fields.phone) && await mfaEnabled(client, target.role)) {
          fail(409, "Staff sign-in codes are on and go to Indian mobile numbers only. Use an Indian number.");
        }
        await client.query("UPDATE auth_users SET normalized_phone = $2 WHERE id = $1", [String(id), fields.phone]);
        // A code already sent to the old number must not work any more.
        await client.query("DELETE FROM app_records WHERE table_name = 'login_challenges' AND data->>'user_id' = $1", [String(id)]);
      }
      const contact = { first_name: next.firstName, last_name: next.lastName, ...(phoneChanged && { phone: fields.phone }) };
      await client.query("UPDATE auth_users SET user_metadata = coalesce(user_metadata, '{}'::jsonb) || $2::jsonb WHERE id = $1",
        [String(id), JSON.stringify(contact)]);
      const now = new Date().toISOString();
      await jsonUpsert("profiles", {
        id: profiles[0]?.id || `profile-${id}`, user_id: String(id), ...contact, updated_at: now,
        ...(changed.includes("languages") && { languages: next.languages }),
        ...(!portal[0] && changed.includes("bio") && { bio: next.bio }),
        // The sign-in code prefers this older field, so it may not keep the previous number.
        ...(phoneChanged && profile.whatsapp_number && { whatsapp_number: fields.phone, whatsapp_verified: false }),
      }, { client, preserveBranch: true });
      if (portal[0]) {
        await client.query(
          "UPDATE counselor_users SET first_name = $2, last_name = $3, phone = $4, bio = $5, specializations = $6 WHERE id = $1",
          [portal[0].id, next.firstName, next.lastName, phoneChanged ? fields.phone : portal[0].phone, next.bio, next.specializations]);
        if (changed.includes("specializations")) {
          await client.query(
            "UPDATE app_records SET data = data || $2::jsonb, updated_at = now() WHERE table_name = 'counselors' AND data->>'user_id' = $1",
            [String(id), JSON.stringify({ specializations: next.specializations, updated_at: now })]);
        }
      }
      if (String(id) !== String(req.user.id)) {
        await jsonUpsert("notifications", {
          id: crypto.randomUUID(), user_id: String(id), title: "Your profile was updated", type: "info", action_url: "", is_read: false, created_at: now,
          message: phoneChanged
            ? `Your phone number is now the one ending ${fields.phone.slice(-4)}. If you did not expect this, tell your manager.`
            : "A manager updated your profile details. If you did not expect this, tell your manager.",
        }, { client });
      }
      await auditOn(client, req, "user.profile_update", "auth_users", id, {
        fields: changed, ...(phoneChanged && { phone_from: last4(before.phone), phone_to: last4(fields.phone) }),
      });
      return { ok: true, changed };
    });
  } catch (error) {
    if (String(error?.code) === "23505") fail(409, "This mobile number already belongs to another login.");
    throw error;
  }
}
