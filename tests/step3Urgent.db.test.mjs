// Step 3: the urgent list on the Dashboard, and reminders the server makes by itself.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "../scripts/k6/fixture.mjs";
import { indiaDay } from "../src/shared/callRules.mjs";

test("step 3: urgent list and reminders, in two branches", { skip: !process.env.TEST_DATABASE_URL }, async (t) => fixture(async ({ teams, call, pool }) => {
  const { makeReminders, reminderTiming, clockState } = await import("../server/lib/reminderClock.mjs");
  const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString();
  const add = async (team, table, data) => {
    const id = randomUUID();
    await pool.query("INSERT INTO app_records(id,table_name,data,branch_id,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$5)", [id, table, { id, ...data }, team?.branch || null, data.at || ago(0)]);
    return id;
  };
  const patch = (id, data) => pool.query("UPDATE app_records SET data=data||$2::jsonb WHERE id=$1", [id, JSON.stringify(data)]);
  const list = async (team, role = "branch_head") => {
    const reply = await call(team.tokens[role], "/api/dashboard/urgent", "GET");
    assert.equal(reply.status, 200, reply.text);
    return JSON.parse(reply.text).items;
  };
  const has = async (team, key, id, role) => (await list(team, role)).find((item) => item.key === key)?.people.some((person) => person.id === id) || false;
  // The fixture's own people are not part of these checks.
  await pool.query("UPDATE app_records SET data=data||'{\"merged_into\":\"x\"}'::jsonb WHERE table_name='student_leads'");

  for (const [index, team] of teams.entries()) {
    const other = teams[1 - index];
    const lead = (data) => add(team, "student_leads", { first_name: "QA", entity_type: "lead", lead_status: "warm", assigned_telecaller_id: team.telecaller, assigned_telecaller_at: ago(3), ...data });
    const student = (data) => add(team, "student_leads", { first_name: "QA", entity_type: "student", lead_status: "converted", conversion_date: ago(1), user_id: randomUUID(), assigned_counselor_id: team.counselor, ...data });
    const appears = async (key, id) => {
      assert.equal(await has(team, key, id), true, `${key} is shown to the own Branch Head`);
      assert.equal(await has(other, key, id), false, `${key} is not shown to another branch`);
      assert.equal(await has(team, key, id, "super_admin"), true, `${key} is shown to the Super Admin`);
    };
    const gone = async (key, id) => assert.equal(await has(team, key, id), false, `${key} goes away`);

    await t.test(`${team.code}: calls`, async () => {
      const fresh = await lead();
      await appears("uncalled", fresh);
      await patch(fresh, { last_contact_date: ago(0), last_call_outcome: "connected", next_follow_up_date: indiaDay(new Date(), 1) });
      await gone("uncalled", fresh);
      await gone("ready", fresh);
      await patch(fresh, { email: "qa@example.test", phone: "9000011111", preferred_countries: ["UK"], field_of_interest: "Nursing" });
      await appears("ready", fresh);
      const promised = await lead({ last_contact_date: ago(30), next_follow_up_date: indiaDay(new Date(), -1), next_follow_up_time: "10:00" });
      await appears("callback_missed", promised);
      await patch(promised, { closed_at: ago(0), next_follow_up_date: null });
      await gone("callback_missed", promised);
      const alone = await lead({ assigned_telecaller_id: null });
      await appears("no_person", alone);
      await patch(alone, { closed_at: ago(0) });
      await gone("no_person", alone);
    });
    await t.test(`${team.code}: messages`, async () => {
      const hot = await lead({ lead_status: "hot", last_contact_date: ago(0) }), cold = await student();
      for (const [id, hours] of [[hot, 1], [cold, 5]]) {
        const chat = await add(team, "case_conversations", { lead_id: id });
        await add(team, "case_messages", { conversation_id: chat, sender_role: "student", body: "QA", sent_at: ago(hours) });
      }
      await appears("hot_waiting", hot);
      await appears("unanswered", cold);
      const chat = (await pool.query("SELECT id FROM app_records WHERE table_name='case_conversations' AND data->>'lead_id'=$1", [cold])).rows[0].id;
      await add(team, "case_messages", { conversation_id: chat, sender_role: "counselor", body: "QA", sent_at: ago(0) });
      await gone("unanswered", cold);
    });
    await t.test(`${team.code}: students`, async () => {
      const user = randomUUID(), one = await student({ user_id: user, conversion_date: ago(24 * 9), at: ago(24 * 9) });
      await appears("quiet", one);
      const doc = await add(team, "documents", { user_id: user, status: "uploaded", file_path: "x", at: ago(30) });
      await gone("quiet", one);
      await appears("documents", one);
      await patch(doc, { status: "approved" });
      await gone("documents", one);
      const offer = await add(team, "applications", { user_id: user, status: "offer_received", reply_by: indiaDay(new Date(), 2) });
      await appears("offer_date", one);
      await patch(offer, { status: "offer_accepted" });
      await gone("offer_date", one);
    });
    await t.test(`${team.code}: transfers and reports`, async () => {
      const fresh = await add(null, "transfer_requests", { status: "pending", source: other.branch, destination: team.branch, source_name: "A", destination_name: "B" });
      const old = await add(null, "transfer_requests", { status: "pending", source: other.branch, destination: team.branch, at: ago(26) });
      await appears("transfers", fresh);
      await appears("transfers_old", old);
      const report = async (category, restricted, about = null) => (await pool.query("INSERT INTO chat_escalations(student_id,branch_id,category,about,about_user_id,restricted) VALUES($1,$2,$3,'counselor',$4,$5) RETURNING id", [team.student, team.branch, category, about, restricted])).rows[0].id;
      const usual = await report("no_answer", false), money = await report("money", true), self = await report("behaviour", false, team.branch_head);
      await appears("reports", usual);
      assert.equal(await has(team, "reports_grave", money), false, "money reports go to the Super Admin only");
      assert.equal(await has(team, "reports_grave", money, "super_admin"), true);
      assert.equal(await has(team, "reports_grave", self), false, "nobody reads a report about themselves");
    });
    await t.test(`${team.code}: a person on leave, and who may look`, async () => {
      assert.equal(await has(team, "away", team.telecaller), false);
      await pool.query("INSERT INTO staff_availability(user_id,status) VALUES($1,'on_leave') ON CONFLICT(user_id) DO UPDATE SET status='on_leave'", [team.telecaller]);
      await appears("away", team.telecaller);
      for (const role of ["telecaller", "counselor", "accountant", "student", "partner"]) assert.ok([401, 403].includes((await call(team.tokens[role], "/api/dashboard/urgent", "GET")).status), role);
      for (const role of ["admin", "branch_head", "telecaller"]) assert.ok([401, 403].includes((await call(team.tokens[role], "/api/alerts/timing", "GET")).status), role);
    });
  }

  await t.test("the server makes reminders with nobody signed in, once, and measures the delay", async () => {
    const [team, other] = teams;
    const now = new Date(Date.now() + 330 * 60000).toISOString();
    const id = await add(team, "student_leads", { first_name: "QA Clock", entity_type: "lead", assigned_telecaller_id: team.telecaller, last_contact_date: ago(30), next_follow_up_date: indiaDay(), next_follow_up_time: now.slice(11, 16) });
    const late = await add(team, "student_leads", { first_name: "QA Late", entity_type: "lead", assigned_telecaller_id: team.telecaller, last_contact_date: ago(40), next_follow_up_date: indiaDay(new Date(), -1), next_follow_up_time: "10:00" });
    await Promise.all([makeReminders(), makeReminders()]);
    await makeReminders();
    const of = async (lead) => (await pool.query("SELECT user_id, alert_type, due_at FROM alert_queue WHERE entity_id LIKE $1", [lead + "%"])).rows;
    const mine = await of(id);
    assert.deepEqual(mine.map((row) => [row.user_id, row.alert_type]), [[team.telecaller, "followup_due"]]);
    assert.ok(Date.now() - mine[0].due_at < 120000, "due a moment ago");
    const missed = (await of(late)).filter((row) => row.alert_type === "followup_overdue");
    assert.deepEqual(missed.map((row) => row.user_id), [team.branch_head], "the own Branch Head, once, and no other branch");
    await patch(late, { next_follow_up_date: indiaDay(new Date(), 1) });
    await makeReminders();
    assert.equal((await pool.query("SELECT count(*)::int n FROM alert_queue WHERE alert_type='followup_overdue' AND entity_id LIKE $1 AND read_at IS NULL", [late + "%"])).rows[0].n, 0, "it closes when the next call is set");
    const timing = JSON.parse((await call(other.tokens.super_admin, "/api/alerts/timing", "GET")).text);
    assert.ok(timing.made > 0 && timing.lastRun && !timing.stopped);
    assert.equal((await reminderTiming()).made, timing.made);
    assert.equal(clockState().stopped, false);
  });
}));
