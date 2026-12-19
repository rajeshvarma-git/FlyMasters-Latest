export const normalizeEmail = value => typeof value === "string" ? value.trim().toLowerCase() : "";
export function validEmail(value) {
  const email = normalizeEmail(value);
  const [local, domain] = email.split("@");
  return email.length <= 254 && local.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) &&
    domain.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}
