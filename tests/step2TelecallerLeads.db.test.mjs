// Step 2: the telecaller's lead list, closed leads, promised times, one-tap undo, and leads from a file.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "../scripts/k6/fixture.mjs";
import { callOrder, indiaDay, isClosed, leadGroup, undoProblem } from "../src/shared/callRules.mjs";
import { leadSigns, mayOpen, nextAdvice } from "../src/shared/leadAdvice.mjs";
import { conversionDetails } from "../src/shared/conversion.mjs";
import { guessColumns, leadRows, parseCsv } from "../src/shared/lib/readSheet.ts";

const noon = new Date("2027-01-05T06:30:00Z"); // 12:00 in India
test("a lead stands where the telecaller expects it", () => {
  const at = (lead) => leadGroup(lead, noon);
  const before = "2027-01-04T06:00:00Z", now = "2027-01-05T05:00:00Z";
  assert.equal(at({}), "new");
  assert.equal(at({ last_contact_date: before, next_follow_up_date: "2027-01-04" }), "late");
  assert.equal(at({ last_contact_date: before, next_follow_up_date: "2027-01-05" }), "today");
  assert.equal(at({ last_contact_date: before, next_follow_up_date: "2027-01-05", next_follow_up_time: "16:00" }), "promised");
  assert.equal(at({ last_contact_date: before, next_follow_up_date: "2027-01-06" }), "later");
  assert.equal(at({ last_contact_date: before }), "late", "called once and nobody planned the next call");
  assert.equal(at({ last_contact_date: now, next_follow_up_date: "2027-01-05" }), "later", "called today, no time promised");
  assert.equal(at({ last_contact_date: now, next_follow_up_date: "2027-01-05", next_follow_up_time: "13:00" }), "later", "the promised hour has not come");
  assert.equal(at({ last_contact_date: now, next_follow_up_date: "2027-01-05", next_follow_up_time: "11:30" }), "promised");
  assert.equal(at({ closed_at: before }), "closed");
  assert.equal(isClosed({ closed_at: before, next_follow_up_date: "2027-01-05" }, noon), false, "its date opens it again");
});
test("somebody who did something after the last call comes up again", () => {
  const before = "2027-01-04T06:00:00Z", later = { last_contact_date: before, next_follow_up_date: "2027-01-09" };
  assert.equal(leadGroup({ ...later, step_at: "2027-01-05T02:00:00Z" }, noon), "active");
  assert.equal(leadGroup({ ...later, step_at: "2027-01-03T02:00:00Z" }, noon), "later", "an older step is known already");
  assert.equal(leadGroup({ step_at: "2027-01-05T02:00:00Z" }, noon), "new", "never called stays new");
  assert.equal(leadGroup({ ...later, next_follow_up_date: "2027-01-05", next_follow_up_time: "11:00", step_at: "2027-01-05T02:00:00Z" }, noon), "promised", "a promise is kept first");
});
test("signs and the next step come from what the person did", () => {
  const nothing = { documents: [], choices: [], replies: 0, connected: 0 };
  assert.equal(leadSigns({}, nothing).interest, "cold");
  const keen = { documents: [{ name: "12th mark sheet", state: "problem", note: "The scan is blurred" }], choices: [{ rank: 1, name: "X" }], replies: 2, connected: 1 };
  const signs = leadSigns({ last_note: "Her father decides" }, keen, ["email"]);
  assert.equal(signs.interest, "hot");
  assert.deepEqual(signs.back, ["12th mark sheet: the scan is blurred", "The family decides too", "Missing: email"]);
  assert.match(nextAdvice({ first_name: "QA" }, keen).message, /The scan is blurred\. Please put it on a table/);
  assert.equal(nextAdvice({ first_name: "QA", unread: 1 }, keen).open, "messages");
  assert.equal(nextAdvice({ first_name: "QA" }, nothing).title, "Call now");
});
test("study papers open, private papers do not", () => {
  for (const name of ["12th Mark Sheet", "Degree certificate", "IELTS score card", "Statement of Purpose", "Academic transcripts"]) assert.equal(mayOpen(name), true, name);
  for (const name of ["Passport", "Bank statement", "Birth certificate", "Aadhaar card", "Income tax return", "Passport size photo", "Police certificate", ""]) assert.equal(mayOpen(name), false, name);
});
test("who to call first", () => {
  const before = "2027-01-04T06:00:00Z";
  const list = [{ id: "new" }, { id: "hot", lead_status: "hot" }, { id: "late", last_contact_date: before, next_follow_up_date: "2027-01-03" },
    { id: "four", last_contact_date: before, next_follow_up_date: "2027-01-05", next_follow_up_time: "16:00" },
    { id: "one", last_contact_date: before, next_follow_up_date: "2027-01-05", next_follow_up_time: "13:00" }];
  assert.deepEqual(list.sort((a, b) => callOrder(a, b, noon)).map((row) => row.id), ["one", "four", "late", "hot", "new"]);
});
test("a call can be taken back only by its caller, for ten minutes, and only when nothing came after it", () => {
  const stamp = new Date(noon.getTime() - 60000).toISOString();
  const lead = { last_contact_date: stamp, call_undo: { at: stamp, by: "a", before: {} } };
  assert.equal(undoProblem(lead, "a", noon), "");
  assert.match(undoProblem(lead, "b", noon), /no call of yours/);
  assert.match(undoProblem(lead, "a", new Date(noon.getTime() + 11 * 60000)), /10 minutes/);
  assert.match(undoProblem({ ...lead, last_contact_date: noon.toISOString() }, "a", noon), /changed/);
});
test("a file from the office is understood", () => {
  const rows = parseCsv('\uFEFFStudent Name;Mobile No.;Country;Course\r\n"Asha; Rani";90000 11111;UK;Nursing\r\n');
  const columns = guessColumns(rows[0]);
  assert.deepEqual([columns.first_name, columns.phone, columns.preferred_countries, columns.field_of_interest, columns.last_name], [0, 1, 2, 3, -1]);
  const remarks = guessColumns(["Name", "Phone", "Remarks"]);
  assert.deepEqual([remarks.academic_score, remarks.notes], [-1, 2], "remarks are not marks");
  assert.deepEqual(leadRows([["Name", "Phone"], ["Asha Devi R", "9"]], { first_name: 0, phone: 1, last_name: -1 })[0], { first_name: "Asha", last_name: "Devi R", phone: "9" });
});
test("a student needs a real email", () => {
  const lead = { preferred_countries: ["UK"], field_of_interest: "Nursing", phone: "9000011111" };
  assert.deepEqual(conversionDetails(lead).missing, ["email"]);
  assert.deepEqual(conversionDetails({ ...lead, email: "9000011111@lead.flymasters.local" }).missing, ["email"]);
  assert.deepEqual(conversionDetails({ ...lead, email: "qa@example.test" }).missing, []);
});

test("step 2 on the real routes, in two branches", { skip: !process.env.TEST_DATABASE_URL }, async (t) => fixture(async ({ teams, call, pool }) => {
  const { refreshReminders } = await import("../server/lib/alerts.mjs");
  const send = (team, role, path, body = {}, method = "POST") => call(team.tokens[role], path, method, method === "GET" ? undefined : body);
  const read = async (id) => (await pool.query("SELECT data, branch_id FROM app_records WHERE table_name='student_leads' AND id=$1", [id])).rows[0];
  const sql = async (id) => (await pool.query("SELECT lead_status, notes, next_follow_up_date::text AS next FROM student_leads WHERE id=$1", [id])).rows[0];
  const patch = (id, data) => pool.query("UPDATE app_records SET data=data||$2::jsonb WHERE id=$1", [id, JSON.stringify(data)]);
  let phone = 9200000000;
  const tomorrow = indiaDay(new Date(), 1);

  for (const [index, team] of teams.entries()) {
    const other = teams[1 - index];
    const make = async () => JSON.parse((await send(team, "telecaller", "/api/telecaller/leads", { branchId: team.branch, first_name: "QA", phone: String(++phone) })).text);
    const contact = (id, body, who = team) => send(who, "telecaller", `/api/telecaller/leads/${id}/contact`, body);
    const alerts = async () => {
      await refreshReminders({ id: team.telecaller, role: "telecaller" }, { allBranches: false, branchIds: [team.branch] }, [team.telecaller]);
      return (await pool.query("SELECT title, entity_id FROM alert_queue WHERE user_id=$1 AND read_at IS NULL AND entity_type='staff_reminder'", [team.telecaller])).rows;
    };

    await t.test(`${team.code}: a lead needs no email, and a call can be taken back`, async () => {
      const lead = await make();
      assert.ok(lead.id, JSON.stringify(lead));
      assert.equal((await contact(lead.id, { outcome: "no_answer", next_follow_up_date: tomorrow })).status, 200);
      const called = (await read(lead.id)).data;
      assert.deepEqual([called.last_call_outcome, called.no_answer_count, called.next_follow_up_date], ["no_answer", 1, tomorrow]);
      const undo = `/api/telecaller/leads/${lead.id}/contact/undo`;
      assert.equal((await send(other, "telecaller", undo)).status, 403);
      assert.equal((await send(team, "telecaller", undo)).status, 200);
      const back = (await read(lead.id)).data;
      assert.deepEqual([back.last_contact_date, back.next_follow_up_date, back.no_answer_count, back.notes], [null, null, null, ""]);
      assert.equal((await sql(lead.id)).next, null);
      assert.equal((await send(team, "telecaller", undo)).status, 409, "only once");
      const events = (await pool.query("SELECT data->>'kind' AS kind FROM app_records WHERE table_name='calling_history' AND data->>'leadId'=$1 ORDER BY created_at", [lead.id])).rows;
      assert.deepEqual(events.map((row) => row.kind), ["Call", "Call taken back"], "the history keeps both");
    });

    await t.test(`${team.code}: a closed lead is quiet, asks once a month, and can be opened`, async () => {
      const lead = await make();
      assert.equal((await contact(lead.id, { outcome: "not_interested", note: "Studies here" })).status, 200);
      assert.deepEqual([(await read(lead.id)).data.closed_reason], ["not_interested"]);
      const about = async () => (await alerts()).filter((row) => row.entity_id.startsWith(lead.id));
      assert.equal((await about()).length, 0);
      await patch(lead.id, { closed_at: new Date(Date.now() - 31 * 86400000).toISOString() });
      assert.match((await about())[0].title, /once more/);
      await patch(lead.id, { closed_at: new Date(Date.now() - 220 * 86400000).toISOString() });
      assert.equal((await about()).length, 0, "silent after six months");
      assert.equal((await send(other, "branch_head", `/api/leads/${lead.id}/reopen`)).status, 403);
      assert.equal((await send(team, "branch_head", `/api/leads/${lead.id}/reopen`)).status, 200);
      const open = (await read(lead.id)).data;
      assert.deepEqual([open.closed_at, open.next_follow_up_date], [null, indiaDay()]);
      assert.equal((await send(team, "branch_head", `/api/leads/${lead.id}/reopen`)).status, 409);
    });

    await t.test(`${team.code}: a promised time rings at its time, not before`, async () => {
      const lead = await make();
      assert.equal((await contact(lead.id, { outcome: "callback", next_follow_up_date: indiaDay(), next_follow_up_time: "25:00" })).status, 400);
      assert.equal((await contact(lead.id, { outcome: "callback", next_follow_up_date: indiaDay(), next_follow_up_time: "23:59" })).status, 200);
      const about = async () => (await alerts()).filter((row) => row.entity_id.startsWith(lead.id));
      assert.equal((await about()).length, 0);
      await patch(lead.id, { next_follow_up_time: "00:00" });
      assert.equal((await about())[0].title, "Call QA now, as promised");
    });

    await t.test(`${team.code}: many next calls at once, only my own called leads`, async () => {
      const mine = await make(), fresh = await make();
      await contact(mine.id, { outcome: "connected", next_follow_up_date: indiaDay() });
      const body = { ids: [mine.id, fresh.id, other.lead], date: tomorrow };
      const reply = await send(team, "telecaller", "/api/telecaller/next-call", body);
      assert.deepEqual(JSON.parse(reply.text), { moved: 1, skipped: 2 });
      assert.equal((await read(mine.id)).data.next_follow_up_date, tomorrow);
      assert.notEqual((await read(other.lead)).data.next_follow_up_date, tomorrow);
      assert.equal((await send(team, "telecaller", "/api/telecaller/next-call", { ...body, date: "2001-01-01" })).status, 400);
    });

    await t.test(`${team.code}: an email added before converting`, async () => {
      const lead = await make(), details = `/api/telecaller/leads/${lead.id}/details`;
      const body = { first_name: "QA", last_name: "", phone: lead.phone, field_of_interest: "Nursing", academic_score: "", preferred_countries: ["UK"] };
      assert.equal((await send(team, "telecaller", details, { ...body, email: "wrong" }, "PATCH")).status, 400);
      const email = `${randomUUID()}@example.test`;
      assert.equal((await send(team, "telecaller", details, { ...body, email }, "PATCH")).status, 200);
      assert.equal((await read(lead.id)).data.email, email);
      const second = await make();
      assert.equal((await send(team, "telecaller", `/api/telecaller/leads/${second.id}/details`, { ...body, phone: second.phone, email }, "PATCH")).status, 409);
    });

    await t.test(`${team.code}: documents and steps of a lead, to look at only`, async () => {
      const lead = await make(), user = randomUUID(), base = `/api/telecaller/leads/${lead.id}`;
      await patch(lead.id, { user_id: user });
      await contact(lead.id, { outcome: "connected", note: "First talk", next_follow_up_date: tomorrow });
      const doc = async (type, status, comments) => {
        const id = randomUUID(), path = `qa/${id}`;
        await pool.query("INSERT INTO app_storage(path,data_url) VALUES($1,'data:text/plain;base64,UUE=')", [path]);
        await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'documents',$2,$3)", [id, { user_id: user, document_type: type, status, file_path: path, file_name: "qa.txt", admin_comments: comments }, team.branch]);
        return id;
      };
      const marks = await doc("12th mark sheet", "rejected", "The scan is blurred"), passport = await doc("Passport", "uploaded");
      const mine = JSON.parse((await send(team, "telecaller", "/api/telecaller/state", undefined, "GET")).text).leads.find((row) => row.id === lead.id);
      assert.deepEqual([mine.step, mine.document_problem, mine.unread, mine.last_note], ["Uploaded Passport", true, 0, "First talk"]);
      assert.equal(leadGroup(mine), "active");
      const profile = JSON.parse((await send(team, "telecaller", `${base}/profile`, undefined, "GET")).text);
      assert.deepEqual(profile.documents.filter((row) => row.id).map((row) => [row.name, row.state, row.note, row.canOpen]), [["12th mark sheet", "problem", "The scan is blurred", true], ["Passport", "waiting", "", false]]);
      assert.equal(profile.connected, 1);
      const open = (id, who = team) => send(who, "telecaller", `${base}/documents/${id}/file`, undefined, "GET");
      assert.equal(JSON.parse((await open(marks)).text).fileName, "qa.txt");
      assert.equal((await open(passport)).status, 403, "private details stay closed");
      assert.equal((await open(marks, other)).status, 403);
      assert.equal((await send(other, "telecaller", `${base}/profile`, undefined, "GET")).status, 403);
      assert.equal((await open(randomUUID())).status, 404);
      await pool.query("INSERT INTO app_records(id,table_name,data) VALUES($1,'user_favorites',$2)", [randomUUID(), { user_id: user, university_id: "qa-none" }]);
      assert.equal((await pool.query("SELECT count(*)::int n FROM lead_activity WHERE lead_id=$1 AND kind='university'", [lead.id])).rows[0].n, 1, "a saved university is in the timeline");
    });

    await t.test(`${team.code}: a note without a call, and study answers`, async () => {
      const lead = await make(), base = `/api/telecaller/leads/${lead.id}`;
      assert.equal((await send(team, "telecaller", `${base}/note`, { text: " " })).status, 400);
      assert.equal((await send(other, "telecaller", `${base}/note`, { text: "x" })).status, 403);
      assert.equal((await send(team, "telecaller", `${base}/note`, { text: "Father decides" })).status, 200);
      const noted = (await read(lead.id)).data;
      assert.deepEqual([noted.last_note, noted.last_contact_date ?? null], ["Father decides", null], "a note is not a call");
      const body = { preferred_countries: ["UK"], home_city: "Guntur", target_degree: "Masters", study_budget: "20 lakh rupees", highest_qualification: "Bachelors" };
      assert.equal((await send(team, "telecaller", `${base}/details`, { ...body, target_degree: "Wizard" }, "PATCH")).status, 400);
      assert.equal((await send(team, "telecaller", `${base}/details`, body, "PATCH")).status, 200);
      const saved = (await read(lead.id)).data;
      assert.deepEqual([saved.preferences.home_city, saved.preferences.target_degree, saved.preferences.study_budget, saved.current_qualification, saved.home_city ?? ""], ["Guntur", "Masters", "20 lakh rupees", "Bachelors", ""]);
      const events = (await pool.query("SELECT kind, detail->>'text' AS text, actor_id FROM lead_activity WHERE lead_id=$1 AND kind IN ('note','details') ORDER BY id", [lead.id])).rows;
      assert.deepEqual(events.map((row) => [row.kind, row.text]), [["note", "Father decides"], ["details", "Countries, Home city, Qualification, Degree wanted, Yearly budget"]]);
      assert.equal(events[1].actor_id, team.telecaller);
    });

    await t.test(`${team.code}: leads from a file`, async () => {
      const known = await make(), a = String(++phone), b = String(++phone);
      const rows = [{ first_name: "QA A", phone: a, preferred_countries: "UK" }, { first_name: "QA B", phone: `+91 ${b}`, preferred_countries: "Narnia" },
        { first_name: "QA again", phone: a }, { first_name: "QA known", phone: known.phone }, { first_name: "QA no phone", phone: "12" }, { first_name: "", phone: String(++phone) }];
      const body = { rows, branchId: team.branch, telecallerIds: [team.telecaller], source: "QA fair" };
      const count = async () => (await pool.query("SELECT count(*)::int n FROM app_records WHERE table_name='student_leads'")).rows[0].n;
      const start = await count();
      const checked = JSON.parse((await send(team, "branch_head", "/api/leads/import", body)).text);
      assert.deepEqual(checked.results.map((row) => row.state), ["new", "new", "repeat", "known", "wrong", "wrong"]);
      assert.equal(await count(), start, "checking saves nothing");
      const reply = await send(team, "branch_head", "/api/leads/import", { ...body, dryRun: false });
      assert.equal(JSON.parse(reply.text).added, 2, reply.text);
      assert.equal(await count(), start + 2);
      const saved = (await pool.query("SELECT data, branch_id FROM app_records WHERE data->>'phone'=$1", [`+91${b}`])).rows[0];
      assert.deepEqual([saved.branch_id, saved.data.assigned_telecaller_id, saved.data.lead_source, saved.data.preferred_countries], [team.branch, team.telecaller, "QA fair", []]);
      assert.match(saved.data.notes, /Narnia/);
      const again = JSON.parse((await send(team, "branch_head", "/api/leads/import", { ...body, dryRun: false })).text);
      assert.equal(again.added, 0, "sending the same file twice adds nobody");
      // Only the person's own branch, and only its telecallers.
      assert.notEqual((await send(other, "branch_head", "/api/leads/import", body)).status, 200);
      assert.notEqual((await send(team, "branch_head", "/api/leads/import", { ...body, telecallerIds: [other.telecaller] })).status, 200);
      for (const role of ["telecaller", "counselor", "accountant"]) assert.ok([401, 403].includes((await send(team, role, "/api/leads/import", body)).status), role);
    });
  }
}));
