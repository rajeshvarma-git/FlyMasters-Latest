import { createHash } from "node:crypto";

// Only for UUID storage. Authorization, JSON and audit records use the original
// login. Keep the existing counselor namespace stable across role changes.
export function staffSqlKey(id) {
  if (id == null || id === "") return null;
  const value = String(id);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return value;
  const h = createHash("sha1").update(`counselor:${value}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
