// Layout only: the rest of the staff layout check.
// a. Lead record on a phone: the Telecaller drop-downs get the full row, and the chosen name is readable in full.
// b. Counselor My Students: country, documents and shortlists chips stay on one line; "1 document".
// c. Staff directory and Documents master: long names and emails wrap, they are not cut.
// d. Status badges (Hot, Warm, New, Converted) stay on one line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countWord } from "../src/portals/counselor/lib/utils.ts";

const read = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const has = (classes, ...names) => names.every(name => classes.split(/\s+/).includes(name));

test("b. one document is written '1 document', any other number 'documents'", () => {
  assert.equal(countWord(1, "document"), "1 document");
  for (const [n, text] of [[0, "0 documents"], [2, "2 documents"], [11, "11 documents"]]) assert.equal(countWord(n, "document"), text);
});

test("b. My Students chips cannot wrap, and the document chip uses the right word", () => {
  const page = read("portals/counselor/counselor/MyStudents.tsx");
  const card = page.slice(page.indexOf("{student.preferred_countries.map((country) => ("), page.indexOf("<Badge value={badge} />"));
  const chips = [...card.matchAll(/<span(?: key=\{country\})? className="([^"]+)">/g)].map(m => m[1]);
  assert.equal(chips.length, 3, "country, documents and shortlists chips");
  for (const classes of chips) assert.ok(has(classes, "whitespace-nowrap", "rounded-full"), classes);
  // The chips were squeezed because the details shared a phone-width row with the buttons.
  const details = page.match(/<div className="([^"]+)">\s*<div className="flex h-12 w-12 shrink-0/);
  assert.ok(details && has(details[1], "min-w-0", "grow", "basis-full", "sm:basis-0"), "details take the full row on a phone");
  assert.match(card, /\{countWord\(docs, "document"\)\}/);
  assert.doesNotMatch(card, /\{docs\} documents/);
});

test("a. lead record: on a phone the Telecaller row is full width and names the person in full", () => {
  const page = read("portals/admin/admin/Leaddetail.tsx");
  const dl = page.match(/<dl className="([^"]+)">\s*<dt className="text-slate-500">Telecaller<\/dt>/);
  assert.ok(dl && has(dl[1], "grid-cols-1", "sm:grid-cols-[130px_minmax(0,1fr)]"), "one column on a phone, two from 640 px");
  const row = page.slice(page.indexOf('<dt className="text-slate-500">Telecaller</dt>'), page.indexOf('<dt className="text-slate-500">Branch</dt>'));
  assert.match(row, /<form className="[^"]*\bw-full\b[^"]*"[\s\S]*<ReasonFields/, "a change of person asks for the reason in a full-width box");
  const who = row.match(/<Select\s+className="([^"]+)"\s+value=\{nextCaller \|\| lead\.assigned_telecaller_id \|\| ""\}/);
  // Full row on a phone; from 640 px as wide as the longest name, never wider than the row.
  assert.ok(who && has(who[1], "w-full", "sm:w-auto", "sm:min-w-56", "sm:max-w-full"));
  // A drop-down cannot wrap its text, so on a phone the chosen person is also written out below it.
  assert.match(row, /<p className="[^"]*\bbreak-words\b[^"]*\blg:hidden\b[^"]*">\{telecallerLabel\(store\.telecallers, lead\.assigned_telecaller_id\)\}<\/p>/);
});

test("c. Staff directory and Documents master wrap long names instead of cutting them", () => {
  const staff = read("portals/admin/admin/TeamStatus.tsx");
  const name = staff.match(/<p className="([^"]+)">\{employee\.name\}<\/p>/);
  const role = staff.match(/<p className="([^"]+)">\{employee\.roleLabel\} · \{branchText\(employee\)\}<\/p>/);
  for (const [what, m] of [["name", name], ["role", role]]) {
    assert.ok(m && has(m[1], "break-words"), what + " wraps");
    assert.ok(!has(m[1], "truncate"), what + " is not cut");
  }
  const setup = read("shared/components/DocumentSetup.tsx");
  const student = setup.match(/<span className="([^"]+)">\s*\{student\.name\}/);
  assert.ok(student && has(student[1], "min-w-0", "break-words") && !has(student[1], "truncate"));
});

test("d. a status badge keeps its word whole", () => {
  const badge = read("portals/admin/components/ui/Badge.tsx").split("\n").filter(line => !line.startsWith("//")).join("\n");
  const base = badge.match(/<span\s+className=\{cn\(\s*"([^"]+)"/);
  assert.ok(base && has(base[1], "whitespace-nowrap", "shrink-0"));
});
