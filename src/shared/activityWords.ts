import { displayRole, isLongId, plainWords } from "./timelineWords";

const labels: Record<string, string> = {
  from: "From", to: "To", kind: "Work", branchId: "Branch", movedToBranchId: "Moved to branch", moved: "Moved", skipped: "Not moved",
  is_active: "Open", newRole: "New role", previousRole: "Old role", student_id: "Student", leadId: "Lead", by: "By", of: "Action",
};
const values: Record<string, string> = { telecalling: "Calling", counseling: "Counseling", true: "Yes", false: "No" };
const roles = new Set(["super_admin", "admin", "branch_head", "counselor", "telecaller", "accountant", "student", "partner"]);
// Kept for the system, no use to a reader.
const hidden = new Set(["batch", "field", "prev", "now", "undo", "id", "from_id", "to_id", "from_name", "to_name", "request", "requestId"]);

/** One line for the owner about a logged action. IDs are replaced by names; an ID with no name is left out. */
export function activityLine(detail: Record<string, unknown>, names: Record<string, string> = {}) {
  const word = (key: string, value: unknown) => {
    const text = String(value ?? "").trim();
    if (!text) return "";
    if (isLongId(text)) return names[text] || "";
    if (names[text]) return names[text];
    if (roles.has(text)) return displayRole(text);
    if (key === "of") return plainWords(text.replaceAll(".", " "));
    return values[text] || (/^[a-z]+(_[a-z]+)+$/.test(text) ? plainWords(text) : text);
  };
  const from = word("from", detail.from ?? detail.from_id), to = word("to", detail.to ?? detail.to_id);
  const change = from && to ? `${from} → ${to}` : from ? `From ${from}` : to ? `To ${to}` : "";
  const rest = Object.entries(detail)
    .filter(([key, value]) => !["from", "to", "reason"].includes(key) && !hidden.has(key) && value !== null && value !== undefined && typeof value !== "object")
    .map(([key, value]) => [labels[key] || plainWords(key.replace(/([a-z])([A-Z])/g, (_, a, b) => a + " " + b.toLowerCase())), word(key, value)])
    .filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`);
  return [change, ...rest, detail.reason ? `Reason: ${word("reason", detail.reason)}` : ""].filter(Boolean).slice(0, 4).join(" · ");
}
