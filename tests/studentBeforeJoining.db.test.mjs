import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "../scripts/k6/fixture.mjs";
import { callDays, canCall, plannedCall } from "../src/shared/callSlots.mjs";
import { indiaDay } from "../src/shared/callRules.mjs";

test("call times are office hours, Monday to Saturday, at least an hour away", () => {
  const saturday = new Date("2027-01-02T10:10:00Z"); // 15:40 in India
  const days = callDays(saturday);
  assert.deepEqual(days[0], { date: "2027-01-02", times: ["17:00", "18:00"] });
  assert.equal(days[1].date, "2027-01-04", "no Sunday");
  assert.equal(days.length, 6);
  assert.equal(callDays(new Date("2027-01-04T17:45:00Z"))[0].date, "2027-01-05", "close to midnight");
  assert.equal(canCall("2027-01-04", "13:00", saturday), false);
  assert.equal(canCall("2027-01-02", "16:00", saturday), false);
  assert.equal(canCall("2027-01-04", "10:00", saturday), true);
  assert.deepEqual(plannedCall({ next_follow_up_date: "2027-01-02", next_follow_up_time: "15:00" }, saturday), { date: "2027-01-02", time: "15:00" });
  assert.equal(plannedCall({ next_follow_up_date: "2027-01-02", next_follow_up_time: "14:00" }, saturday), null, "a passed promise is not a plan");
  assert.equal(plannedCall({ next_follow_up_date: "2027-01-01" }, saturday), null);
  assert.equal(plannedCall({ next_follow_up_date: "2027-01-05", closed_at: "x" }, saturday), null);
});

test("a person who has not joined sees who calls, and chooses the time", () => fixture(async ({ teams, call, pool }) => {
  const [team, other] = teams;
  const set = (data) => pool.query("UPDATE app_records SET data=data||$2::jsonb WHERE id=$1", [team.studentLead, JSON.stringify(data)]);
  const read = async () => (await pool.query("SELECT data FROM app_records WHERE id=$1", [team.studentLead])).rows[0].data;
  const helper = async () => JSON.parse((await call(team.tokens.student, "/api/case/me/helper")).text);
  const choose = (body, token = team.tokens.student) => call(token, "/api/case/me/call-time", "POST", body);
  const day = callDays().at(-1), slot = { date: day.date, time: day.times[2] };

  assert.deepEqual(await helper(), { helping: false, name: "", call: null }, "a student has a counselor");
  assert.equal((await choose(slot)).status, 409);

  await set({ entity_type: "lead", lead_status: "warm", assigned_counselor_id: null, assigned_telecaller_id: team.telecaller, next_follow_up_date: null, closed_at: new Date().toISOString(), closed_reason: "not_interested" });
  assert.deepEqual(await helper(), { helping: true, name: "", call: null }, "a login name is never shown");
  await pool.query("UPDATE auth_users SET user_metadata=coalesce(user_metadata,'{}'::jsonb)||'{\"first_name\":\"Priya\",\"last_name\":\"Secret\"}' WHERE id::text=$1", [team.telecaller]);

  for (const bad of [{}, { date: indiaDay(new Date(), -1), time: "10:00" }, { ...slot, time: "03:00" }, { date: "2099-01-01", time: "10:00" }, { ...slot, time: "' OR 1" }]) assert.equal((await choose(bad)).status, 400);
  assert.equal((await choose(slot, team.tokens.telecaller)).status, 403, "staff use their own screens");
  assert.equal((await choose(slot)).status, 200);
  assert.equal((await choose(slot)).status, 200, "a second tap changes nothing");
  assert.deepEqual(await helper(), { helping: true, name: "Priya", call: slot });
  const lead = await read();
  assert.deepEqual([lead.next_follow_up_date, lead.next_follow_up_time, lead.closed_at], [slot.date, slot.time, null], "asking for a call opens the lead again");
  const events = (await pool.query("SELECT kind, actor_id, actor_role FROM lead_activity WHERE lead_id=$1 AND kind IN ('call time','follow-up') AND actor_role='student'", [team.studentLead])).rows;
  assert.deepEqual(events.map((row) => row.kind).sort(), ["call time", "follow-up"]);
  assert.ok(events.every((row) => row.actor_id === team.student));
  const told = (await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND data->>'title' LIKE '%chose a time%'")).rows;
  assert.deepEqual(told.map((row) => row.data.user_id), [team.telecaller], "one alert, only to the telecaller of this lead");
  const mine = JSON.parse((await call(team.tokens.telecaller, "/api/telecaller/state")).text).leads.find((row) => row.id === team.studentLead);
  assert.equal(mine.next_follow_up_time, slot.time);
  assert.equal(JSON.parse((await call(other.tokens.telecaller, "/api/telecaller/state")).text).leads.some((row) => row.id === team.studentLead), false);
}));
