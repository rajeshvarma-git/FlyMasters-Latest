export const studentUpdatesEnabled = () => process.env.STUDENT_WHATSAPP_UPDATES === "true";
export function requireStudentUpdates() {
  if (!studentUpdatesEnabled()) throw new Error("Student WhatsApp updates are disabled.");
}
