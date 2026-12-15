/** Only a number on a verified record unlocks web student chat. */
export function hasVerifiedChatPhone(profile, lead) {
  return [profile, lead].some((record) =>
    record?.whatsapp_verified === true &&
    /^\d{10,15}$/.test(String(record.whatsapp_number || "").replace(/\D/g, ""))
  );
}

export const CHAT_VERIFICATION_REQUIRED = {
  code: "WHATSAPP_VERIFICATION_REQUIRED",
  error: "Verify your WhatsApp number before continuing the chat.",
};


export const PORTAL_VERIFICATION_REQUIRED = {
  code: "WHATSAPP_VERIFICATION_REQUIRED",
  error: "Verify your WhatsApp number to access the student portal.",
};

// Bind verification to the signed-in account. A matching email or phone alone is insufficient.
export async function studentPortalAccess(db, userId) {
  const { rows } = await db.query(
    `SELECT table_name, data FROM app_records
      WHERE table_name IN ('profiles','student_leads') AND data->>'user_id'=$1
        AND COALESCE(data->>'merged_into','')=''`, [String(userId)]);
  const verified = rows.some(row => hasVerifiedChatPhone(row.data, null));
  const leads = rows.filter(row => row.table_name === "student_leads");
  const signup = !leads.length || rows.some(row => row.data.student_self_signup === true)
    || leads.some(row => row.data.lead_source === "student_site");
  return { verified, required: signup && !verified };
}
