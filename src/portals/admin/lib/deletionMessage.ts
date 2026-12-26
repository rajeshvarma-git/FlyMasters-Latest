/** What the approver is told after an account is deleted: which way the student was told, or that they were not. */
export function deletionMessage(result: { confirmed: boolean; channel?: "email" | "whatsapp" | null }) {
  if (result.confirmed) return result.channel === "whatsapp"
    ? "Account deleted. Confirmation sent by WhatsApp."
    : "Account deleted. Confirmation email sent.";
  if (result.channel === "whatsapp") return "Account deleted. The WhatsApp confirmation could not be sent.";
  if (result.channel === "email") return "Account deleted. Confirmation email could not be sent.";
  return "Account deleted. No confirmation was sent: email is off and the student has no verified WhatsApp number.";
}
