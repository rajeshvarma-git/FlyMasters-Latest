import {leadError} from "../../src/shared/leadFields.mjs";
import {UserFacingError} from "./UserFacingError.mjs";
import { personMatch } from "./personMatch.mjs";
import { normalizePhone, normalizeEmail, validEmail } from "../../src/shared/identity.mjs";
import { withTransaction } from "./db.mjs";

function fail(status, message) {
  throw Object.assign(new UserFacingError(message), { status });
}

export function callerDetails(input) {
  const keys = ["phone", "field_of_interest", "preferred_countries", "academic_score", "first_name", "last_name", "email"];
  if (!input || Object.keys(input).some(k => !keys.includes(k))) fail(400, "Unexpected lead fields.");
  const fields = {};
  for (const key of keys) {
    if (!(key in input) || key === "preferred_countries") continue;
    if (typeof input[key] !== "string" || input[key].length > 200) fail(400, "Check the lead details.");
    fields[key] = input[key].trim();
  }
  if (fields.email !== undefined) {
    fields.email = normalizeEmail(fields.email);
    if (fields.email && !validEmail(fields.email)) fail(400, "Enter a correct email.");
  }
  const invalid=leadError(input);
  if(invalid) fail(400,invalid);
  const list = input.preferred_countries;
  if (!Array.isArray(list) || list.length > 50 || list.some(c => typeof c !== "string" || !c.trim() || c.length > 100)) {
    fail(400, "Enter destinations separated by commas.");
  }
  fields.preferred_countries = [...new Map(list.map(c => [c.trim().toLowerCase(), c.trim()])).values()];
  return fields;
}

export async function saveCallerDetails(owned, input) {
  const fields = callerDetails(input);
  return withTransaction(async client => {
    const uid = owned.user_id ? String(owned.user_id) : null;
    if (uid) await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [uid]);
    const { rows } = await client.query(
      `SELECT id, table_name, data, branch_id FROM app_records
       WHERE (table_name='student_leads' AND id=$1) OR (table_name='profiles' AND data->>'user_id'=$2)
       ORDER BY id FOR UPDATE`, [owned.id, uid]);
    const row = rows.find(r => r.table_name === "student_leads");
    const lead = row?.data;
    if (!lead || lead.merged_into || lead.entity_type === "student" || lead.lead_status === "converted" ||
        lead.lead_stage === "converted" || lead.assigned_telecaller_id !== owned.assigned_telecaller_id ||
        String(row.branch_id || "") !== String(owned.branch_id || "") || String(lead.user_id || "") !== (uid || "")) {
      fail(409, "This lead changed. Refresh before editing.");
    }
    if (fields.phone !== undefined && normalizePhone(fields.phone)!==normalizePhone(lead.phone)) {
      if (lead.whatsapp_verified || (uid && (await client.query("SELECT 1 FROM auth_users WHERE id=$1",[uid])).rowCount))
        fail(409,"Use the account verification flow to change this number.");
      if (await personMatch(client,{phone:normalizePhone(fields.phone)},row.id)) fail(409,"Possible duplicate. Check the existing lead.");
    }
    if (fields.email !== undefined && fields.email !== normalizeEmail(lead.email)) {
      // The email is how a student signs in, so an account keeps its own.
      if (uid && (await client.query("SELECT 1 FROM auth_users WHERE id=$1",[uid])).rowCount)
        fail(409,"This person has an account. Only they can change the email.");
      if (!fields.email) fail(400,"Enter the email.");
      if (await personMatch(client,{email:fields.email},row.id)) fail(409,"This email belongs to another lead or student.");
    }
    const profiles = rows.filter(r => r.table_name === "profiles" && !r.data.merged_into);
    if (profiles.length > 1) fail(409, "Multiple profiles need review.");
    const updated_at = new Date().toISOString();
    const { preferred_countries, field_of_interest, ...contact } = fields;
    const study = { interested_countries: preferred_countries, study_country_answer: preferred_countries[0] || "" };
    if (field_of_interest !== undefined) study.course_preferences = field_of_interest;
    const patch = { ...fields, updated_at, preferences: { ...lead.preferences, ...study } };
    if (field_of_interest !== undefined) patch.stream_or_program = field_of_interest;
    const update = (id, data) => client.query(
      "UPDATE app_records SET data=data || $2::jsonb, updated_at=now() WHERE id=$1", [id, JSON.stringify(data)]);
    await update(row.id, patch);
    if (profiles.length) await update(profiles[0].id, { ...contact, ...study, updated_at });
    // Mirror the legacy SQL row only when its primary key is the same lead.
    const keys = Object.keys(fields);
    await client.query(`UPDATE student_leads SET ${keys.map((key,i) => key+"=$"+(i+2)).join(", ")}
      WHERE id::text=$1`, [row.id, ...Object.values(fields)]);
    return fields;
  });
}
