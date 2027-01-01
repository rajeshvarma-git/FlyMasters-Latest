// ACCESS-03A: the reviewed action and target-scope rule for every HTTP route.
//
// The route list itself comes from scripts/access-route-inventory.mjs (read from the source), so a
// new route cannot slip in unclassified: tests/routeMatrix.test.mjs fails until it is reviewed here.
// Verdicts were set by reading each handler; they are statements to keep true, and the test checks
// them against the code (an "enforced" route must really apply scope, a "gap" route must still lack it).
//
// scope (what the route's TARGET is, and so what limits the caller):
//   public           no sign-in
//   own              the caller's own records only (student, partner, telecaller, counselor self-service)
//   branch           rows belong to a branch; the caller must be limited to branches they hold
//   global-config    settings and catalogs shared by every branch (not branch-owned data)
//   super-only       Super Admin only
//   viewer-policy    the student app's generic data API, decided by server/student/dataPolicy.ts
// verdict:
//   enforced         the handler limits the caller (detected in code, or via the account policy)
//   ok               nothing branch-owned is reachable, or access is the caller's own
//   gap              branch-owned data or action with NO branch check: must be fixed (03B follow-up)
//   decision         shared configuration that any Admin/Branch Head can still change: owner must decide
//   needs-review     could not be classified from the code alone

export const SCOPES = ["public", "own", "branch", "global-config", "super-only", "viewer-policy"];
export const VERDICTS = ["enforced", "ok", "gap", "decision", "needs-review"];

// Account management is decided by server/lib/accessPolicy.mjs (ACCESS-03B).
const POLICY = {
  "PUT /api/users/:id/role": "staff.role.change",
  "PUT /api/users/:id/password": "staff.password.reset",
  "PUT /api/users/:id/branches": "staff.branches.change",
  "PUT /api/users/:id/profile": "staff.profile.edit",
  "POST /api/users": "staff.create",
};

// Explicit action names that are not just "<area>.read|write".
const ACTION_OVERRIDES = {
  ...POLICY,
  "POST /api/branches": "branch.create",
  "PATCH /api/branches/:id": "branch.update",
  "POST /api/counselors/:id/remove": "staff.remove",
  "POST /api/telecallers/:id/remove": "staff.remove",
  "POST /api/users/:id/suspend": "staff.suspend",
  "POST /api/users/:id/restore": "staff.restore",
  "PUT /api/partners/:id/login": "partner.login.set",
  "PATCH /api/leads/:id/contact": "lead.contact.edit",
  "POST /api/leads/:id/branch": "lead.branch.move",
  "POST /api/leads/import": "lead.import",
  "POST /api/leads/:id/reopen": "lead.reopen",
  "POST /api/leads/bulk-assign": "lead.assign",
  "POST /api/leads/bulk-assign-telecaller": "lead.assign",
  "POST /api/admin/delete/:kind/:id": "record.delete",
};

// Branch-owned data or actions that no branch check protects today (found by reading each handler).
// Empty since ACCESS-03B batch 3: a new entry here must be a real, recorded gap.
const GAPS = {};


// Shared configuration changeable by Admin/Branch Head: not branch data, but it affects every branch.
const DECISION_PREFIXES = ["/api/comms/templates", "/api/comms/rules", "/api/comms/reminders", "/api/comms/events", "/api/comms/auto-response",
  "/api/config/", "/api/checklists", "/api/universities", "/api/admin/", "/api/alerts/raise", "/api/knowledge"];

const AREAS = [
  ["/__", "student-data"], ["/api/case", "case"], ["/api/comms", "comms"], ["/api/config", "config"], ["/api/students", "student"],
  ["/api/student-checklist-items", "student"], ["/api/leads", "lead"], ["/api/telecaller", "telecaller"], ["/api/counselor", "counselor"],
  ["/api/document-setup", "document"], ["/api/documents", "document"], ["/api/applications", "application"], ["/api/leave", "hr"],
  ["/api/salary", "hr"], ["/api/hr", "hr"], ["/api/finance", "finance"], ["/api/partners", "partner"], ["/api/partner", "partner"],
  ["/api/branches", "branch"], ["/api/team-status", "team"], ["/api/notifications", "notification"], ["/api/system", "system"], ["/api/whatsapp", "whatsapp"],
  ["/api/university", "university"], ["/api/admin", "university"], ["/api/checklists", "checklist"], ["/api/alerts", "alert"],
  ["/api/knowledge", "knowledge"], ["/api/state", "state"], ["/api/auth", "auth"], ["/api/me", "me"], ["/api/referral", "referral"],
  ["/health", "health"], ["/ready", "health"], ["/api/health", "health"], ["/api/version", "health"], ["/api/users", "staff"], ["/api/counselors", "staff"], ["/api/telecallers", "staff"],
];
const area = (path) => (AREAS.find(([p]) => path.startsWith(p)) || [null, "other"])[1];

const ADMINISH = ["admin", "super_admin", "branch_head", "accountant"];

// Routes whose scope is not just detected in the code but proven by handler-level tests that cover a
// permitted caller, a forbidden caller (nothing written) and the unrestricted callers.
export const TESTED_ROUTES = {
  "GET /api/case/inbox": "tests/adminScopeFollowup.test.mjs",
  "GET /api/lead-activity/:id": "tests/leadAssignmentAuthz.db.test.mjs",
  "GET /api/case/lead/:leadId/preferences": "tests/staffPreferences.db.test.mjs",
  "GET /api/case/lead/:leadId": "tests/adminScopeFollowup.test.mjs",
  "POST /api/case/lead/:leadId/messages": "tests/adminScopeFollowup.test.mjs",
  "POST /api/case/lead/:leadId/messages/:messageId/review": "tests/adminScopeFollowup.test.mjs",
  "POST /api/notifications": "tests/adminScopeFollowup.test.mjs",
};

// Shared-setting routes whose launch ruling is "unchanged" in docs/release/permission-matrix.md. The ruling holds only
// while the route is open to exactly these roles: if the guard changes, the route goes back to "decision".
const AS = ["admin", "super_admin"];
const STAFF_ALL = ["admin", "super_admin", "branch_head", "counselor", "telecaller", "accountant"];
const FROZEN_RULINGS = {
  "POST /api/comms/templates": { who: AS, note: "template authors are Admin and Super Admin; approval is Super Admin only" },
  "PATCH /api/comms/templates/version/:id": { who: AS, note: "template authors are Admin and Super Admin; approval is Super Admin only" },
  "POST /api/comms/templates/:familyId/revise": { who: AS, note: "template authors are Admin and Super Admin; approval is Super Admin only" },
  "POST /api/comms/templates/version/:id/submit": { who: STAFF_ALL, note: "any staff role may submit a draft for approval; it changes nothing until a Super Admin approves" },
  "POST /api/comms/templates/version/:id/preview": { who: STAFF_ALL, note: "preview renders a template and saves nothing" },
  "PUT /api/comms/auto-response": { who: STAFF_ALL, note: "a non-admin can change only their own auto-reply (handler, regression-tested in tests/autoResponseScope.test.mjs)" },
  "POST /api/alerts/raise": { who: AS, note: "Admin and Super Admin may raise a system alert" },
  "POST /api/checklists": { who: AS, note: "company document checklist: Admin and Super Admin, not Branch Head (tests/adminOnly.test.mjs)" },
  "PATCH /api/checklists/:id": { who: AS, note: "company document checklist: Admin and Super Admin, not Branch Head (tests/adminOnly.test.mjs)" },
  "POST /api/knowledge": { who: ["any signed-in"], note: "the handler refuses everyone except Admin and Super Admin (EDIT_ROLES in knowledge.mjs)" },
  "PUT /api/knowledge/:id": { who: ["any signed-in"], note: "the handler refuses everyone except Admin and Super Admin (EDIT_ROLES in knowledge.mjs)" },
  "DELETE /api/knowledge/:id": { who: ["any signed-in"], note: "the handler refuses everyone except Admin and Super Admin (EDIT_ROLES in knowledge.mjs)" },
  "PUT /api/admin/universities/:id/info": { who: AS, note: "university information pages: Admin and Super Admin" },
  "POST /api/admin/universities/:id/info/publish": { who: AS, note: "university information pages: Admin and Super Admin" },
  "POST /api/admin/universities/:id/info/unpublish": { who: AS, note: "university information pages: Admin and Super Admin" },
  "POST /api/admin/universities/:id/assets": { who: AS, note: "university information pages: Admin and Super Admin" },
};

/** route = { key, method, path, who: [roles], scoped: boolean } from the inventory. */
export function classifyRoute(route) {
  const { key, method, path, who, scoped } = route;
  const action = ACTION_OVERRIDES[key] || `${area(path)}.${method === "GET" ? "read" : "write"}`;
  const base = { key, action, who };

  if (who.length === 1 && who[0] === "public") return { ...base, scope: "public", verdict: "ok", note: "no sign-in; no account or branch data" };
  if (path.startsWith("/__")) {
    if (key === "POST /__local_db") {
      return { ...base, scope: "viewer-policy", verdict: "enforced", note: "decided by dataPolicy.ts (scoped Admin: owned records, assignees, branch moves, account links) and by the database write itself: a record id may only replace a record of its own type (409 RECORD_TYPE_CONFLICT, whole batch rolled back) and the SQL branch is stored with the JSON; PostgreSQL-tested in tests/dataApiRecordTypes.db.test.mjs and tests/appRecordsBranch.db.test.mjs" };
    }
    return path === "/__public_media"
      ? { ...base, scope: "public", verdict: "ok", note: "public images only; student documents are never served here" }
      : { ...base, scope: "viewer-policy", verdict: path === "/__auth" ? "ok" : "enforced", note: "decided by dataPolicy.ts; Super Admin (and Admin while ADMIN_ALL_BRANCHES is enabled) is a global viewer, a scoped Admin reaches only the students of their branches (tests/adminScopeFollowup.test.mjs), everyone else is judged by student ownership" };
  }
  if (POLICY[key]) return { ...base, scope: "branch", verdict: "enforced", note: "checked by accessPolicy.mjs before any write (self-change, whole target scope, privileged roles, delegation)" };
  if (who.length === 1 && who[0] === "super_admin") return { ...base, scope: "super-only", verdict: "enforced", note: "Super Admin only" };
  if (GAPS[key]) return { ...base, scope: key.includes("/branches") ? "global-config" : "branch", verdict: "gap", note: GAPS[key] };

  const adminish = who.some((w) => ADMINISH.includes(w));
  if (!adminish && !who.includes("any signed-in")) {
    return { ...base, scope: "own", verdict: "ok", note: `${who.join("/")} self-service: limited to the caller's own records or assignments (not changed by ACCESS-03)` };
  }
  if (scoped && key==="POST /api/contact-reviews/:id")
    return {...base,scope:"branch",verdict:"enforced",note:"Head Office review access and current match scope checked in contactReviews (publicIntake.db.test.mjs)"};
  if (/^\/api\/transfers(\/|$)/.test(path))
    return {...base,scope:"own",verdict:"ok",note:"the caller's own work, their own request or one waiting for them; Admin and Branch Head only for records of their branches (step4Transfers.db.test.mjs)"};
  if (scoped && (key==="GET /api/branch-routing" || key==="POST /api/leads/:id/branch"))
    return {...base,scope:"branch",verdict:"enforced",note:"branchMoves checks Head Office review or both branch memberships (branchRouting.db.test.mjs)"};
  if (scoped) return { ...base, scope: "branch", verdict: "enforced", note: TESTED_ROUTES[key] ? `branch scope applied in the handler; permitted and forbidden access regression-tested in ${TESTED_ROUTES[key]}` : "branch scope applied in the handler (detected in code)" };
  const frozen = FROZEN_RULINGS[key];
  if (frozen && frozen.who.length === who.length && frozen.who.every((r) => who.includes(r))) {
    return { ...base, scope: "global-config", verdict: "ok", note: `launch ruling (docs/release/permission-matrix.md): ${frozen.note}` };
  }
  if (DECISION_PREFIXES.some((p) => path.startsWith(p)) && method !== "GET") {
    return { ...base, scope: "global-config", verdict: "decision", note: "shared setting, writable by every Admin/Branch Head in the list; owner must decide who may change it" };
  }
  if (DECISION_PREFIXES.some((p) => path.startsWith(p)) || /^\/api\/(university-catalog|university-programs|university-info)/.test(path) || path === "/api/branches/suggest-code" || path === "/api/config/statuses") {
    return { ...base, scope: "global-config", verdict: "ok", note: "reads shared configuration, not branch-owned data" };
  }
  if (path.startsWith("/api/case/me") || key === "POST /api/comms/escalations" || key === "GET /api/comms/escalations/mine" || key === "GET /api/comms/auto-response/resolve" || path.startsWith("/api/notifications/read") || path.startsWith("/api/alerts/") || path === "/api/me" || path.startsWith("/api/me/") || key === "POST /api/auth/signout-everywhere" || path.startsWith("/api/student/")) {
    return { ...base, scope: "own", verdict: "ok", note: "the caller's own records" };
  }
  return { ...base, scope: "branch", verdict: "needs-review", note: "admin-reachable and no scope check detected; read the handler and classify" };
}

export const classifyAll = (routes) => routes.map(classifyRoute);
