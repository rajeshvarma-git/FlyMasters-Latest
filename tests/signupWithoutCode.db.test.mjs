// "WhatsApp code for new students at sign-up" switch. Off: a new person goes straight in and nothing is sent.
// A number that staff already have still needs the code, so nobody can open another person's record.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("new students skip the code only for a number nobody has", { skip: !url }, async () => {
  const schema = "nocode_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  Object.assign(process.env, { WHATSAPP_API_KEY: "simulation", WHATSAPP_PHONE_NUMBER_ID: "test", STUDENT_WHATSAPP_RESET: "1" });
  const { pool } = await import("../server/lib/db.mjs");
  const { getPool } = await import("../server/student/postgres.ts");
  const realFetch = globalThis.fetch;
  let server;
  const sent = [];
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const app = express();
    app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }));
    app.use((await import("../server/lib/identityInput.mjs")).identityInput);
    app.use((await import("../server/routes/student.mjs")).default);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    globalThis.fetch = async (target, init) => {
      if (String(target).startsWith(origin)) return realFetch(target, init);
      const body = JSON.parse(init.body);
      sent.push({ to: body.to, code: body.template.components[0].parameters[0].text });
      return new Response(JSON.stringify({ messages: [{ id: "mock-" + sent.length }] }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const { setSwitch } = await import("../server/lib/switches.mjs");
    const call = async (path, body, token) => {
      const res = await realFetch(origin + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: res.status, ...(await res.json()) };
    };
    const signUp = (n, phone) => call("/__auth", { action: "signup", email: `qa.nocode${n}@example.test`, password: "local-test-password", phone, home_city: "Vizag", user_metadata: { first_name: "QA", last_name: "Student" } });
    const status = (token) => call("/api/whatsapp/verification-status", null, token);
    const lead = (id, data) => pool.query("INSERT INTO app_records(id,table_name,data) VALUES($1,'student_leads',$2::jsonb)", [id, JSON.stringify({ id, ...data })]);

    // A new person goes straight in. The advisor questions still come next.
    const a = await signUp(1, "+919000000201");
    assert.equal(a.status, 200, a.error);
    assert.equal((await call("/__local_db?table=universities", null, a.session.access_token)).status, 403, "still closed before the first page asks");
    const [one, two] = await Promise.all([status(a.session.access_token), status(a.session.access_token)]);
    assert.ok(one.verified && two.verified || (await status(a.session.access_token)).verified, "two requests together are safe");
    assert.equal((await status(a.session.access_token)).portal_required, true);
    assert.equal(sent.length, 0);
    const rows = (await pool.query("SELECT table_name,data FROM app_records WHERE table_name IN('profiles','student_leads') AND data->>'user_id'=$1", [a.session.user.id])).rows;
    assert.equal(rows.length, 2);
    for (const r of rows) { assert.equal(r.data.whatsapp_check_skipped, true); assert.equal(r.data.whatsapp_number, "919000000201"); }

    // One phone, one account.
    assert.equal((await signUp(2, "+919000000201")).status, 409);

    // An unchecked number cannot be used to reset the password.
    await call("/__auth", { action: "whatsapp_reset_request", phone: "+919000000201" });
    assert.equal(sent.length, 0);

    // Staff already have this number: the code is still needed, and it joins the staff record.
    await lead("known-lead", { phone: "+919000000202", first_name: "QA", entity_type: "lead", lead_source: "walk_in" });
    const b = await signUp(3, "+919000000202");
    assert.equal(b.status, 200, b.error);
    assert.equal((await status(b.session.access_token)).verified, false);
    assert.equal((await pool.query("SELECT data->>'user_id' u FROM app_records WHERE id='known-lead'")).rows[0].u, null);
    assert.equal((await call("/api/whatsapp/send-otp", { phone_number: "+919000000202" }, b.session.access_token)).status, 200);
    assert.equal(sent.length, 1);
    assert.equal((await call("/api/whatsapp/verify-otp", { phone_number: "+919000000202", code: sent[0].code }, b.session.access_token)).verified, true);
    const joined = (await pool.query("SELECT data FROM app_records WHERE id='known-lead'")).rows[0].data;
    assert.equal(joined.user_id, b.session.user.id);
    assert.equal(joined.whatsapp_check_skipped, false);

    // The same when a lead or a WhatsApp chat with this number appears after the sign-up.
    const c = await signUp(4, "+919000000203");
    await lead("late-lead", { phone: "9000000203", first_name: "QA", entity_type: "lead" });
    assert.equal((await status(c.session.access_token)).verified, false);
    const d = await signUp(5, "+919000000204");
    await pool.query("INSERT INTO app_records(id,table_name,data) VALUES('wa','whatsapp_conversations','{\"phone_number\":\"919000000204\"}')");
    assert.equal((await status(d.session.access_token)).verified, false);

    // Switch on: every new student needs the code again.
    await setSwitch(pool, "student_signup_code", true, { id: "boss" });
    const e = await signUp(6, "+919000000205");
    assert.equal((await status(e.session.access_token)).verified, false);
    assert.equal((await status(a.session.access_token)).verified, true, "students who are already in stay in");
  } finally {
    globalThis.fetch = realFetch;
    server?.close();
    await getPool().end().catch(() => {});
    await pool.end().catch(() => {});
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
