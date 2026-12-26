// BUG-29: opening a student in the counselor portal keeps the left menu. The profile opens inside the
// page, not as a full-screen layer over the menu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../src/portals/counselor/counselor/" + path, import.meta.url), "utf8");

test("the student profile opens inside the page, so the counselor menu stays visible", () => {
  const page = read("MyStudents.tsx");
  const profile = page.slice(page.indexOf("{selected && ("));
  assert.ok(profile.length > 100, "the profile block exists");
  // Nothing in the page covers the whole screen, and the profile is not pinned over the layout.
  assert.doesNotMatch(page, /fixed inset-0/);
  assert.doesNotMatch(profile.slice(0, 600), /className="[^"]*\bfixed\b/);
  assert.match(profile.slice(0, 300), /<section[^>]*aria-label="Student profile"/);
  // A plain way back to the list, at the top of the profile.
  assert.match(profile.slice(0, 900), />\s*Back to My Students\s*</);
  // The list and the profile are not stacked: the list is drawn only while no profile is open.
  assert.match(page, /\{!selected && \(/);
});

test("the counselor layout still draws the menu beside every page", () => {
  const layout = read("CounselorLayout.tsx");
  assert.match(layout, /<aside className="hidden w-64[^"]*md:flex"/);
  assert.match(layout, /<main[^>]*>[\s\S]*<Outlet \/>/);
});
