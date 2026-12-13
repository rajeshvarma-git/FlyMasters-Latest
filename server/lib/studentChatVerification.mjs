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
