import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "../scripts/k6/fixture.mjs";

test("student and staff read the same list, and only staff see a partner", { skip: !process.env.TEST_DATABASE_URL }, () => fixture(async ({ teams, call, pool }) => {
  const [team, other] = teams;
  const send = async (token, path, method = "GET", body) => { const r = await call(token, path, method, body); let data = {}; try { data = JSON.parse(r.text || "{}"); } catch { /* text */ } return { status: r.status, text: r.text, ...data }; };
  const batch = (await pool.query("SELECT gen_random_uuid() AS id")).rows[0].id;
  await pool.query("INSERT INTO catalog_imports SELECT (jsonb_populate_record(NULL::catalog_imports, $1)).*", [{ id: batch, file: "qa.csv", dataset: "QA", status: "applied", sha256: batch, actor: "qa", priority: 1, created_at: new Date().toISOString() }]).catch(async () => {
    const need = (await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='catalog_imports' AND is_nullable='NO' AND column_default IS NULL AND column_name<>'id' AND table_schema=current_schema()")).rows;
    await pool.query(`INSERT INTO catalog_imports(id${need.map((c) => "," + c.column_name).join("")}) VALUES('${batch}'${need.map((c) => (/int|num/.test(c.data_type) ? ",1" : /json/.test(c.data_type) ? ",'{}'" : /time/.test(c.data_type) ? ",now()" : /bytea/.test(c.data_type) ? ",''" : ",'qa'")).join("")})`);
  });
  const school = async (id, name, program) => {
    await pool.query("INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,city,active,priority,import_id) VALUES($1,'GB','United Kingdom',$2,$3,$1,'London',true,1,$4)", [id, name, name.toLowerCase(), batch]);
    await pool.query(`INSERT INTO catalog_programs(id,university_id,name,normalized,level,course,fee_text,intakes,eligibility,ielts,scholarship,source_file,source_sheet,source_row,import_id,priority,fingerprint)
      VALUES($1,$2,'MSc Computer Science','msc computer science','masters','Computer Science','£20000',$3,$4,$5,'Yes','qa','qa',1,$6,1,$1)`, [`${id}-p`, id, program.intakes, program.eligibility, program.ielts, batch]);
  };
  await school("qa-a", "QA Alpha", { intakes: ["Sep"], eligibility: "minimum 60%", ielts: "6.5" });
  await school("qa-b", "QA Beta", { intakes: ["Sep"], eligibility: "minimum 60%", ielts: "6.5" });
  await school("qa-c", "QA Cedar", { intakes: ["Sep"], eligibility: "minimum 60%", ielts: "7.5" });
  await (await import("../server/lib/catalog/publicSearch.mjs")).catalogueIndex((await import("../server/lib/db.mjs")).pool, { fresh: true });

  const student = team.tokens.student, staff = team.tokens.counselor, lead = `/api/case/lead/${team.studentLead}/matches`;
  const set = (patch) => pool.query("UPDATE app_records SET data=data||$2 WHERE table_name='profiles' AND data->>'user_id'=$1", [String(team.student), patch]);
  await set({ target_degree: "", interested_countries: [], course_preferences: "", study_country_answer: "" });
  assert.ok((await send(student, "/api/case/me/matches")).ask.length, "the plan is asked first");
  await set({ target_degree: "Masters", study_country_answer: "UK", interested_countries: ["UK"], course_preferences: "Computer Science", bachelors_score: "72%", highest_qualification: "Bachelors", preferred_intake: "September 2027", study_budget: "30 lakh rupees",
    test_scores: [{ type: "IELTS", score: "6.5", date: "", parts: { listening: "6.5", reading: "6.5", writing: "6.5", speaking: "6.5" } }] });
  const mine = await send(student, "/api/case/me/matches");
  assert.equal(mine.status, 200, mine.text);
  assert.deepEqual(mine.top.map((row) => row.university), ["QA Alpha", "QA Beta"]);
  assert.deepEqual(mine.low[0].no, ["You need IELTS 7.5, you have 6.5"]);

  // The mark changes only the order of two equal ones, and never reaches the student.
  for (const role of ["admin", "branch_head", "telecaller", "counselor", "student"]) assert.ok((await send(team.tokens[role], "/api/config/partner-universities", "POST", { university_id: "qa-b", on: true })).status >= 400, role);
  const index = (await send(staff, lead)).top.find((row) => row.university === "QA Beta");
  assert.equal((await send(team.tokens.super_admin, "/api/config/partner-universities", "POST", { university_id: index.university_id, on: true })).status, 200);
  const after = await send(student, "/api/case/me/matches"), seen = await send(staff, lead);
  assert.deepEqual(after.top.map((row) => row.university), ["QA Beta", "QA Alpha"]);
  assert.equal(after.text.includes("partner"), false);
  assert.deepEqual(seen.top.map((row) => [row.university, row.partner]), [["QA Beta", true], ["QA Alpha", false]]);
  assert.equal((await send(student, "/__local_db?table=partner_universities")).text.includes("qa-b"), false);
  assert.ok((await send(student, "/api/config/partner-universities")).status >= 400);

  // Only the staff of this student.
  assert.equal((await send(other.tokens.counselor, lead)).status, 404);
  assert.equal((await send(student, lead)).status, 403);
  assert.equal((await send(staff, "/api/case/me/matches")).status, 403);

  // "Send all": the student hears once. The same course cannot be sent twice.
  const give = (row, extra) => send(staff, "/api/counselor/shortlists", "POST", { student_id: team.student, university_name: row.university, course_name: row.course, university_id: row.id, location: "London, UK", ...extra });
  const bells = async () => (await pool.query("SELECT data->>'message' AS m FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'title'='New university shortlist'", [String(team.student)])).rows;
  assert.equal((await give(seen.top[0], { quiet: true, sent: 2 })).status, 200);
  assert.equal((await give(seen.top[1], { sent: 2 })).status, 200);
  assert.deepEqual((await bells()).map((row) => row.m), ["Your counselor added 2 courses to your shortlist."]);
  assert.equal((await give(seen.top[1], {})).status, 409);

  // "I want something else" is a message the counselor must answer.
  assert.equal((await send(student, "/api/case/me/something-else", "POST", { wants: [] })).status, 400);
  assert.equal((await send(student, "/api/case/me/something-else", "POST", { wants: ["<b>"] })).status, 400);
  const id = "3f0e9a56-8c1c-4b57-9d0e-2b4a1c9f7e11";
  for (let n = 0; n < 2; n += 1) assert.equal((await send(student, "/api/case/me/something-else", "POST", { wants: ["A lower fee"], note: "Only Texas", client_message_id: id })).status, 200);
  const said = (await pool.query("SELECT data->>'body' AS b FROM app_records WHERE table_name='case_messages' AND data->>'body' LIKE 'I want something else%'")).rows;
  assert.deepEqual(said.map((row) => row.b), ["I want something else: a lower fee. Only Texas"], "sent once");
}));
