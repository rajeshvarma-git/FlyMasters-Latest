// Layout only: the worst items from the staff layout check at phone width.
// 1. Telecaller bottom menu: four pages and "More"; no label can wrap.
// 2. Branches and Partners: the wide table scrolls inside its card, the page does not slide.
// 3. Controls tabs and Delivery log headings: a label never breaks inside a word.
// 4. The Refresh button on a record's university preferences stays on one line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { phoneMenu } from "../src/portals/telecaller/lib/phoneMenu.ts";

const read = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const has = (classes, ...names) => names.every(name => classes.split(/\s+/).includes(name));

const work = ["My queue", "Student Chat", "Converted", "Notifications"].map(label => ({ label, to: "/" + label }));
const me = ["My Profile", "Attendance", "Leave", "Salary"].map(label => ({ label, to: "/" + label }));

test("telecaller phone menu: four pages on the bar, everything else under More", () => {
  const menu = phoneMenu(work, me);
  assert.deepEqual(menu.bar.map(i => i.label), ["My queue", "Student Chat", "Converted", "Notifications"]);
  assert.deepEqual(menu.more.map(i => i.label), ["My Profile", "Attendance", "Leave", "Salary"]);
  // With HR off there are fewer pages under More; none of them moves onto the bar.
  const hrOff = phoneMenu(work, me.filter(i => ["My Profile", "Salary"].includes(i.label)));
  assert.deepEqual(hrOff.bar.map(i => i.label), ["My queue", "Student Chat", "Converted", "Notifications"]);
  assert.deepEqual(hrOff.more.map(i => i.label), ["My Profile", "Salary"]);
  // Nothing is lost and nothing is shown twice.
  assert.equal(menu.bar.length + menu.more.length, work.length + me.length);
  assert.equal(new Set([...menu.bar, ...menu.more].map(i => i.to)).size, work.length + me.length);
});

test("telecaller phone menu: five equal places, labels that cannot wrap, and a More panel with Sign out", () => {
  const layout = read("portals/telecaller/screens/Layout.tsx");
  const nav = layout.slice(layout.indexOf("{/* Phones:"));
  assert.match(nav, /<nav[^>]*className="[^"]*\bgrid grid-cols-5\b[^"]*md:hidden"/);
  assert.doesNotMatch(nav.slice(0, nav.indexOf("</nav>")), /overflow-x-auto/, "the bar no longer scrolls sideways");
  assert.match(nav, /phoneItems\.bar\.map\(/);
  assert.match(nav, /phoneItems\.more\.map\(/);
  const barLink = nav.match(/phoneItems\.bar\.map\([\s\S]*?className=\{\(\{ isActive \}\) =>\s*`([^$`]+)\$\{/);
  assert.ok(barLink && has(barLink[1], "whitespace-nowrap", "min-w-0"), "bar labels cannot wrap");
  const more = nav.match(/<button[^>]*aria-expanded=\{moreOpen\}[^>]*aria-controls="telecaller-more"[\s\S]*?className=\{`([^$`]+)\$\{/);
  assert.ok(more && has(more[1], "whitespace-nowrap"), "the More button cannot wrap");
  assert.match(nav, />\s*More\s*<\/button>/);
  const panel = nav.slice(nav.indexOf('id="telecaller-more"'));
  assert.match(nav, /id="telecaller-more" data-more-menu/);
  assert.match(panel, /onClick=\{signOut\}[\s\S]{0,400}Sign out/);
  assert.equal(nav.split("onClick={signOut}").length - 1, 1, "Sign out is in one place on a phone: inside More");
  // The side menu for wider windows is untouched: it still lists every page.
  assert.match(layout, /\{work\.map\(link\)\}/);
  assert.match(layout, /\{me\.map\(link\)\}/);
});

test("Branches and Partners: the table's scroll area holds everything inside it", () => {
  for (const [file, width] of [["Branches.tsx", "min-w-[720px]"], ["Partners.tsx", "min-w-[860px]"]]) {
    const page = read("portals/admin/admin/" + file);
    const wrap = page.match(new RegExp('<div className="([^"]+)">\\s*<table className="w-full \\[&_button\\]:whitespace-nowrap ' + width.replace(/[[\]]/g, "\\$&")));
    assert.ok(wrap, file + ": the table sits in its scroll area");
    assert.ok(has(wrap[1], "relative", "overflow-x-auto"), file + ": scroll area is the positioning box for hidden labels");
    assert.match(page, /<thead className="whitespace-nowrap /, file + ": a heading never breaks inside a word");
  }
});

test("Controls tabs and Delivery log headings never break inside a word", () => {
  const controls = read("portals/admin/admin/SuperControls.tsx");
  const strip = controls.match(/<div className="([^"]+)">\s*\{\(\[\s*\["switches"/) || controls.match(/<div className="([^"]+)">\s*\{\(?\[?[^\n]*\n?[^\n]*setTab\(k\)/);
  const tab = controls.match(/onClick=\{\(\) => setTab\(k\)\} className=\{`([^$`]+)\$\{/);
  assert.ok(tab && has(tab[1], "shrink-0", "whitespace-nowrap"), "a Controls tab keeps its label whole");
  assert.ok(strip && has(strip[1], "overflow-x-auto"), "the Controls tab strip scrolls when it is too wide");
  const log = read("portals/admin/admin/CommsLog.tsx");
  const headings = [...log.matchAll(/<th className="([^"]+)">(When|Channel|To|Message|Outcome)<\/th>/g)];
  assert.deepEqual(headings.map(h => h[2]), ["When", "Channel", "To", "Message", "Outcome"]);
  for (const [, classes, name] of headings) assert.ok(has(classes, "whitespace-nowrap"), name);
});

test("the Refresh button beside the university preferences stays on one line", () => {
  const card = read("shared/RankedChoices.tsx");
  const button = card.match(/<button type="button" className="([^"]+)"\s*onClick=\{\(\) => open \? setReload/);
  assert.ok(button && has(button[1], "shrink-0", "whitespace-nowrap"));
  assert.match(card, /<h3 className="[^"]*\bmin-w-0\b[^"]*">Student’s university preferences<\/h3>/);
});
