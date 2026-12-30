/**
 * Test phone numbers, for testing before launch without WhatsApp messages.
 *
 * While the Super Admin's "Test phone numbers" switch is on, +91 60000 00000 to +91 60000 00999 can finish the
 * number check with their own last 6 digits as the code. No message is sent to them. Every other number still
 * gets a real code, so nobody can claim another person's record. The switch is off by default.
 */
import { switchOn } from "./switches.mjs";

export const TEST_SWITCH = "test_phone_numbers";
export const isTestNumber = (phone) => /^\+?916000000\d{3}$/.test(String(phone || ""));

/** The code of a test number while the switch is on, otherwise null. */
export async function testCode(pool, phone) {
  return isTestNumber(phone) && await switchOn(pool, TEST_SWITCH) ? String(phone).slice(-6) : null;
}
