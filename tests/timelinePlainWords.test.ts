// Timeline lines read as plain words. No field names, lower-case codes, bare channel words or long IDs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeEvent, displayKind, displayRole, eventHeading, plainWords } from "../src/shared/timelineWords";

const id = "8f0c1d2e-3a4b-4c5d-8e9f-0a1b2c3d4e5f", other = "11111111-2222-4333-8444-555555555555";

test("an assignment change names what changed and uses words for both values", () => {
  assert.equal(describeEvent({ from: "assigned", to: "unassigned", field: "status" }), "Assignment: Assigned → Not assigned");
  assert.equal(describeEvent({ from: "new", to: "assigned", field: "status" }), "Assignment: New → Assigned");
  assert.equal(describeEvent({ to: "assigned", field: "status" }), "Assignment: Assigned");
});

test("a lead status change is written in words", () => {
  assert.equal(describeEvent({ from: "hot", to: "converted", field: "lead_status" }), "Lead status: Hot → Converted");
  assert.equal(describeEvent({ from: "warm", to: "hot", field: "lead_status" }), "Lead status: Warm → Hot");
  assert.equal(describeEvent({ from: "follow_up", to: "not_interested", field: "lead_status" }), "Lead status: Follow up → Not interested");
});

test("who the work went to is a name, and never a field name or a long ID", () => {
  assert.equal(describeEvent({ to: id, field: "assigned_telecaller_id", toName: "QA Hyderabad Telecaller" }), "Telecaller: QA Hyderabad Telecaller");
  assert.equal(describeEvent({ from: other, to: id, field: "assigned_counselor_id", fromName: "QA One", toName: "QA Two" }), "Counselor: QA One → QA Two");
  assert.equal(describeEvent({ from: other, to: id, field: "assigned_counselor_id" }), "Counselor: Someone else → Someone else");
  assert.equal(describeEvent({ from: id, field: "assigned_telecaller_id", fromName: "QA One" }), "Telecaller: QA One → Nobody");
  assert.equal(describeEvent({ from: other, to: id, field: "branch", fromName: "Hyderabad", toName: "Vizag" }), "Branch: Hyderabad → Vizag");
  assert.equal(describeEvent({ from: "a", to: "b", field: "preferred_intake" }), "Preferred intake: A → B", "a field with no special name is still written in words");
});

test("a message says where it was sent, not just a channel word", () => {
  assert.equal(describeEvent({ channel: "app" }), "Sent in the app");
  assert.equal(describeEvent({ channel: "whatsapp" }), "Sent on WhatsApp");
  assert.equal(describeEvent({ channel: "email" }), "Sent by email");
});

test("document and call lines start with a capital and keep the name", () => {
  assert.equal(describeEvent({ value: "uploaded", document: "Passport proof" }), "Passport proof · Uploaded");
  assert.equal(describeEvent({ value: "approved", document: "Passport proof" }), "Passport proof · Approved");
  assert.equal(describeEvent({ value: "uploads enabled" }), "Uploads enabled");
  assert.equal(describeEvent({ value: "checklist activated", document: "Canada" }), "Canada · Checklist activated");
  assert.equal(describeEvent({ value: "connected" }), "Connected");
  assert.equal(describeEvent({ value: "no_answer" }), "No answer");
  assert.equal(describeEvent({ outcome: "connected", note: "Wants Canada" }), "Connected · Wants Canada", "what a person typed is left exactly as typed");
  assert.equal(describeEvent({ text: "called twice, no reply" }), "called twice, no reply");
  assert.equal(describeEvent({}), "");
});

test("the kind of event is a heading in words", () => {
  assert.deepEqual(
    ["message", "document", "status", "call", "note", "outcome", "conversion", "transfer", "caller assigned", "counselor assigned"].map(displayKind),
    ["Message", "Document", "Status", "Call", "Note", "Call outcome", "Converted to student", "Work moved", "Telecaller assigned", "Counselor assigned"],
  );
  assert.equal(displayKind("branch_move"), "Branch move", "a kind with no special name is still written in words");
});

test("an unknown role is left out rather than shown as 'Unknown'", () => {
  assert.equal(displayRole("unknown"), "");
  assert.equal(displayRole(""), "");
  assert.deepEqual(["ai", "system", "branch_head"].map(displayRole), ["AI advisor", "Fly Masters", "Branch Head"]);
});

test("the heading names who did it once, and never says 'Unknown actor' or 'System'", () => {
  assert.deepEqual(eventHeading("QA Hyderabad Admin", "admin", "status"), ["QA Hyderabad Admin", "Admin", "Status"]);
  assert.deepEqual(eventHeading("System", "system", "message"), ["Fly Masters", "Message"]);
  assert.deepEqual(eventHeading("AI Advisor", "ai", "message"), ["AI advisor", "Message"]);
  assert.deepEqual(eventHeading("Unknown actor", "unknown", "document"), ["Fly Masters", "Document"]);
  assert.deepEqual(eventHeading("", "", "caller assigned"), ["Fly Masters", "Telecaller assigned"]);
  assert.deepEqual(eventHeading("QA Journey HYD", "student", "document"), ["QA Journey HYD", "Student", "Document"]);
  assert.deepEqual(eventHeading("QA Person", "unknown", "status"), ["QA Person", "Status"], "a real name is kept even when the role was not recorded");
});

test("plainWords turns a code into words and leaves real text alone", () => {
  assert.equal(plainWords("not_interested"), "Not interested");
  assert.equal(plainWords("converted"), "Converted");
  assert.equal(plainWords(id), "", "a long ID is never shown");
  assert.equal(plainWords(""), "");
});

test("the Timeline page uses these words for the heading, the filter and the profile line", () => {
  const page = readFileSync(new URL("../src/shared/LeadTimeline.tsx", import.meta.url), "utf8");
  assert.match(page, /<option key=\{k\} value=\{k\}>\{displayKind\(k\)\}<\/option>/);
  assert.match(page, /eventHeading\(e\.actor_name,e\.actor_role\|\|"",e\.kind\)/);
  assert.match(page, /plainWords\(record\.profile\.stage\)/);
  assert.ok(!/· \{e\.kind\}/.test(page), "the raw kind is not printed");
});
