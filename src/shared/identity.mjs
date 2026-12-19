export const normalizeEmail = value => typeof value === "string" ? value.trim().toLowerCase() : "";
export function validEmail(value) {
  const email = normalizeEmail(value);
  const [local, domain] = email.split("@");
  return email.length <= 254 && local.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) &&
    domain.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

export function normalizePhone(input) {
  if (typeof input !== "string" || !/^\+?[0-9 ()-]+$/.test(input.trim())) return null;
  const value = input.trim().replace(/[ ()-]/g, "");
  if (/^0?[6-9]\d{9}$/.test(value)) return "+91" + value.slice(-10);
  if (/^\+?91[6-9]\d{9}$/.test(value)) return "+" + value.replace(/^\+/, "");
  return !value.startsWith("+91") && /^\+[1-9]\d{10,14}$/.test(value) ? value : null;
}

export const passwordMessage = "Use at least 8 characters, not just digits or your email.";
export function strongPassword(value,email="") {
  return typeof value==="string" && value.trim().length>=8 && !/^\d+$/.test(value.trim())
    && normalizeEmail(value)!==normalizeEmail(email);
}
