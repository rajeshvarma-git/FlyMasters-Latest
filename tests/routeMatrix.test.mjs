// ACCESS-03A completion gate: every route has a reviewed action and target-scope rule, and the
// recorded verdicts match what the code actually does.
import test from "node:test";
import assert from "node:assert/strict";
import { readRoutes, callEnd } from "../scripts/access-route-inventory.mjs";
import { classifyAll, SCOPES, VERDICTS } from "../server/lib/routeAccessMatrix.mjs";
import { ACTIONS } from "../server/lib/accessPolicy.mjs";

const routes = readRoutes();
const matrix = classifyAll(routes);
const byKey = new Map(matrix.map((m) => [m.key, m]));

test("the inventory finds the routes (guards against the parser silently finding none)", () => {
  assert.ok(routes.length > 200, `found ${routes.length}`);
  assert.ok(routes.some((r) => r.path === "/__local_db"), "the student app's data API is included");
  assert.ok(routes.some((r) => r.path.startsWith("/api/document-setup")), "array-path routes are included");
  assert.equal(new Set(routes.map((r) => `${r.file} ${r.key}`)).size, routes.length, "no duplicate route in one file");
});

test("every route has an action, a known scope, a known verdict and a note", () => {
  for (const m of matrix) {
    assert.match(m.action, /^[a-z-]+(\.[a-z-]+)+$/, m.key);
    assert.ok(SCOPES.includes(m.scope), `${m.key}: scope ${m.scope}`);
    assert.ok(VERDICTS.includes(m.verdict), `${m.key}: verdict ${m.verdict}`);
    assert.ok(m.note && m.note.length > 8, `${m.key}: note`);
    assert.ok(Array.isArray(m.who) && m.who.length, `${m.key}: who`);
  }
});

test("no route is left unclassified", () => {
  const open = matrix.filter((m) => m.verdict === "needs-review").map((m) => m.key);
  assert.deepEqual(open, [], "review these routes and classify them in server/lib/routeAccessMatrix.mjs");
});

test("every account-management action named by the policy is a real action, and routes use them", () => {
  const used = matrix.map((m) => m.action).filter((a) => a.startsWith("staff.create") || ACTIONS.includes(a));
  for (const a of ACTIONS) assert.ok(used.includes(a), `no route is mapped to ${a}`);
});

test("'enforced' is only claimed where the code applies scope (or the account policy / Super Admin guard does)", () => {
  const policyKeys = new Set(["PUT /api/users/:id/role", "PUT /api/users/:id/password", "PUT /api/users/:id/branches", "PUT /api/users/:id/profile", "POST /api/users"]);
  for (const m of matrix.filter((x) => x.verdict === "enforced")) {
    const r = routes.find((x) => x.key === m.key);
    const ok = r.scoped || policyKeys.has(m.key) || m.scope === "super-only" || m.scope === "viewer-policy";
    assert.ok(ok, `${m.key} is marked enforced but no scope check was found in its handler`);
  }
});

test("'gap' routes really lack a check: when one is fixed this test fails until the matrix is updated", () => {
  for (const m of matrix.filter((x) => x.verdict === "gap")) {
    const r = routes.find((x) => x.key === m.key);
    assert.equal(r.scoped, false, `${m.key} now applies scope: change its verdict to 'enforced' in routeAccessMatrix.mjs`);
  }
});

test("each gap names the problem so it can be fixed, and the count is the known backlog", () => {
  const gaps = matrix.filter((m) => m.verdict === "gap");
  assert.ok(gaps.every((g) => g.note.length > 15));
  assert.equal(gaps.length, 0, "a gap was added: fix it, or record it here together with the matrix");
});

test("Super Admin-only routes are limited to Super Admin by their guard", () => {
  for (const m of matrix.filter((x) => x.scope === "super-only")) assert.deepEqual(m.who, ["super_admin"], m.key);
});

test("routes reachable without sign-in are exactly the known public ones", () => {
  const open = matrix.filter((m) => m.who.length === 1 && m.who[0] === "public").map((m) => m.key).sort();
  assert.deepEqual(open, [
    // /api/version is open on purpose (milestone 3.1): confirming which commit a host serves is
    // something anyone on the team does without an account, and for a public repository the commit is
    // public anyway. It reports the commit, branch, environment name and schema version only.
    "GET /__auth", "GET /__public_media", "GET /api/health", "GET /api/health", "GET /api/public/branches",
    "GET /api/public/universities", "GET /api/public/universities/courses", "GET /api/referral/:code",
    "GET /api/version", "GET /health", "GET /ready",
    // Refresh and sign-out are open because the access token is exactly what the caller cannot
    // present: refresh is called BECAUSE it expired, and sign-out has to work after it has. The
    // refresh token is the credential in both, it is single-use, and reuse revokes the whole sign-in
    // (milestone 1.3, tests/refreshRotation.db.test.mjs). Sign-out answers ok for an unknown token
    // rather than confirming whether one is real.
    "POST /api/auth/refresh", "POST /api/auth/signout", "POST /api/public/contact",
    "POST /__auth", "POST /api/auth/signin", "POST /api/auth/mfa/verify", "POST /api/auth/mfa/resend", "POST /api/auth/signup", "POST /api/auth/telecaller-signup",
    "POST /api/counselor/auth/send-verification-code", "POST /api/counselor/auth/signup",
    // The demo: the secret link is the credential (only its fingerprint is kept, it expires, Super Admin can end it),
    // and it opens made-up people only (tests/demoAccess.db.test.mjs).
    "POST /api/demo/open", "POST /api/demo/enter",
  ].sort());
});

// ---------- regression: a neighbouring helper must never decide a route's classification ----------

test("callEnd stops at the route's own closing parenthesis, through strings, comments and templates", () => {
  const src = 'router.post("/a)", auth, async (req, res) => {\n  // ) not a close\n  const q = `x ${fn(1, "(")} )`;\n  res.json({ s: "}" });\n});\nfunction helper(req) { return req.scope; }\n';
  const end = callEnd(src, 0);
  assert.equal(src.slice(end), ";\nfunction helper(req) { return req.scope; }\n");
});

test("POST /api/salary is judged by its own text: its check is inside the handler, not in a helper defined after it", () => {
  const salary = routes.find((r) => r.key === "POST /api/salary");
  assert.equal(salary.scoped, true, "the salary handler checks the counselor's branch");
  assert.equal(byKey.get("POST /api/salary").verdict, "enforced");
  assert.equal(byKey.get("POST /api/leads/bulk-assign-telecaller").verdict, "enforced", "scoped in the first 03B follow-up batch");
});

test("routes marked as regression-tested name a test file that exists and mentions the route's handler", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const { TESTED_ROUTES } = await import("../server/lib/routeAccessMatrix.mjs");
  assert.ok(Object.keys(TESTED_ROUTES).length >= 5);
  for (const [key, file] of Object.entries(TESTED_ROUTES)) {
    assert.ok(existsSync(file), `${key}: ${file} is missing`);
    const path = key.split(" ")[1];
    assert.ok(readFileSync(file, "utf8").includes(path), `${key} is not exercised by ${file}`);
  }
});
