import { normalizePhone } from "./identity.mjs";
// Meta expects digits only on the wire.
export function studentOtpPhone(input: unknown): string | null {
  return normalizePhone(input)?.slice(1) ?? null;
}
