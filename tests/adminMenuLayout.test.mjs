import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const { StaticRouter } = createRequire(import.meta.url)("react-router-dom");

// The real AdminLayout, bundled the way Vite does, with the session, records and network replaced.
// What a test wants the person to be, and the records they have, is set on globalThis.menuFixture.
const stubs = {
  "@admin/context/AuthContext": "export const useAuth=()=>({user:{role:globalThis.menuFixture.role,firstName:'QA',lastName:'Person',email:'qa@example.test'},signOut(){}});",
  "@admin/lib/store": "export const useAdminStore=()=>globalThis.menuFixture.store; export const refreshStore=async()=>{};",
  "@admin/lib/api": "export const api=()=>new Promise(()=>{});",
  "@sentry/react": "export const captureException=()=>{};",
  "@admin/components/NotificationBell": "export default function NotificationBell(){return null}",
  "@shared/components/AlertCenter": "export default function AlertCenter(){return null}",
  "@shared/lib/useCaseUnread": "export const useCaseUnread=()=>globalThis.menuFixture.unread;",
  "@shared/ReleaseUI": "export const useFeature=()=>globalThis.menuFixture.hr; export const ReleaseBadge=()=>null; export const ReleaseGate=({children})=>children;",
};
const result = await build({
  stdin: { resolveDir: fileURLToPath(new URL("../src/portals/admin/admin/", import.meta.url)), contents: 'export {default as AdminLayout} from "./AdminLayout";' },
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", loader: { ".css": "empty" },
  external: ["react", "react-dom", "react-router-dom", "lucide-react"],
  define: { "import.meta.env": "{}" },
  plugins: [{ name: "menu-fixtures", setup(b) {
    b.onResolve({ filter: /^@(admin|shared|sentry)\// }, (args) => (stubs[args.path] ? { path: args.path, namespace: "stub" } : undefined));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (args) => ({ contents: stubs[args.path], loader: "jsx" }));
  } }],
});
const mod = { exports: {} };
new Function("module", "exports", "require", result.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));

const lead = (extra) => ({ id: Math.random().toString(36), status: "new", ...extra });
const records = {
  phase: "loading", error: "", temporaryCoverage: [],
  documents: [{ status: "uploaded" }, { status: "pending" }, { status: "approved" }],
  leave: [{ status: "pending" }, { status: "approved" }],
  // Two open leads with no owner, and three converted students with no counselor.
  leads: [lead({}), lead({}), ...[1, 2, 3].map(() => lead({ entity_type: "student", lead_status: "converted", status: "converted" }))],
};
function open(location, role = "super_admin", over = {}) {
  globalThis.menuFixture = { role, store: records, unread: 5, hr: { status: "live" }, ...over };
  const html = renderToStaticMarkup(React.createElement(StaticRouter, { location }, React.createElement(mod.exports.AdminLayout)));
  // The desktop menu only: the phone drawer is not rendered until it is opened.
  const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"));
  const groups = [...nav.matchAll(/<button type="button" id="([^"]+)-button" aria-expanded="(true|false)" aria-controls="\1"[^>]*class="([^"]*)"[^>]*><span class="flex-1">([^<]+)<\/span>(?:<span[^>]*aria-label="[^"]*">(\d+)<\/span>)?/g)]
    .map((m) => ({ id: m[1], open: m[2] === "true", cls: m[3], title: m[4].replace(/&amp;/g, "&"), total: m[5] ? Number(m[5]) : 0 }));
  const current = [...nav.matchAll(/<a aria-current="page"[^>]*href="([^"]+)"|<a [^>]*href="([^"]+)"[^>]*aria-current="page"/g)].map((m) => m[1] || m[2]);
  const count = (href) => { const m = nav.match(new RegExp('href="' + href.replace(/[?]/g, "\\?") + '"[^>]*>.*?</a>')); const n = m && m[0].match(/aria-label="(\d+) waiting"/); return n ? Number(n[1]) : 0; };
  const hidden = (id) => new RegExp('<div id="' + id + '" role="group"[^>]*hidden=""').test(nav);
  return { nav, groups, current, count, hidden };
}

test("headings are real buttons with aria-expanded, and only the current page's group is open", () => {
  const cases = { "/leads/abc": "Leads & students", "/students/s1?tab=documents": "Leads & students", "/telecallers/t1": "Team", "/hr": "HR", "/hr?tab=attendance": "HR", "/help": "System", "/knowledge": "Messages & AI" };
  for (const [location, title] of Object.entries(cases)) {
    const { groups, hidden } = open(location);
    assert.equal(groups.length, 8, location);
    assert.deepEqual(groups.filter((group) => group.open).map((group) => group.title), [title], location);
    for (const group of groups) {
      assert.equal(hidden(group.id), !group.open, location + " " + group.title);
      assert.match(group.cls, /!min-h-\[44px\]/, group.title + " is at least 44px high");
    }
  }
  assert.deepEqual(open("/").groups.filter((group) => group.open), []);
});

test("exactly one item is highlighted, and Leave and Attendance never both", () => {
  const cases = { "/": "/", "/leads/abc": "/leads", "/counselors/c1": "/staff-directory", "/documents": "/documents", "/documents-master": "/documents-master",
    "/hr": "/hr?tab=leave", "/hr?tab=leave": "/hr?tab=leave", "/hr?tab=attendance": "/hr?tab=attendance", "/alert-settings": "/alert-settings" };
  for (const [location, href] of Object.entries(cases)) assert.deepEqual(open(location).current, [href], location);
  assert.deepEqual(open("/shortlists").current, []);
});

test("a role sees its own groups, an empty group is hidden, and the accountant's one group is open", () => {
  assert.deepEqual(open("/", "branch_head").groups.map((group) => group.title),
    ["Leads & students", "Team", "Branches & partners", "HR", "Chats", "Messages & AI", "Setup", "System"]);
  const accountant = open("/", "accountant");
  assert.deepEqual(accountant.groups.map((group) => [group.title, group.open]), [["HR", true]]);
  assert.doesNotMatch(accountant.nav, />Dashboard</);
  assert.match(open("/", "admin").nav, />Dashboard</);
  // The HR release check still hides HR, which leaves the accountant with no group at all.
  assert.deepEqual(open("/", "accountant", { hr: { status: "coming_soon" } }).groups, []);
  assert.deepEqual(open("/", "accountant", { hr: undefined }).groups, []);
  assert.ok(!open("/", "admin", { hr: { status: "coming_soon" } }).groups.some((group) => group.title === "HR"));
});

test("only a super admin gets Send test error, deletion requests and controls", () => {
  assert.match(open("/help", "super_admin").nav, /Send test error/);
  for (const role of ["admin", "branch_head"]) {
    const { nav } = open("/help", role);
    assert.doesNotMatch(nav, /Send test error|Deletion requests|Controls &amp; activity|Change history/);
  }
});

test("counts follow the address and a closed group shows its total", () => {
  // In the open group each item shows its own count.
  const inside = open("/leads");
  assert.equal(inside.count("/alerts"), 5);
  assert.equal(inside.count("/students"), 0);
  assert.equal(inside.count("/documents"), 2);
  assert.equal(inside.count("/leads"), 0);
  assert.equal(inside.groups.find((group) => group.title === "Leads & students").total, 0, "an open group shows no total of its own");
  // Closed, the heading carries the sum.
  const away = open("/help");
  const total = (title) => away.groups.find((group) => group.title === title).total;
  assert.equal(total("Leads & students"), 7);
  assert.equal(total("Chats"), 5);
  assert.equal(total("HR"), 1);
  assert.equal(total("Team"), 0);
  assert.equal(open("/hr").count("/hr?tab=leave"), 1);
  assert.equal(open("/hr").count("/hr?tab=attendance"), 0);
  assert.equal(open("/student-chat").count("/student-chat"), 5);
});

// BUG-41: a page the person's role is not given shows only the message. The page itself, with its form, is not drawn.
test("a refused page shows only the message, and an allowed page still shows its form", () => {
  const { Routes, Route } = createRequire(import.meta.url)("react-router-dom");
  const page = (location, role) => {
    globalThis.menuFixture = { role, store: { ...records, phase: "ready" }, unread: 0, hr: { status: "live" } };
    return renderToStaticMarkup(React.createElement(StaticRouter, { location },
      React.createElement(Routes, null, React.createElement(Route, { element: React.createElement(mod.exports.AdminLayout) },
        React.createElement(Route, { path: "*", element: React.createElement("form", { "data-page-form": "yes" }, "Create") })))));
  };
  const refused = [["branch_head", "/automation"], ["branch_head", "/templates"], ["branch_head", "/branches"], ["admin", "/controls"], ["accountant", "/leads"], ["accountant", "/users"]];
  for (const [role, location] of refused) {
    const html = page(location, role);
    assert.match(html, /role="alert"[^>]*>[^<]*<[^>]*>This page is not available for your role/, role + " " + location);
    assert.doesNotMatch(html, /data-page-form/, role + " " + location + " must not draw the page");
  }
  const allowed = [["super_admin", "/automation"], ["admin", "/templates"], ["admin", "/branches"], ["super_admin", "/controls"], ["branch_head", "/leads"], ["branch_head", "/users"], ["accountant", "/hr"]];
  for (const [role, location] of allowed) {
    const html = page(location, role);
    assert.match(html, /data-page-form/, role + " " + location);
    assert.doesNotMatch(html, /not available for your role/, role + " " + location);
  }
});
