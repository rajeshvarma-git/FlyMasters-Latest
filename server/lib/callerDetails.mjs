import {leadError} from "../../src/shared/leadFields.mjs";
import {UserFacingError} from "./UserFacingError.mjs";
import { personMatch } from "./personMatch.mjs";
import { normalizePhone, normalizeEmail, validEmail } from "../../src/shared/identity.mjs";
import { withTransaction } from "./db.mjs";

function fail(status, message) {
  throw Object.assign(new UserFacingError(message), { status });
}

// Study answers live in the plan of the lead and in the student's own profile, never as columns of the lead.
const STUDY_KEYS = ["home_city", "highest_qualification", "completion_year", "english_test", "target_degree", "preferred_intake", "study_budget"];
const DEGREES = ["Bachelors", "Masters", "Diploma", "PhD", "Certificate", "Other"];

export function callerDetails(input) {
  const keys = ["phone", "field_of_interest", "preferred_countries", "academic_score", "first_name", "last_name", "email", ...STUDY_KEYS];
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
  if (fields.target_degree && !DEGREES.includes(fields.target_degree)) fail(400, "Choose the degree from the list.");
  const invalid=leadError(Object.fromEntries(Object.entries(input).filter(([key]) => !STUDY_KEYS.includes(key))));
  if(invalid) fail(400,invalid);
  const list = input.preferred_countries;
  if (!Array.isArray(list) || list.length > 50 || list.some(c => typeof c !== "string" || !c.trim() || c.length > 100)) {
    fail(400, "Enter destinations separated by commas.");
  }
  fields.preferred_countries = [...new Map(list.map(c => [c.trim().toLowerCase(), c.trim()])).values()];
  return fields;
}

const WORDS = { first_name: "First name", last_name: "Last name", phone: "Phone", email: "Email", field_of_interest: "Subject", academic_score: "Marks",
  preferred_countries: "Countries", home_city: "Home city", highest_qualification: "Qualification", completion_year: "Year finished", english_test: "English test",
  target_degree: "Degree wanted", preferred_intake: "Start", study_budget: "Yearly budget" };
export async function saveCallerDetails(owned, input, actor = null) {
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
    const plan = Object.fromEntries(STUDY_KEYS.filter((key) => key in fields).map((key) => [key, fields[key]]));
    for (const key of STUDY_KEYS) delete fields[key];
    if ("target_degree" in plan) plan.degree_level = plan.target_degree;
    const { preferred_countries, field_of_interest, ...contact } = fields;
    const study = { interested_countries: preferred_countries, study_country_answer: preferred_countries[0] || "", ...plan };
    if (field_of_interest !== undefined) study.course_preferences = field_of_interest;
    const patch = { ...fields, updated_at, preferences: { ...lead.preferences, ...study } };
    if ("highest_qualification" in plan) patch.current_qualification = plan.highest_qualification;
    if (field_of_interest !== undefined) patch.stream_or_program = field_of_interest;
    const update = (id, data) => client.query(
      "UPDATE app_records SET data=data || $2::jsonb, updated_at=now() WHERE id=$1", [id, JSON.stringify(data)]);
    await update(row.id, patch);
    if (profiles.length) await update(profiles[0].id, { ...contact, ...study, updated_at });
    // Mirror the legacy SQL row only when its primary key is the same lead.
    const keys = Object.keys(fields);
    await client.query(`UPDATE student_leads SET ${keys.map((key,i) => key+"=$"+(i+2)).join(", ")}
      WHERE id::text=$1`, [row.id, ...Object.values(fields)]);
    const was = { ...lead, ...lead.preferences, highest_qualification: lead.current_qualification };
    const text = (value) => (Array.isArray(value) ? value.join(", ") : String(value ?? "").trim());
    const changed = Object.keys({ ...fields, ...plan }).filter((key) => key !== "degree_level" && text({ ...fields, ...plan }[key]) !== text(was[key]));
    if (changed.length) await client.query("SELECT activity_add($1,$2,'details',$3,$4,clock_timestamp(),$5::jsonb,NULL,true)",
      [row.id, row.branch_id, actor?.id ? String(actor.id) : null, actor?.role || null, JSON.stringify({ text: changed.map((key) => WORDS[key] || key).join(", ") })]);
    return { ...fields, ...plan };
  });
}
