import {UserFacingError} from "./UserFacingError.mjs";
export const studentUpdatesEnabled = () => process.env.STUDENT_WHATSAPP_UPDATES === "true";
export function requireStudentUpdates() {
  if (!studentUpdatesEnabled()) throw new UserFacingError("Student WhatsApp updates are disabled.");
}
