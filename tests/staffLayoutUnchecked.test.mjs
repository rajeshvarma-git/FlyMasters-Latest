// Layout only: parts of the staff portals that the first layout check did not cover.
// The Accountant role, panels and menus that open after a click, and the long Automation labels.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const has = (classes, ...names) => names.every(name => classes.split(/\s+/).includes(name));
const code = text => text.split("\n").filter(line => !line.trim().startsWith("//")).join("\n");

test("the signed-in person's name in each staff menu wraps instead of being cut", () => {
  for (const [file, expr] of [
    ["portals/admin/admin/AdminLayout.tsx", "{displayName(user?.firstName, user?.lastName)}"],
    ["portals/counselor/counselor/CounselorLayout.tsx", "{displayName(user?.firstName, user?.lastName)}"],
    ["portals/telecaller/screens/Layout.tsx", "{displayName(user?.firstName, user?.lastName, user?.email)}"],
  ]) {
    const page = read(file);
    const at = page.indexOf(">" + expr + "</p>");
    assert.ok(at > 0, file);
    const classes = page.slice(page.lastIndexOf('className="', at) + 11, at - 1);
    assert.ok(has(classes, "break-words") && !has(classes, "truncate"), file + ": " + classes);
  }
});

test("the employee panel in the Staff directory opens above the phone menu button", () => {
  const page = read("portals/admin/admin/TeamStatus.tsx");
  const panel = page.match(/<div className="([^"]+)" onClick=\{\(\) => setSelected\(null\)\}>\s*<aside\s+role="dialog"/);
  assert.ok(panel && has(panel[1], "fixed", "inset-0", "z-[60]"), panel?.[1]);
  assert.match(read("portals/admin/admin/AdminLayout.tsx"), /className="fixed left-3 top-3 z-50 md:hidden" aria-label=\{open \? "Close menu" : "Open menu"\}/);
});

test("the counselor's student profile keeps its buttons whole on a phone", () => {
  const page = read("portals/counselor/counselor/MyStudents.tsx");
  const row = page.match(/<div className="([^"]+)">\s*<Button variant="secondary" onClick=\{\(\) => setSelectedId\(null\)\}>Close<\/Button>/);
  assert.ok(row && has(row[1], "flex", "flex-wrap", "justify-end", "[&_button]:whitespace-nowrap"), row?.[1]);
});

test("a counselor status badge keeps its word whole", () => {
  const base = code(read("portals/counselor/components/ui/Badge.tsx")).match(/"(inline-flex [^"]*rounded-full[^"]*)"/);
  assert.ok(base && has(base[1], "whitespace-nowrap", "shrink-0"), base?.[1]);
});

test("Automation: boxes in one row line up under labels of different lengths", () => {
  const page = read("portals/admin/admin/ReminderSettings.tsx");
  const grids = [...page.matchAll(/<div className="(grid [^"]+)">\s*<div><Label>/g)].map(m => m[1]);
  assert.equal(grids.length, 3, "the three rows of number boxes");
  for (const classes of grids) assert.ok(has(classes, "items-end"), classes);
});

test("Automation: the new-rule drop-downs get room, and rule buttons keep their words whole", () => {
  const page = read("portals/admin/admin/Automation.tsx");
  const form = page.match(/<form onSubmit=\{create\} className="([^"]+)">/);
  assert.ok(form && has(form[1], "grid", "lg:grid-cols-2", "xl:grid-cols-4") && !has(form[1], "sm:grid-cols-2") && !has(form[1], "lg:grid-cols-4"), form?.[1]);
  const wide = page.match(/<div className="([^"]+)">\s*<Label>Name<\/Label>/);
  assert.ok(wide && has(wide[1], "lg:col-span-2"));
  const actions = page.match(/<div className="([^"]+)">\s*<span className="text-xs text-slate-500">\{rule\.sent_24h\} sent in 24h/);
  assert.ok(actions && has(actions[1], "flex", "flex-wrap", "[&_button]:whitespace-nowrap"), actions?.[1]);
});

test("Checklists: the country drop-down in the new-checklist form gets room", () => {
  const page = read("portals/admin/admin/ChecklistBuilder.tsx");
  const form = page.match(/<form onSubmit=\{create\} className="([^"]+)">/);
  assert.ok(form && has(form[1], "grid", "lg:grid-cols-2", "xl:grid-cols-6") && !has(form[1], "sm:grid-cols-2"), form?.[1]);
  const country = page.match(/<div className="([^"]+)">\s*<Label>Country<\/Label>/);
  assert.ok(country && has(country[1], "xl:col-span-2"), country?.[1]);
});

test("Chat supervision: the Send button keeps its word whole on a phone", () => {
  const page = read("portals/admin/admin/ChatSupervision.tsx");
  const row = page.match(/<div className="([^"]+)">\s*<Input value=\{draft\}/);
  assert.ok(row && has(row[1], "flex", "[&_button]:shrink-0", "[&_button]:whitespace-nowrap"), row?.[1]);
});

test("Branches table: words are not split inside the table; the table scrolls instead", () => {
  const page = read("portals/admin/admin/Branches.tsx");
  const table = page.match(/<table className="([^"]+)">/);
  assert.ok(table && has(table[1], "min-w-[720px]", "[&_td]:whitespace-nowrap"), table?.[1]);
});
