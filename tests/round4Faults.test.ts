import { test } from "node:test";
import assert from "node:assert/strict";
import { activityLine } from "../src/shared/activityWords";
import { describeEvent } from "../src/shared/timelineWords";
import { indiaClock } from "../server/lib/indiaClock.mjs";
import { deliverySound } from "../server/lib/alerts.mjs";

const a = "8f0c1d2e-3a4b-4c5d-8e9f-0a1b2c3d4e5f", b = "11111111-2222-4333-8444-555555555555", c = "22222222-2222-4333-8444-555555555555";

test("the owner's log shows names and words, never a long ID", () => {
  const names = { [a]: "QA One", [b]: "QA Two", [c]: "Vizag" };
  assert.equal(activityLine({ kind: "telecalling", from: a, to: b, branchId: c, reason: null }, names), "QA One → QA Two · Work: Calling · Branch: Vizag");
  assert.equal(activityLine({ from: null, to: b, kind: "counseling" }, names), "To QA Two · Work: Counseling");
  assert.equal(activityLine({ from: a, to: b, batch: a, field: "assigned_telecaller_id", reason: "On leave" }, {}), "Reason: On leave");
  assert.equal(activityLine({ previousRole: "telecaller", newRole: "branch_head" }), "Old role: Telecaller · New role: Branch Head");
  assert.equal(activityLine({ from: "Hyderabad", to: "Vizag", reason: "Closer" }), "Hyderabad → Vizag · Reason: Closer");
  assert.equal(activityLine({ email: "qa@example.com", branches: ["x"] }), "Email: qa@example.com");
  assert.equal(activityLine({ from: "user-" + a, to: "user-" + b }, { ["user-" + b]: "QA Two" }), "To QA Two", "an ID with a prefix is an ID too");
  assert.equal(activityLine({ id: "treq:" + a, from_id: a, to_id: b, count: 2, request: "treq:" + a }, names), "QA One → QA Two · Count: 2");
  assert.equal(describeEvent({ from: "user-" + a, field: "assigned_telecaller_id" }), "Telecaller: Someone else → Nobody");
  assert.equal(activityLine({ of: "lead.telecaller", restored: 0 }), "Action: Lead telecaller · Restored: 0");
});

test("quiet hours follow the clock in India, whatever clock the server has", async () => {
  // 17:00 UTC on Saturday is 22:30 in India. 20:00 UTC is already Sunday there.
  assert.deepEqual(indiaClock(new Date("2026-12-26T17:00:00Z")), { minutes: 22 * 60 + 30, weekday: 6 });
  assert.deepEqual(indiaClock(new Date("2026-12-26T20:00:00Z")), { minutes: 90, weekday: 7 });
  const setting = { priority: "normal", sound_enabled: true, channels: ["sound"], tone: "chime", quiet_start: "22:00", quiet_end: "07:00" };
  const db = { query: async () => ({ rows: [] }) };
  assert.equal(await deliverySound(setting, "u", new Date("2026-12-26T17:00:00Z"), db), null);
  assert.equal(await deliverySound(setting, "u", new Date("2026-12-26T06:00:00Z"), db), "chime");
});
