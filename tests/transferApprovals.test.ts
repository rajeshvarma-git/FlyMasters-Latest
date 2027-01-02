// BUG-66 and BUG-135: a transfer request names the students or leads, links to their records and says
// who asked. Declining uses a reason box on the page, not a browser pop-up.
// BUG-58: Undo refreshes every list it can change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { askedBy, transferRecords } from "../src/portals/admin/lib/transferPeople";
import { ReasonFields } from "../src/shared/components/Transfers";
import { NO_REASONS } from "../src/shared/transferReasons.mjs";
import { TransferRecords } from "../src/portals/admin/components/TransferRecords";
import { refreshAfterUndo } from "../src/portals/admin/lib/afterUndo";
import { deletionMessage } from "../src/portals/admin/lib/deletionMessage";

// Two ordinary branches, each with a lead and a student.
const leads = [
  { id: "hyd-lead", first_name: "Asha", last_name: "Rao", email: "asha@example.test", branch_id: "HYD" },
  { id: "hyd-student", first_name: "Ravi", last_name: "K", entity_type: "student", lead_status: "converted", branch_id: "HYD" },
  { id: "viz-lead", first_name: "", last_name: "", email: "meena@example.test", branch_id: "VIZ" },
  { id: "viz-student", first_name: "Sita", last_name: "Devi", lead_stage: "converted", branch_id: "VIZ" },
];
const users = [
  { id: "u-hyd", first_name: "Kiran", last_name: "Admin", email: "kiran@example.test", role: "admin" },
  { id: "u-viz", first_name: "", last_name: "", email: "head.viz@example.test", role: "branch_head" },
];
const read = (path: string) => readFileSync(new URL("../src/portals/admin/" + path, import.meta.url), "utf8");
const render = (node: React.ReactElement) => renderToStaticMarkup(React.createElement(StaticRouter, { location: "/controls" }, node));

test("each record in a request gets its name and a link to the right record page", () => {
  for (const [ids, expected] of [
    [["hyd-lead", "hyd-student"], [["Asha Rao", "/leads/hyd-lead"], ["Ravi K", "/students/hyd-student"]]],
    [["viz-lead", "viz-student"], [["meena@example.test", "/leads/viz-lead"], ["Sita Devi", "/students/viz-student"]]],
  ] as const) {
    assert.deepEqual(transferRecords({ lead_ids: [...ids] }, leads).map(r => [r.name, r.href]), expected);
  }
});

test("a record the approver cannot see is said to be unavailable, never shown as a bare ID or a link", () => {
  const [row] = transferRecords({ lead_ids: ["3f2b6c1e-0000-4000-8000-000000000000"] }, leads);
  assert.equal(row.href, null);
  assert.doesNotMatch(row.name, /3f2b6c1e/);
  assert.deepEqual(transferRecords({}, leads), []);
});

test("who asked is the person's name, not a role word or an ID", () => {
  assert.equal(askedBy({ requested_by: "u-hyd", requested_by_name: "branch_head" }, users), "Kiran Admin");
  assert.equal(askedBy({ requested_by: "u-viz", requested_by_name: "head.viz@example.test" }, users), "head.viz@example.test");
  // Not in the approver's staff list: the saved email is used, but never a bare role or ID.
  assert.equal(askedBy({ requested_by: "gone", requested_by_name: "old.admin@example.test" }, users), "old.admin@example.test");
  for (const saved of ["branch_head", "admin", "super_admin", "", null, undefined])
    assert.equal(askedBy({ requested_by: "gone", requested_by_name: saved }, users), "a staff member");
});

test("the list on the page shows names as links and who asked", () => {
  for (const [ids, by, names, hrefs] of [
    [["hyd-lead", "hyd-student"], "u-hyd", ["Asha Rao", "Ravi K"], ["/leads/hyd-lead", "/students/hyd-student"]],
    [["viz-lead", "viz-student"], "u-viz", ["meena@example.test", "Sita Devi"], ["/leads/viz-lead", "/students/viz-student"]],
  ] as const) {
    const html = render(React.createElement(TransferRecords, { request: { lead_ids: [...ids], requested_by: by, requested_by_name: "branch_head" }, leads, users }));
    for (const name of names) assert.ok(html.includes(">" + name + "</a>"), name);
    for (const href of hrefs) assert.ok(html.includes('href="' + href + '"'), href);
    assert.match(html, /Asked by (Kiran Admin|head\.viz@example\.test)/);
    for (const id of ids) assert.equal(html.split(id).length - 1, 1, "the ID appears only inside its link address");
  }
});

test("the answer box is on the page: reasons to pick, a labelled note and a counter", () => {
  const html = render(React.createElement(ReasonFields, { list: NO_REASONS, value: { reason_code: "no_time", note: "short" }, onChange() {} }));
  assert.equal(html.match(/aria-pressed="true"/g)?.length, 1);
  assert.match(html, /<label[^>]*for="([^"]+)"[^>]*>In your own words/);
  assert.match(html, /15 more letters needed/);
});

test("both approvals screens use the same list, show the records, and never a browser prompt", () => {
  for (const file of ["admin/SuperControls.tsx", "components/BranchRouting.tsx"]) {
    const source = read(file);
    assert.doesNotMatch(source, /window\.prompt|\bprompt\(/, file);
    assert.match(source, /<Approvals\b/, file);
    assert.match(source, /<TransferRecords\b/, file);
  }
});

test("Undo refreshes every affected list, even when one of them fails", async () => {
  const done: string[] = [];
  const ok = (name: string) => async () => { done.push(name); };
  const failed = await refreshAfterUndo({ activity: ok("activity"), switches: ok("switches"), approvals: async () => { done.push("approvals"); throw new Error("offline"); }, records: ok("records") });
  assert.deepEqual(done.sort(), ["activity", "approvals", "records", "switches"]);
  assert.deepEqual(failed, ["approvals"]);
  const undo = read("admin/SuperControls.tsx");
  const body = undo.slice(undo.indexOf("async function undo("), undo.indexOf("async function undo(") + 900);
  for (const part of ["refreshAfterUndo(", "activity:", "switches:", "approvals:", "records:"]) assert.ok(body.includes(part), part);
});

test("the approver is told which way a deleted student was informed", () => {
  assert.match(deletionMessage({ confirmed: true, channel: "email" }), /email sent/);
  assert.match(deletionMessage({ confirmed: true, channel: "whatsapp" }), /sent by WhatsApp/);
  assert.match(deletionMessage({ confirmed: false, channel: "whatsapp" }), /WhatsApp confirmation could not be sent/);
  assert.match(deletionMessage({ confirmed: false, channel: null }), /No confirmation was sent/);
  assert.match(deletionMessage({ confirmed: true }), /email sent/);
});

test("recent assignments on the dashboard never show a bare staff ID", () => {
  assert.doesNotMatch(read("admin/Dashboard.tsx"), /person\.email : id \|\|/);
});
