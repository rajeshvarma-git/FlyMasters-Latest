// BUG-162: the counselor's shortlist cards follow the student's own order, without pressing Show ranking.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { orderByStudentRanking, leadsToRank } from "../src/portals/counselor/lib/shortlistOrder";

const card = (id: string, lead: string, university_name: string) => ({ id, lead, university_name });
const leadOf = (item: { lead: string }) => item.lead;
const ids = (rows: { id: string }[]) => rows.map(row => row.id);

test("one student's cards follow that student's ranking", () => {
  const rows = [card("a", "L1", "King Saud School of Science"), card("b", "L1", "King's College London"), card("c", "L1", "Kingston University")];
  const ranking = { L1: [{ rank: 1, name: "King's College London" }, { rank: 2, name: "Kingston University" }, { rank: 3, name: "King Saud School of Science" }] };
  assert.deepEqual(ids(orderByStudentRanking(rows, leadOf, ranking)), ["b", "c", "a"]);
});

test("cards of different students keep their places; only each student's own cards are reordered", () => {
  const rows = [card("a2", "A", "Second"), card("b1", "B", "Only"), card("a1", "A", "First"), card("x", "", "No student found")];
  const ranking = { A: [{ rank: 1, name: "First" }, { rank: 2, name: "Second" }], B: [{ rank: 1, name: "Only" }] };
  assert.deepEqual(ids(orderByStudentRanking(rows, leadOf, ranking)), ["a1", "b1", "a2", "x"]);
});

test("names match whatever the capitals and spaces; a card the student did not rank goes after the ranked ones", () => {
  const rows = [card("n", "L", "Not In The List"), card("two", "L", "  QA  university of toronto "), card("one", "L", "Trinity College Dublin")];
  const ranking = { L: [{ rank: 1, name: "Trinity College Dublin" }, { rank: 2, name: "QA University of Toronto" }] };
  assert.deepEqual(ids(orderByStudentRanking(rows, leadOf, ranking)), ["one", "two", "n"]);
});

test("two courses at one university keep their order; no ranking yet means no change", () => {
  const rows = [card("m1", "L", "Same Uni"), card("o", "L", "Other"), card("m2", "L", "Same Uni")];
  assert.deepEqual(ids(orderByStudentRanking(rows, leadOf, { L: [{ rank: 1, name: "Same Uni" }, { rank: 2, name: "Other" }] })), ["m1", "m2", "o"]);
  assert.deepEqual(ids(orderByStudentRanking(rows, leadOf, {})), ["m1", "o", "m2"]);
  assert.deepEqual(ids(orderByStudentRanking(rows, leadOf, { L: [] })), ["m1", "o", "m2"]);
  assert.equal(rows[0].id, "m1", "the list given is not changed");
});

test("the ranking is asked for only where order can matter: students with two or more cards", () => {
  const rows = [card("a", "A", "x"), card("b", "B", "y"), card("c", "A", "z"), card("d", "", "w"), card("e", "", "v")];
  assert.deepEqual(leadsToRank(rows, leadOf), ["A"]);
});

test("the page orders every group by the ranking it loads itself, and the ranking panel stays", () => {
  const page = readFileSync(new URL("../src/portals/counselor/counselor/Shortlists.tsx", import.meta.url), "utf8");
  assert.match(page, /orderByStudentRanking\(items\.filter\(\(item\) => shortlistGroup\(item\) === group\.id\), leadIdOf, ranking\)/);
  assert.match(page, /leadsToRank\(items, leadIdOf\)/);
  assert.match(page, /\/case\/lead\/\$\{encodeURIComponent\(leadId\)\}\/preferences/);
  assert.match(page, /<RankedChoices leadId=\{lead\.id\} request=\{api\} collapsed \/>/);
});
