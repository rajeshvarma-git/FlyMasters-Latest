// A manager corrects the name or phone of a lead or student who has no login yet.
// Once the person has a login or a verified WhatsApp number, only they can change it, by verifying the new one.
import { UserFacingError } from "./UserFacingError.mjs";
import { activityActor, withTransaction } from "./db.mjs";
import { auditOn } from "./auth.mjs";
import { branchInScope } from "./scopeGuards.mjs";
import { personMatch } from "./personMatch.mjs";
import { normalizePhone } from "../../src/shared/identity.mjs";

const fail = (status, message, code) => {
  throw Object.assign(new UserFacingError(message), { status, code });
};

export async function saveLeadContact(req, id) {
  const input = req.body || {};
  if (Object.keys(input).some((key) => !["first_name", "last_name", "phone"].includes(key))) fail(400, "Unexpected lead fields.");
  const patch = {};
  for (const key of ["first_name", "last_name"]) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== "string" || input[key].trim().length > 80) fail(400, "Check the name.");
    patch[key] = input[key].trim();
  }
  if (patch.first_name === "") fail(400, "Enter a first name.");
  if (input.phone !== undefined) {
    patch.phone = normalizePhone(input.phone);
    if (!patch.phone) fail(400, "Enter a valid Indian mobile number or use + and the country code.");
  }
  return withTransaction(async (client) => {
    await activityActor(client, req);
    const row = (await client.query(
      "SELECT id, data, branch_id FROM app_records WHERE table_name = 'student_leads' AND id = $1 FOR UPDATE", [String(id)])).rows[0];
    if (!row || row.data.merged_into) fail(404, "That lead could not be found.");
    if (!branchInScope(req.scope, row.branch_id)) fail(403, "That lead is outside the branches you manage.", "OUT_OF_SCOPE");
    const lead = row.data;
    const login = lead.user_id && (await client.query("SELECT 1 FROM auth_users WHERE id = $1", [String(lead.user_id)])).rowCount;
    if (login) fail(409, "This person has a login. They change their own details in the student app.");
    const old = normalizePhone(lead.phone) || lead.phone || "";
    for (const key of Object.keys(patch)) if (patch[key] === (key === "phone" ? lead.phone : lead[key] || "")) delete patch[key];
    if (!Object.keys(patch).length) return { ok: true, changed: [] };
    const changed = Object.keys(patch);
    if (patch.phone) {
      if (lead.whatsapp_verified || lead.lead_source === "whatsapp") fail(409, "This number comes from their own WhatsApp, so it cannot be edited here.");
      if (await personMatch(client, { phone: patch.phone }, row.id)) fail(409, "Possible duplicate. That number is already on another lead or student.");
      // Sign-up and chat prefer this field, so it may not keep the previous number.
      if (lead.whatsapp_number) patch.whatsapp_number = patch.phone;
    }
    await client.query("UPDATE app_records SET data = data || $2::jsonb, updated_at = now() WHERE id = $1",
      [row.id, JSON.stringify({ ...patch, updated_at: new Date().toISOString() })]);
    await client.query(`UPDATE student_leads SET ${changed.map((key, i) => `${key} = $${i + 2}`).join(", ")} WHERE id::text = $1`,
      [row.id, ...changed.map((key) => patch[key])]);
    await auditOn(client, req, "lead.contact_update", "student_leads", row.id, {
      fields: changed, ...(patch.phone && { phone_from: old ? "…" + old.slice(-4) : "none", phone_to: "…" + patch.phone.slice(-4) }),
    });
    return { ok: true, changed };
  });
}
