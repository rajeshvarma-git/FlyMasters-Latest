import { rankedIds } from "../src/shared/rankedIds.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { randomUUID, createHmac } from "node:crypto";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test(
  "direct and referred signup and six branch handoffs preserve one case and scoped access with simulated Meta",
  { skip: !url },
  async () => {
    const schema = "otp_test_" + process.pid;
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query("CREATE SCHEMA " + schema);
    process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
    Object.assign(process.env, {
      ADMIN_ALL_BRANCHES: "false",
      STATE_CACHE_MS: process.env.FM_SCOPE_CACHE_MS || "100",
      WHATSAPP_API_KEY: "simulation",
      WHATSAPP_PHONE_NUMBER_ID: "test",
      WHATSAPP_APP_SECRET: "test-secret",
      WHATSAPP_OUTREACH_TEMPLATE_NAME: "",
    });
    const { pool } = await import("../server/lib/db.mjs");
    const { getPool } = await import("../server/student/postgres.ts");
    const realFetch = globalThis.fetch;
    let server;
    try {
      await (await import("../server/lib/migrate.mjs")).migrate();
      await (await import("../server/lib/switches.mjs")).setSwitch(pool,"student_signup_code",true,{id:"qa"});
      const app = express();
      app.set("trust proxy",1);
      let testIp=1;
      app.use(
        express.json({limit:"32mb",
          verify: (req, res, buf) => {
            req.rawBody = buf;
          },
        }),
      );
      app.use((await import("../server/lib/identityInput.mjs")).identityInput);
      for (const file of ["student", "cases", "core", "partner", "config", "counselor", "documentSetup"])
        app.use((await import("../server/routes/" + file + ".mjs")).default);
      app.use((err,req,res,next)=> res.locals.manualTest ? res.status(500).json({signal:res.getHeader("X-FM-Test")}) : next(err));
      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      const origin = "http://127.0.0.1:" + server.address().port;
      const {refreshSwitches}=await import("../server/lib/switches.mjs");
      const configKeys=["GMAIL_USER","SMTP_USER","RESEND_API_KEY"];
      const saved=configKeys.map(k=>process.env[k]);
      try {
        process.env.GMAIL_USER=process.env.SMTP_USER="";
        for(const whatsapp of [true,false]){
          await refreshSwitches({query:async()=>({rows:[{data:{key:"student_whatsapp_reset",value:whatsapp}}]})});
          for(const email of [false,true]){
            process.env.RESEND_API_KEY=email?"QA-test-only":"";
            const response=await realFetch(origin+"/__auth/recovery-options");
            assert.equal(response.status,200);
            assert.equal(response.headers.get("cache-control"),"public, max-age=60");
            assert.deepEqual(await response.json(),{whatsapp,email});
          }
        }
      } finally {
        configKeys.forEach((k,i)=>{if(saved[i]===undefined)delete process.env[k];else process.env[k]=saved[i];});
        await refreshSwitches(pool);
      }
      let token,
        code,
        sends = 0,
        missingId = false;
      globalThis.fetch = async (input, init) => {
        assert.equal(new URL(input).hostname, "graph.facebook.com");
        const body = JSON.parse(init.body);
        assert.equal(body.type, "template");
        code = body.template.components[0].parameters[0].text;
        sends++;
        if (missingId) return Response.json({ messages: [] });
        return Response.json({ messages: [{ id: "mock-" + sends }] });
      };
      const times = {};
      async function call(path, body, status = 200, headers = {}) {
        const start = performance.now();
        const res = await realFetch(origin + path, {
          method: body ? "POST" : "GET",
          headers: {
            "x-forwarded-for":"192.0.2."+testIp,
            ...headers,
            "content-type": "application/json",
            ...(token ? { authorization: "Bearer " + token } : {}),
          },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (status !== null) assert.equal(res.status, status, path + " " + res.status + " " + (data.error || ""));
        if (status === 200) (times[path] ??= []).push(performance.now() - start);
        return status === null ? res.status : data;
      }
      const wa = "/api/whatsapp/";
      async function receipt(id, status) {
        const event = { id, status, timestamp: Math.floor(Date.now() / 1000) };
        const payload = { entry: [{ changes: [{ field: "messages", value: { statuses: [event] } }] }] };
        const signature = createHmac("sha256", "test-secret").update(JSON.stringify(payload)).digest("hex");
        await call(wa + "webhook", payload, 200, { "x-hub-signature-256": "sha256=" + signature });
      }
      async function delivery(id) {
        const { rows } = await pool.query(
          "SELECT data->>'wa_status' AS status FROM app_records WHERE table_name='whatsapp_verifications' AND data->>'wa_message_id'=$1",
          [id],
        );
        return rows[0]?.status;
      }
      const n = Number(process.env.FM_OTP_BENCH || 0);
      const logins = [], ids = [], staff = [];
      const partners = [];
      if(!n){
            const { rows: branches } = await pool.query("INSERT INTO branches(name,code) VALUES ('QA Hyderabad','HYD'),('QA Vizag','VIZ') RETURNING id");
            ids.push(...branches.map(b => b.id));
      }
      if (!n) {
        const { createAccount } = await import("../server/lib/accountWrites.mjs");
        const { hashPassword } = await import("../server/lib/password.mjs");
        for (const ref of ["ABC123", "XYZ789"]) {
          const id = randomUUID(), email = ref.toLowerCase() + "@example.test", password = "local-test-password";
          await createAccount(pool, { id, email, passwordHash: hashPassword(password), role: "partner" });
          await pool.query("INSERT INTO partners(id,user_id,full_name,referral_code,is_active,login_enabled) VALUES ($1,$3,'Agent',$2,true,true)", [id, ref, id]);
          if (!partners.length) {
            const denied=await call('/__auth',{action:'signin',email,password},403);
            assert.match(denied.error,/staff/i,'BUG-12 staff credentials must never create a student session');
          }
          partners.push({ id, token: (await call("/api/auth/signin", { email, password })).token });
        }
      }
      for (let i = 0; i < (n ? 13 : 6); i++) {
        testIp=i+1;
        const referred = !n && (i === 2 || i === 3);
        if(referred) await pool.query("UPDATE partners SET branch_id=$1 WHERE id=$2",[ids[i%2],partners[0].id]);
        const { session } = await call("/__auth", {
          action: "signup", branch_id: !n && !referred ? ids[i%2] : undefined,
          referral_code: referred ? " abc123 " : undefined,
          email: "otp" + i + "@example.test",
          password: "local-test-password",
          user_metadata: { first_name: "Example" },
        });
        token = session.access_token;
        if (!n) await call("/__auth", {
          action: "signup", email: "OTP" + i + "@example.test", password: "local-test-password", referral_code: "XYZ789",
        }, 409);
        async function returnToChat() {
          await call("/__auth", { action: "signout" });
          token = null;
          const signedIn = await call("/__auth", { action: "signin", email: "otp" + i + "@example.test", password: "local-test-password" });
          token = signedIn.session.access_token;
        }
        if (i === 0 && n)
          await pool.query(
            `
        INSERT INTO app_records (id,table_name,data)
        SELECT t||i,t,jsonb_build_object('user_id','fixture-'||i,'phone_number','0000000000','created_at',now())
        FROM generate_series(1,$1::int) i CROSS JOIN unnest(ARRAY['student_leads','profiles','whatsapp_verifications']) AS t`,
            [n],
          );
        const phone_number = "+919000000" + String(i).padStart(3, "0");
        assert.equal((await call(wa + "verification-status")).verified, false);
        assert.equal((await call(wa + "verification-status")).portal_required, true);
        await call("/api/case/me", undefined, 403);
        for (const table of ["universities", "user_favorites", "applications", "documents", "student_leads"]) {
          assert.equal((await call("/__local_db?table=" + table, undefined, 403)).code, "WHATSAPP_VERIFICATION_REQUIRED");
        }
        await call("/__local_db", {action:"insert",table:"user_favorites"}, 403);
        await call("/__branches", undefined, 403);
        await call("/__storage", undefined, 403);
        await call("/__local_db?table=user_roles");
        await call(wa + "send-otp", { phone_number });
        assert.equal(sends, i + 1);
        if (!i || referred) await returnToChat();
        const pending = await call(wa + "verification-status");
        assert.equal(pending.code_pending, true);
        assert.equal(pending.phone_number.replace(/ /g, ""), phone_number);
        if (!i) {
          assert.equal(await delivery("mock-1"), "accepted");
          await receipt("mock-1", "delivered");
          await receipt("mock-1", "sent");
          assert.equal(await delivery("mock-1"), "delivered");
          await call(wa + "send-otp", { phone_number }, 429);
          assert.equal(sends, 1);
          await call(wa + "verify-otp", { phone_number, code: "000000" }, 400);
        }
        assert.equal((await call(wa + "verify-otp", { phone_number, code })).verified, true);
        assert.equal((await call(wa + "verification-status")).verified, true);
        assert.equal((await call(wa + "verification-status")).portal_required, true);
        for (const table of ["universities", "user_favorites", "applications", "documents", "student_leads"])
          await call("/__local_db?table=" + table, undefined, 403);
        await call("/__branches", undefined, 403);
        await call("/__storage", undefined, 403);
        await call("/__local_db", { action: "insert", table: "user_favorites" }, 403);
        if (!i) await call(wa + "verify-otp", { phone_number, code }, 400);
        const thread = await call("/api/case/me");
        assert.equal(thread.intake_complete, false);
        if (!n) await call("/api/case/me/messages", { message: "Confirm" }, 400);
        let oldSummary;
        const answers = [
          "Hyderabad","UK","Masters","INR 20 lakhs","Computer Science","September 2027",
          "BTech","80%","2025",i===4?"Other: Cambridge C2":"Not sure",
          ...(referred ? ["Edit country", "Canada"] : []),
          "Confirm",
        ];
        for (const [index, message] of answers.entries()) {
          if (!i && index === 1) {
            await returnToChat();
            await pool.query(`UPDATE app_records SET data=data || '{"assigned_telecaller_id":"test-caller"}'::jsonb
              WHERE table_name='student_leads' AND data->>'user_id'=$1`, [session.user.id]);
          }
          if ((referred && [1,5,10].includes(index)) || (!i && index===10)) await returnToChat();
          const resume = await call("/api/case/me");
          if (!i && index === 1) {
            assert.equal(resume.owner.role, "ai");
            assert.equal(resume.intake_field, "country");
            await pool.query(`UPDATE app_records SET data=data || '{"assigned_telecaller_id":null}'::jsonb
              WHERE table_name='student_leads' AND data->>'user_id'=$1`, [session.user.id]);
          }
          assert.equal(resume.conversation_id, thread.conversation_id);
          await call("/api/case/me/recommendations", undefined, 403);
          const payload = { message, client_message_id: "student-answer-retry-" + index, expected_field: resume.intake_field, summary_version: resume.summary_version };
          if (message === "Edit country") oldSummary = resume.summary_version;
          if (message === "Confirm") {
            assert.equal(resume.intake_field,"confirm");
            assert.ok(resume.summary_version);
            if (referred) {
              assert.ok(oldSummary);
              assert.notEqual(oldSummary, resume.summary_version);
              assert.ok(resume.messages.at(-1).body.includes("Canada"));
              await call("/api/case/me/messages", { ...payload, summary_version: oldSummary }, 409);
            }
            await call("/api/case/me/messages", { ...payload, summary_version: undefined }, 409);
            assert.equal((await call(wa + "verification-status")).portal_required, true);
          }
          const reply = await call("/api/case/me/messages", payload);
          await call("/api/case/me/messages", payload);
          await call("/api/case/me/messages", { ...payload, client_message_id: "stale-tab-answer-" + index }, 409);
          assert.equal((await call("/api/case/me")).messages.length, resume.messages.length + reply.messages.length);
          assert.equal(reply.intake_complete, index === answers.length - 1, reply.messages.at(-1)?.body);
        }
        assert.equal((await call(wa + "verification-status")).portal_required, false);
        await call("/__local_db?table=universities");
        const refreshed = await call("/api/case/me");
        assert.equal(refreshed.intake_complete, true);
        assert.equal(refreshed.conversation_id, thread.conversation_id);
        const { rows } = await pool.query(
          "SELECT table_name,data FROM app_records WHERE table_name IN ('profiles','student_leads') AND data->>'user_id'=$1",
          [session.user.id],
        );
        assert.equal(rows.length, 2);
        const profile = rows.find((r) => r.table_name === "profiles").data;
        const lead = rows.find((r) => r.table_name === "student_leads").data;
        assert.equal(profile.whatsapp_verified, true);
        assert.equal(lead.whatsapp_verified, true);
        if (!n) {
          const studentToken = token;
          if (!i) {
            const { createAccount } = await import("../server/lib/accountWrites.mjs");
            const { hashPassword } = await import("../server/lib/password.mjs");
            const password = "local-test-password";
            const passwordHash = hashPassword(password);
            for (const [index, branchIds] of [[ids[0]], [ids[1]], ids, [], [ids[1]], [ids[0]]].entries()) {
              const email = `staff${index}@example.test`;
              const role = index === 3 ? "super_admin" : index >= 4 ? "branch_head" : "admin";
              await createAccount(pool, { id: "staff-" + index, email, passwordHash, role, branchIds, metadata: {} });
              token = null;
              const login = await call("/api/auth/signin", { email, password });
              assert.ok(login.token);
              logins.push(login.token);
            }
            token=logins[0];
            await call('/api/config/test-error',{},403);
            token=logins[3];
            assert.equal((await call('/api/config/test-error',{},500)).signal,'manual_test');
            assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE action='system.manual_test'")).rowCount,1);
            for (const branchId of ids) {
              const team = [];
              for (const role of ["telecaller", "counselor", "counselor"]) {
                token = logins[3];
                const email = `team${staff.length}-${team.length}@example.test`;
                const person = await call("/api/users", { email, password, firstName: role, lastName: "QA", role, branchId });
                const login = await call("/api/auth/signin", { email, password });
                team.push({ ...person, role, token: login.token });
              }
              staff.push(team);
            }
          }
          const home = i % 2, away = 1 - home;
          const check = async (index, visible) => {
            token = logins[index];
            const state = await call("/api/state");
            const matches = row => row.user_id === session.user.id || row.email === lead.email;
            assert.deepEqual(state.leads.filter(matches).map(row => row.id), visible ? [lead.id] : []);
            if (!visible) assert.equal(state.users.some(matches), false);
            const saved = await pool.query(`SELECT id FROM app_records WHERE table_name='student_leads'
              AND (data->>'user_id'=$1 OR data->>'email'=$2)`, [session.user.id, lead.email]);
            assert.deepEqual(saved.rows.map(row => row.id), [lead.id]);
            const sql = await pool.query("SELECT id FROM student_leads WHERE user_id::text=$1 OR lower(email)=lower($2)", [session.user.id, lead.email]);
            assert.ok(sql.rows.every(row => row.id === lead.id), "unexpected additional SQL lead");
          };
          const patch = async (index, body, status = 200) => {
            const response = await realFetch(origin + "/api/leads/" + lead.id, {
              method: "PATCH", headers: { authorization: "Bearer " + logins[index], "content-type": "application/json" },
              body: JSON.stringify(body),
            });
            assert.equal(response.status, status, await response.text());
          };
          await check(3, true); // Signup placement survives the global read.
          token = studentToken;
          await call("/__branch_choice", { branchId: ids[away] },403);
          await check(away, false);
          await check(away, false);
          await check(4 + home, false);
          for (const index of [home, 2, 3]) await check(index, true);
          await new Promise(resolve => setTimeout(resolve, Number(process.env.STATE_CACHE_MS) + 20));
          await check(away, false);
          const caller = staff[home][i < 2 ? 0 : 1];
          const owner = staff[home][i < 4 ? 1 : 2];
          await patch(home, { assigned_telecaller_id: caller.id, expectedState: "lead", expectedCallerId: null });
          // A caller can change the shared record while a student has a form open.
          const url = "/api/case/me/profile";
          const details = await realFetch(origin + "/api/" + caller.role + "/leads/" + lead.id + "/details", {
            method: "PATCH", headers: { authorization: "Bearer " + caller.token, "content-type": "application/json" },
            body: JSON.stringify({ preferred_countries: ["UK"], field_of_interest: "Mathematics" }),
          });
          assert.equal(details.status, 200, await details.text());
          token = studentToken;
          const readPair = async () => {
            const result = await pool.query("SELECT table_name,data,branch_id FROM app_records WHERE table_name IN ('profiles','student_leads') AND data->>'user_id'=$1 ORDER BY table_name", [session.user.id]);
            assert.equal(result.rowCount, 2);
            assert.equal(result.rows[1].branch_id, ids[home]);
            return result.rows.map(r => r.data);
          };
          const before = await readPair();
          assert.equal(before[0].course_preferences, "Mathematics");
          const fields = "tenth_grade_score twelfth_grade_score bachelors_degree bachelors_institution masters_degree masters_score masters_institution backlogs_history preferred_intake study_budget student_notes first_name last_name phone country passport_number".split(" ");
          const form = {
            ...Object.fromEntries(fields.map(k => [k, before[0][k] ?? null])),
            expected_updated_at: before[0].updated_at, highest_qualification: "BTech", target_degree: "Masters",
            bachelors_score: "85%", test_scores: [], interested_countries: [" UK ", "UK", "Canada"],
            course_preferences: "Physics", date_of_birth: "2001-01-15",
          };
          await call(url, { ...form, expected_updated_at: profile.updated_at }, 409);
          if (i < 2) {
            await pool.query("ALTER TABLE app_records ADD CONSTRAINT reject_profile_save CHECK (table_name <> 'student_leads' OR data->>'field_of_interest' <> 'Physics') NOT VALID");
            try { await call(url, form, 500); }
            finally { await pool.query("ALTER TABLE app_records DROP CONSTRAINT reject_profile_save"); }
          }
          assert.deepEqual(await readPair(), before);
          const count = (await call("/api/case/me")).messages.length;
          const competing = { ...form, course_preferences: "Chemistry" };
          const outcomes = await Promise.all([call(url, form, null), call(url, competing, null)]);
          assert.deepEqual([...outcomes].sort(), [200, 409]);
          const winner = outcomes[0] === 200 ? form : competing;
          const after = await readPair();
          for (let retry = 0; retry < 2; retry++) assert.equal((await call(url, winner)).updated_at, after[0].updated_at);
          assert.deepEqual(await readPair(), after);
          const own = async table => (await call("/__local_db?table=" + table)).rows.filter(r => r.user_id === session.user.id);
          const profiles = await own("profiles"), cases = await own("student_leads");
          // A stale session cannot overwrite the winner. A valid session can still retry.
          token = "expired-" + session.user.id;
          await pool.query("INSERT INTO auth_sessions(token,user_id,expires_at) VALUES ($1,$2,now()-interval '1 minute')", [token,session.user.id]);
          await call(url, { ...winner, expected_updated_at: after[0].updated_at, course_preferences: "Stale edit" }, 401);
          assert.deepEqual(await readPair(), after);
          token = studentToken;
          assert.equal((await call(url, winner)).updated_at, after[0].updated_at);
          // Concurrent tabs should read the saved profile without changing either record.
          const reads = await Promise.all(Array.from({length: 6}, () => call("/__local_db?table=profiles")));
          for (const {rows} of reads) {
            assert.deepEqual(rows.filter(row => row.user_id === session.user.id), profiles);
            for (const row of rows.filter(row => row.user_id !== session.user.id)) {
              assert.equal(row.user_id, caller.id);
              assert.ok(Object.keys(row).every(key => ["user_id", "first_name", "last_name", "full_name"].includes(key)));
            }
          }
          assert.deepEqual(await readPair(), after);
          assert.equal(profiles.length, 1);
          assert.equal(cases.length, 1);
          assert.equal(profiles[0].updated_at, after[0].updated_at);
          assert.equal(cases[0].id, lead.id);
          assert.equal(cases[0].field_of_interest, winner.course_preferences);
          assert.equal(profiles[0].date_of_birth, form.date_of_birth);
          assert.equal(after[0].date_of_birth, form.date_of_birth);
          assert.equal(after[0].course_preferences, winner.course_preferences);
          assert.equal(after[1].field_of_interest, winner.course_preferences);
          assert.deepEqual(after[0].interested_countries, ["UK", "Canada"]);
          assert.deepEqual(after[1].preferred_countries, after[0].interested_countries);
          assert.equal(after[1].preferences.target_degree, "Masters");
          assert.equal(after[1].current_qualification, "BTech");
          assert.equal((await call("/api/case/me")).messages.length, count);
          await new Promise(resolve => setTimeout(resolve, Number(process.env.STATE_CACHE_MS) + 20));
          token = logins[home];
          assert.equal((await call("/api/state")).leads.find(r => r.id === lead.id).field_of_interest, winner.course_preferences);
          await check(away, false);
          token = studentToken;
          const choices = await verifyRanking({ pool, call, own, i, user: session.user.id, subject: winner.course_preferences });
          const readChoices = async (auth, allowed) => {
            token = auth;
            const response = await call("/api/case/lead/" + lead.id + "/preferences", undefined, allowed ? 200 : 404);
            if (allowed) assert.deepEqual(response.choices, choices);
          };
          for (const index of [home, 2, 3, 5 - home]) await readChoices(logins[index], true);
          for (const index of [away, 4 + home]) await readChoices(logins[index], false);
          await readChoices(staff[away][0].token, false);
          await readChoices(caller.token, true);
          token = caller.token;
          for (let attempt = 0; attempt < 2; attempt++)
            await call(`/api/${caller.role}/leads/${lead.id}/convert`, {});
          await check(away, false);
          await new Promise(resolve => setTimeout(resolve, Number(process.env.STATE_CACHE_MS) + 20));
          await check(away, false);
          const decision = { assigned_counselor_id: owner.counselorId, expectedState: "student", expectedCounselorId: null };
          await patch(away, decision, 403);
          await patch(home, decision);
          await patch(home, decision, 409);
          await readChoices(owner.token, true);
          await readChoices(caller.token, caller.id === owner.id);
          await readChoices(staff[away][1].token, false);
          await readChoices(logins[home], true);
          await readChoices(logins[away], false);
          if (!i) {
            const change = async (actor, branchIds, status) => {
              const response = await realFetch(origin + "/api/users/staff-2/branches", {
                method: "PUT", headers: { authorization: "Bearer " + logins[actor], "content-type": "application/json" },
                body: JSON.stringify({ branchIds, expectedBranchIds: branchIds.length === 1 ? ids : [ids[away]], expectedRole: "admin", reason: "Temporary coverage review" }),
              });
              assert.equal(response.status, status, await response.text());
            };
            await change(home, ids, 403);
            await change(2, ids, 403);
            await change(4, ids, 403);
            await change(3, [ids[away]], 200);
            await check(2, false);
            await change(3, ids, 200);
            const grants = await pool.query("SELECT actor_id FROM audit_log WHERE entity_id='staff-2' AND action='user.branches'");
            assert.deepEqual(grants.rows.map(r => r.actor_id), ["staff-3", "staff-3"]);
          }
          await check(away, false);
          await new Promise(resolve => setTimeout(resolve, Number(process.env.STATE_CACHE_MS) + 20));
          await check(away, false);
          for (const index of [home, 2, 3]) await check(index, true);
          const audit = await pool.query("SELECT id FROM audit_log WHERE action='lead.convert' AND entity_id=$1", [lead.id]);
          assert.equal(audit.rowCount, 1);
          const saved = await pool.query("SELECT data FROM app_records WHERE table_name='student_leads' AND id=$1", [lead.id]);
          assert.equal(saved.rows[0].data.assigned_counselor_id, owner.id);
          assert.equal(saved.rows[0].data.converted_by_telecaller_id, caller.id);
          const events = await pool.query("SELECT partner_id,outcome FROM referral_events WHERE lead_id=$1", [lead.id]);
          assert.deepEqual(events.rows, referred ? [{ partner_id: partners[0].id, outcome: "captured" }] : []);
          for (const partner of partners) {
            token = partner.token;
            const { referrals } = await call("/api/partner/referrals");
            const expected = await pool.query("SELECT data FROM app_records WHERE table_name='student_leads' AND referred_by_partner_id=$1 ORDER BY created_at DESC",[partner.id]);
            assert.deepEqual(referrals.map(r=>r.name),expected.rows.map(({data})=>[data.first_name,data.last_name].filter(Boolean).join(" ").trim() || data.full_name || "Unnamed"));
            for (const r of referrals) assert.ok(Object.keys(r).every(key=>["name","stage"].includes(key)));
          }
          if(i<2){
            const route="/api/counselor/students/"+lead.id+"/document-requests";
            const document_type="QA Transcript";
            token=staff[away][1].token;
            assert.ok([403,404].includes(await call(route,{document_type},null)));
            token=owner.token;
            const readDue=async expected=>{
              for(const [actor,url] of [[owner.token,'/api/counselor/students/'+lead.id+'/checklist'],[logins[home],'/api/students/'+lead.id+'/checklist'],[studentToken,'/__local_db?table=document_requests']]){
                token=actor;
                const fresh=await call(url);
                const rows=(fresh.items||fresh.rows).filter(r=>r.document_type===document_type);
                assert.ok(rows.length);
                for(const row of rows)assert.equal(row.due_date??null,expected);
              }
              token=owner.token;
            };
            await call(route,{document_type});
            await readDue(null);
            for(const due_date of ['2001-01-01','2099-02-29','tomorrow'])await call(route,{document_type,due_date},400);
            await call(route,{document_type,due_date:'2099-01-01'});
            await readDue('2099-01-01');
            token=staff[away][1].token;
            await call(route,{document_type,due_date:null},403);
            await readDue('2099-01-01');
            await call(route,{document_type,due_date:'2099-01-02'});
            await call(route,{document_type});
            await readDue('2099-01-02');
            await call(route,{document_type,due_date:null});
            await readDue(null);
            const yesterday=(await pool.query("SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date-1)::text d")).rows[0].d;
            const changed=await pool.query("UPDATE app_records SET data=data||jsonb_build_object('due_date',$2::text) WHERE table_name='document_requests' AND data->>'student_id'=$1 AND data->>'document_type'=$3",[session.user.id,yesterday,document_type]);
            assert.equal(changed.rowCount,1);
            await readDue(yesterday);
            assert.equal((await import('../src/shared/documentDue.mjs')).dueLabel(yesterday),'1 day late');
            const overdue=new Date(Date.parse(yesterday)-86400000).toISOString().slice(0,10);
            await pool.query("UPDATE app_records SET data=data||jsonb_build_object('due_date',$2::text) WHERE table_name='document_requests' AND data->>'student_id'=$1 AND data->>'document_type'=$3",[session.user.id,overdue,document_type]);
            await call(route,{document_type});
            await readDue(overdue);
            assert.equal((await import('../src/shared/documentDue.mjs')).dueLabel(overdue),'2 days late');
            await call(route,{document_type,due_date:yesterday},400);
            await readDue(overdue);
            token=studentToken;
            const user_id=session.user.id;
            const put=async(path,bytes,json=false,mime="application/pdf")=>realFetch(origin+"/__storage?path="+encodeURIComponent(path),{
              method:"PUT",headers:{authorization:"Bearer "+token,"content-type":json?"application/json":mime},
              body:json?JSON.stringify({path,dataUrl:"data:"+mime+";base64,"+bytes.toString("base64")}):bytes
            });
            const JSZip=(await import('jszip')).default;
            const zip=new JSZip();
            zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>');
            const word=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
            for (const [ext,bytes,mime] of [
              ['doc',Buffer.from('d0cf11e0a1b11ae10000','hex'),'application/msword'],
              ['docx',word,'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
            ]) {
              const name='QA Word '+i+' '+ext;
              token=logins[home];
              await call('/api/document-setup',{document_type:name,all_countries:true,student_ids:[lead.id],allowed_file_types:['doc','docx']});
              token=owner.token;
              await call(route,{document_type:name});
              token=studentToken;
              const path=user_id+'/'+name+'_'+Date.now()+'.'+ext;
              const label=i===1?'application/octet-stream':mime;
              const result=await put(path,bytes,i===1,label);
              assert.equal(result.status,200,await result.text());
              const record={id:randomUUID(),user_id,document_type:name,status:'uploaded',file_path:path,file_name:'QA.'+ext};
              await call('/__local_db',{table:'documents',action:'insert',rows:[{...record,document_type}]},400);
              await call('/__local_db',{table:'documents',action:'insert',rows:[record]});
              token=owner.token;
              const opened=await call('/api/counselor/documents/'+record.id+'/file');
              assert.deepEqual(Buffer.from(opened.dataUrl.split(',')[1],'base64'),bytes);
              token=studentToken;
              assert.equal((await put(user_id+'/'+document_type+'_'+Date.now()+'.'+ext,bytes,i===1,label)).status,415);
            }
            for(const mime of ['image/jpg','image/pjpeg']){
              const photo=await put(user_id+"/"+randomUUID()+".jpg",Buffer.from("ffd8ffe000104a46494600ffd9","hex"),i===1,mime);
              assert.equal(photo.status,200);
            }
            const file_path=user_id+"/qa.pdf";
            const pdf=Buffer.from("%PDF-1.4\n%%EOF");
            const upload=await put(file_path,pdf,i===1);
            assert.equal(upload.status,200,await upload.text());
            const doc={id:randomUUID(),user_id,document_type,status:"uploaded",file_path};
            const insert=rows=>({table:"documents",action:"insert",rows});
            await call("/__local_db",insert([{...doc,document_type:"QA other"}]),403);
            await call("/__local_db",insert([doc]));
            assert.equal((await own("documents")).filter(r=>r.id===doc.id).length,1);
            token=owner.token;
            assert.equal((await call("/api/counselor/state")).documents.filter(r=>r.id===doc.id).length,1);
            token=studentToken;
            for(const bytes of [Buffer.from("QA text"),Buffer.from("PK03"),Buffer.from([0xff,0xd8,0xff]),Buffer.alloc(20*1024*1024+1)]){
              const path=user_id+"/"+randomUUID()+".pdf";
              const res=await put(path,bytes,i===1);
              assert.equal(res.status,bytes.length>1024?413:415);
              assert.equal((await pool.query("SELECT 1 FROM app_storage WHERE path=$1",[path])).rowCount,0);
            }
          }
          token = studentToken;
          assert.equal((await call("/api/case/me")).conversation_id, thread.conversation_id);
        }
        assert.equal(lead.whatsapp_number, phone_number.slice(1));
        assert.equal(lead.assigned_telecaller_id, null);
        assert.equal(lead.assigned_counselor_id, null);
        assert.equal(profile.english_test,i===4?"Other: Cambridge C2":"Not sure");
        assert.equal(lead.preferences.english_test,profile.english_test);
        assert.equal(profile.completion_year,"2025");
        assert.equal(profile.highest_qualification, "BTech");
        assert.equal(profile.target_degree, "Masters");
        assert.equal(lead.current_qualification, "BTech");
        assert.equal(lead.preferences.target_degree, "Masters");
        await call("/api/case/me/recommendations");
        if (!i) {
          for (const [turn, message] of ["What is my status?", "Can someone review this?", "What's the process for germany?", "ok"].entries()) {
            const response = await call("/api/case/me/messages", { message, client_message_id:"student-question-" + turn });
            const replies = response.messages.filter(m=>m.sender_role==="ai");
            assert.equal(replies.length,1,message);
            if (turn===2) {
              assert.match(replies[0].body,/uni-assist/);
              assert.equal(replies[0].source,null);
            }
            if (turn<2) assert.match(replies[0].body,/reply here/i);
          }
          const callback = { message: "Please call me about my study plans.", client_message_id: "callback-request-001" };
          await Promise.all([call("/api/case/me/messages", callback), call("/api/case/me/messages", callback)]);
          const history = await call("/api/case/me");
          assert.equal(history.messages.filter(m => m.body === callback.message).length, 1);
          assert.equal(history.conversation_id, thread.conversation_id);
          const alerts = async () => (await pool.query("SELECT id,data->>'title' AS title FROM app_records WHERE table_name='notifications' AND (data->'additional_data'->>'conversation_id'=$1 OR data->'additional_data'->>'student_id'=$2) ORDER BY id",[thread.conversation_id,session.user.id])).rows;
          const firstAlerts = await alerts();
          const repeat = await call("/api/case/me/messages",{message:"call me",client_message_id:"callback-request-002"});
          assert.match(repeat.messages.at(-1).body,/already open/);
          assert.deepEqual(await alerts(),firstAlerts);
          assert.equal(repeat.messages.filter(m=>m.sender_role==="student").length,0);
          assert.equal((await call("/api/case/me")).messages.filter(m=>m.body==="call me").length,0);
          const requests = async () => (await pool.query("SELECT id, data FROM app_records WHERE table_name='case_messages' AND data->>'conversation_id'=$1 AND data->>'callback_status'='open'",[thread.conversation_id])).rows;
          const open = await requests();
          assert.equal(open.length,1);
          await pool.query("UPDATE app_records SET created_at=now()-interval '25 hours' WHERE id=$1",[open[0].id]);
          const later = await call("/api/case/me/messages",{...callback,client_message_id:"callback-request-003"});
          assert.doesNotMatch(later.messages.at(-1).body,/already open/);
          assert.equal((await requests()).length,1);
          assert.notEqual((await requests())[0].id,open[0].id);
        }
      }
      if (!n) {
        testIp=51;
        const phone_number = "+14165550123";
        await call(wa + "send-otp", {phone_number}, 400);
        missingId = true;
        await call(wa + "send-otp", { phone_number, change_number:true }, 502);
        await call(wa + "verify-otp", { phone_number, code }, 400);
        missingId = false;
        const send = () => call(wa + "send-otp", { phone_number, change_number:true }, null);
        assert.deepEqual((await Promise.all([send(), send()])).sort(), [200, 429]);
        assert.equal(sends, 8);
        await receipt("mock-8", "failed");
        assert.equal(await delivery("mock-8"), "failed");
        await call(wa + "verify-otp", { phone_number, code }, 400);
        await call(wa + "send-otp", { phone_number, change_number:true });
        // A failed lead write must roll back both the profile update and code consumption.
        await pool.query(`ALTER TABLE app_records ADD CONSTRAINT reject_lead_update
          CHECK (table_name <> 'student_leads' OR data->>'whatsapp_number' <> '14165550123')`);
        await call(wa + "verify-otp", { phone_number, code }, 500);
        assert.equal((await call(wa + "verification-status")).phone_number, "+91 9000000005");
        await pool.query("ALTER TABLE app_records DROP CONSTRAINT reject_lead_update");
        const verify = () => call(wa + "verify-otp", { phone_number, code }, null);
        assert.deepEqual((await Promise.all([verify(), verify()])).sort(), [200, 400]);
        assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action='student.whatsapp_changed'")).rows[0].n,1,'D10 records one verified change');
        delete process.env.STUDENT_EMAIL_VERIFICATION;
        await call("/__auth",{action:"signup_email_code",email:"qa@example.test"},404);
        process.env.STUDENT_EMAIL_VERIFICATION="1";
        try {
          await call("/__auth",{action:"signup",email:"qa@example.test",email_code:""},400);
        } finally {delete process.env.STUDENT_EMAIL_VERIFICATION;}
        delete process.env.STUDENT_WHATSAPP_RESET;
        await call("/__auth",{action:"whatsapp_reset_request",phone:phone_number},404);
        const originalNumber=(await call(wa+"verification-status")).phone_number;
        const other = { phone_number: "+14165550124", change_number:true };
        await call(wa + "send-otp", other);
        assert.equal((await call(wa+"verification-status")).phone_number,originalNumber);
        testIp=52;
        for (let i = 0; i < 5; i++) {
          const failed=await call(wa+"verify-otp",{...other,code:"000000"},i===4?429:400);
          assert.match(failed.error,i===4?/15 minutes/:new RegExp((4-i)+" tries left"));
        }
        await call(wa+"send-otp",other,429);
        await call(wa + "verify-otp", { ...other, code }, 429);
        await pool.query(
          "UPDATE app_records SET data=data || jsonb_build_object('expires_at',now()-interval '1 minute','locked_until',now()-interval '1 second') WHERE table_name='whatsapp_verifications' AND data->>'wa_message_id'='mock-10'",
        );
        assert.match((await call(wa + "verify-otp", { ...other, code }, 400)).error, /expired/);
      }
      if (!n) {
        const password = "local-test-password";
        for (const email of ["a@b","bad email@test.in"])
          await call("/__auth",{action:"signup",email,password},400);
        for(const [i,branch] of ids.slice(0,2).entries()){
          const email='qa-converted-'+i+'@example.test',phone='+91991122334'+i;
          const [caller,advisor]=staff[i];
          token=logins[3];
          const {id,user_id:old}=await call('/api/leads',{email,phone,firstName:'QA Student',field:'Math',countries:'UK',branchId:branch,telecallerId:caller.id});
          token=caller.token;
          await call('/api/telecaller/leads/'+id+'/convert',{target_degree:'Masters'});
          token=logins[3];
          await call('/api/leads/bulk-assign',{ids:[id],counselorId:advisor.counselorId});
          token=advisor.token;
          await call('/api/counselor/shortlists',{student_id:old,university_name:'QA Academy',course_name:'QA Masters'});
          await call('/api/counselor/students/'+id+'/document-requests',{document_type:'QA Transcript'});
          await call('/api/case/lead/'+id+'/messages',{message:'QA earlier message'});
          const prior=await call('/api/case/lead/'+id);
          // Staff save the study details before the student has a login. That makes a second profile.
          const early=await call('/api/case/lead/'+id+'/academics');
          const put=await realFetch(origin+'/api/case/lead/'+id+'/academics',{method:'PUT',headers:{'content-type':'application/json',authorization:'Bearer '+token},
            body:JSON.stringify({...early,highest_qualification:'BTech',academic_score:'84%',target_degree:'Masters',expected:early})});
          assert.equal(put.status,200,await put.text());
          token=null;
          const signup=(mobile)=>call("/__auth",{action:"signup",email,password,user_metadata:{phone:mobile},home_city:'QA Town'},mobile===phone?200:409);

          await signup('+919900001122');
          const made=await signup(phone);
          token=made.session.access_token;
          const read=async()=>(await pool.query("SELECT branch_id,data FROM app_records WHERE id=$1",[id])).rows[0];
          assert.equal((await read()).data.user_id,old);
          await call(wa+"send-otp",{phone_number:'+919900001122',change_number:true},400);
          await call(wa+"send-otp",{phone_number:phone});
          await pool.query(`CREATE OR REPLACE FUNCTION qa_link_failure() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'QA rollback'; END $$;
            CREATE TRIGGER qa_link_failure BEFORE UPDATE ON app_records FOR EACH ROW
            WHEN (OLD.table_name='document_requests') EXECUTE FUNCTION qa_link_failure()`);
          try {
            assert.equal(await call(wa+"verify-otp",{phone_number:phone,code},null),500);
            assert.equal((await read()).data.user_id,old);
            assert.equal((await pool.query("SELECT data->>'student_user_id' uid FROM app_records WHERE table_name='case_conversations' AND id=$1",[prior.conversation_id])).rows[0].uid,old);
          } finally {
            await pool.query("DROP TRIGGER qa_link_failure ON app_records");
          }
          await call(wa+"verify-otp",{phone_number:phone,code});
          const saved=await read();
          assert.equal(saved.data.user_id,made.session.user.id);
          // BUG-159: the city given at sign-up reaches the lead staff made, and is not asked again.
          assert.equal(saved.data.home_city,'QA Town');
          assert.equal(made.session.user.user_metadata.pending_city,undefined);
          assert.equal(saved.branch_id,branch);
          assert.ok([advisor.id,advisor.counselorId].includes(saved.data.assigned_counselor_id));
          const uid=made.session.user.id;
          const profiles=(await pool.query("SELECT data FROM app_records WHERE table_name='profiles' AND data->>'user_id'=$1",[uid])).rows;
          assert.equal(profiles.length,1,'one person, one profile');
          assert.equal(profiles[0].data.highest_qualification,'BTech');
          token=advisor.token;
          assert.equal((await call('/api/case/lead/'+id+'/academics')).academic_score,'84%','the panel opens after verification');
          token=made.session.access_token;
          const beforeReload=await pool.query(`SELECT id,table_name FROM app_records
            WHERE table_name IN ('document_requests','university_shortlists','notifications')
              AND (data->>'user_id'=$1 OR data->>'student_id'=$1)`,[uid]);
          for(const table of ['document_requests','university_shortlists','notifications'])
            assert.ok(beforeReload.rows.some(r=>r.table_name===table),table);
          const stale=await pool.query("SELECT table_name FROM app_records WHERE data->>'student_id'=$1 OR data->>'user_id'=$1 OR data->>'student_user_id'=$1",[old]);
          assert.deepEqual(stale.rows,[]);
          const answers={country:'UK',target_degree:'Masters',budget:'INR 20 lakhs',
            field:'Computer Science',intake:'September 2027',qualification:'BTech',score:'80%',
            completion_year:'2025',english_test:'Not sure',confirm:'Confirm'};
          for(let step=0;step<14;step++){
            const current=await call('/api/case/me');
            if(current.intake_complete)break;
            const field=current.intake_field;
            assert.ok(answers[field],String(field));
            await call('/api/case/me/messages',{message:answers[field],expected_field:field,
              client_message_id:'qa-existing-answer-'+step,summary_version:current.summary_version});
          }
          for(const session of [token,advisor.token]){
            token=session;
            const path=session===advisor.token?'/api/case/lead/'+id:'/api/case/me';
            for(let reload=0;reload<2;reload++){
              const view=await call(path);
              assert.equal(view.conversation_id,prior.conversation_id);
              if(session===advisor.token){
                const state=await call('/api/counselor/state');
                const item=beforeReload.rows.find(r=>r.table_name==='university_shortlists');
                assert.equal(state.shortlists.filter(s=>s.id===item.id).length,1);
              } else {
                for(const table of ['document_requests','university_shortlists','notifications']){
                  const {rows}=await call('/__local_db?table='+table);
                  for(const item of beforeReload.rows.filter(r=>r.table_name===table))
                    assert.equal(rows.filter(r=>r.id===item.id).length,1,table);
                }
              }
              assert.equal(view.messages.filter(m=>m.body==='QA earlier message').length,1);
            }
          }
          token=made.session.access_token;
          assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1",[made.session.user.id])).rowCount,1);
          await call("/__auth",{action:"signup",email,password,user_metadata:{phone}},409);
        }
        const email = "existing-contact@example.test";
        const id = randomUUID();
        const phone_number = "+919900009991";
        await pool.query("INSERT INTO app_records (id,table_name,data) VALUES ($1,'student_leads',$2)",[id,{id,email,phone:phone_number,entity_type:"lead"}]);
        const registration = await call("/__auth",{action:"signup",email,password});
        token = registration.session.access_token;
        assert.equal(registration.session.user.user_metadata.pending_mobile,undefined);
        await call(wa+"send-otp",{phone_number:"+919900009992",change_number:true},400);
        assert.equal((await pool.query("SELECT 1 FROM app_records WHERE id=$1 AND data->>'user_id'=$2",[id,registration.session.user.id])).rowCount,0);
        const challenge = await call(wa+"send-otp",{phone_number});
        assert.equal(challenge.expires_in_seconds,300);
        await call(wa+"verify-otp",{phone_number,code});
        const cases = await pool.query("SELECT id FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1",[registration.session.user.id]);
        assert.deepEqual(cases.rows,[{id}]);
        await call("/__auth",{action:"signup",email:"another@example.test",password,user_metadata:{phone:"09900009991"}},409);
        const laterId = randomUUID();
        const laterPhone = "+919900009993";
        await pool.query("INSERT INTO app_records (id,table_name,data) VALUES ($1,'student_leads',$2)",[laterId,{id:laterId,user_id:randomUUID(),phone:laterPhone,entity_type:"lead",assigned_telecaller_id:"caller"}]);
        const noteId=randomUUID();
        await pool.query("INSERT INTO app_records (id,table_name,data) SELECT $1,'notifications',jsonb_build_object('user_id',data->>'user_id') FROM app_records WHERE id=$2",[noteId,laterId]);
        const late = await call("/__auth",{action:"signup",email:"late@example.test",password});
        token = late.session.access_token;
        await call(wa+"send-otp",{phone_number:laterPhone});
        await call(wa+"verify-otp",{phone_number:laterPhone,code});
        assert.equal((await pool.query("SELECT data->>'user_id' uid FROM app_records WHERE id=$1",[noteId])).rows[0].uid,late.session.user.id);
        const linked = await pool.query("SELECT id,data->>'assigned_telecaller_id' AS caller FROM app_records WHERE table_name='student_leads' AND data->>'user_id'=$1",[late.session.user.id]);
        assert.deepEqual(linked.rows,[{id:laterId,caller:"caller"}]);
        testIp=70;
        for(let i=0;i<10;i++){
          const email='wifi'+i+'@example.test';
          token=(await call('/__auth',{action:'signup',email,password})).session.access_token;
          await call(wa+'send-otp',{phone_number:'+91990000770'+i});
          assert.notEqual(await call('/__auth',{action:'reset_request',email:'missing'+i+'@example.test'},null),429);
        }
        await call('/__auth?token=synthetic',undefined,400);
        testIp=71;
        token=registration.session.access_token;
        await pool.query("UPDATE auth_sessions SET last_seen_at=now()-interval '25 minutes' WHERE token=$1",[token]);
        assert.equal((await call('/__auth')).session.user.id,registration.session.user.id);
        const second=await call('/__auth',{action:'signin',email:'09900009991',password});
        token=second.session.access_token;
        assert.equal(second.session.user.id,registration.session.user.id);
        await call('/__auth',{action:'signout'});
        assert.equal((await call('/__auth')).session,null);
        token=registration.session.access_token;
        assert.ok((await call('/__auth')).session);
        for(let i=0;i<10;i++) await call('/__auth',{action:'signin',email,password});
        for(let i=0;i<9;i++) await call("/__auth",{action:"signin",email:i%2?email:"+91 99000 09991",password:"wrong"},i===8?429:401);
        await call('/api/auth/signin',{email,password},429);
        for(let i=0;i<4;i++) assert.equal((await call('/__auth',{action:'reset_request',email:'unknown@example.test'},null))===429,i===3);
        const reviewer="reviewer@example.test";
        Object.assign(process.env,{STORE_REVIEW_ENABLED:"1",STORE_REVIEW_EMAIL:reviewer,
          STORE_REVIEW_PASSWORD_HASH:(await import('../server/student/password.ts')).hashPassword(password)});
        for(let i=0;i<4;i++) await call('/__auth',{action:'signin',email:reviewer,password:"wrong"},401);
        assert.equal((await call('/__auth',{action:'signin',email:reviewer,password})).storeReview,true);
        await call('/__auth',{action:'signin',email:reviewer,password},429);
        token=(await call('/__auth',{action:'signup',email:'intl@example.test',password})).session.access_token;
        missingId=true;
        assert.match((await call(wa+'send-otp',{phone_number:'+447700900123'},502)).error,/call you/i);
        for(let i=1;i<5;i++) await call(wa+'send-otp',{phone_number:'+447700900123'},502);
        await call(wa+'send-otp',{phone_number:'+447700900123'},429);
        testIp=72;
        await call(wa+'send-otp',{phone_number:'+447700900123'},429);
        missingId=false;
        await call(wa+'send-otp',{phone_number:'+447700900126'});
        await receipt("mock-"+sends,"failed");
        assert.match((await call(wa+'verification-status')).delivery_notice,/call you/i);
        assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='case_messages' AND data->>'callback_status'='open' AND data->>'body' LIKE '%447700900123%'")).rowCount,1);
      }
      if (n)
        for (const [path, values] of Object.entries(times)) {
          if (path.endsWith("webhook")) continue;
          // Drop one complete warm-up journey.
          const sorted = values.slice(values.length / 13).sort((a, b) => a - b);
          const middle = sorted.length / 2;
          console.log(
            path,
            "samples",
            sorted.length,
            "median ms",
            ((sorted[middle - 1] + sorted[middle]) / 2).toFixed(1),
            "max ms",
            sorted.at(-1).toFixed(1),
          );
        }
    } finally {
      globalThis.fetch = realFetch;
      server?.close();
      await Promise.all([getPool().end(), pool.end()]);
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    }
  },
);

async function verifyRanking({ pool, call, own, i, user, subject }) {
  if (!i) {
    const add = (id, table, data) => pool.query("INSERT INTO app_records(id,table_name,data) VALUES ($1,$2,$3)", [id, table, { ...data, id }]);
    for (const [id, country, ranking] of [["A","United Kingdom",80],["B","Canada",90],["C","UK",1],
      ["D","USA",2],["E","Canada",3],["F","Canada East",4]]) {
      await add(id, "universities", { name: "School " + id, country, ranking, is_active: id === "E" ? "false" : true });
      for (const field of ["Physics","Chemistry"]) {
        const course = { university_id:id, degree:"MSc", program_name:field, country:id === "A" ? "UK" : country };
        await add(id + field, "university_programs", { ...course, is_active:id !== "C" });
        if (id === "C") {
          await add("wrong-level" + field, "university_programs", { ...course, degree:"BSc" });
          await add("wrong-campus" + field, "university_programs", { ...course, country:"USA" });
        }
      }
    }
  }
  const matches = async () => (await call("/api/case/me/recommendations")).universities;
  const cards = await matches();
  assert.deepEqual(cards.map(u => u.id), ["A","B","C"]);
  for (const card of cards.slice(0,2)) assert.deepEqual(card.programs, ["MSc \u00b7 " + subject]);
  assert.match(cards[2].programs[0], /Country only/);
  assert.ok(cards.every(u => !u.saved));
  const save = (id, status = 200, extra = {}) => call("/__local_db", {
    action:"insert", table:"user_favorites", rows:[{ user_id:user, university_id:id, ...extra }],
  }, status);
  await save("E", 409);
  await save("missing", 409);
  await save("A", 403, { preference_rank:1 });
  const pair = await Promise.all([save("A"),save("A")]);
  assert.equal(pair[0].data.id, pair[1].data.id);
  await save("B");
  await save("C");
  const read = async () => {
    const rows = await own("user_favorites");
    assert.equal(rows.length, 3);
    return rankedIds(rows);
  };
  const before = await read(), after = [before[2], before[0], before[1]];
  const rank = "/api/case/me/preferences/rank";
  await call(rank, { before, after:["A","A","B"] }, 409);
  await call(rank, { before, after:["A","B","D"] }, 409);
  await call(rank, { before, after });
  await call(rank, { before, after:before }, 409);
  await save("A");
  assert.deepEqual(await read(), after);
  // A saved course is named on the choice. Saving another one there renames it and keeps its place.
  for (const name of ["MSc " + subject, " MSc Robotics ", { bad:1 }, undefined]) await save("A", 200, { course_name:name });
  assert.equal((await own("user_favorites")).find(row => row.university_id === "A").course_name, "MSc Robotics");
  assert.deepEqual(await read(), after);
  const filters = [{ op:"eq", column:"user_id", value:user }, { op:"eq", column:"university_id", value:after[2] }];
  await call("/__local_db", { action:"update", table:"user_favorites", filters, payload:{ preference_rank:1 } }, 403);
  await call("/__local_db", { action:"delete", table:"user_favorites", filters });
  await call(rank, { before:after, after:before }, 409);
  await save(after[2]);
  assert.deepEqual(await read(), after);
  assert.ok((await matches()).every(u => u.saved));
  assert.equal((await own("applications")).length, 0);
  assert.equal((await own("university_shortlists")).length, 0);
  return after.map((id, index) => ({ rank:index+1, name:"School " + id }));
}
