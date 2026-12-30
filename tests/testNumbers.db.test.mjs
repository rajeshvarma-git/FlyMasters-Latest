// "Test phone numbers" switch: 60000 00000 to 60000 00999 finish sign-up without a WhatsApp message.
// Every other number still needs the real code, and with the switch off a test number is an ordinary number.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("a test number signs up with its last 6 digits only while the switch is on", { skip: !url }, async () => {
  const schema = "testnum_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  Object.assign(process.env, { WHATSAPP_API_KEY: "simulation", WHATSAPP_PHONE_NUMBER_ID: "test" });
  const { pool } = await import("../server/lib/db.mjs");
  const { getPool } = await import("../server/student/postgres.ts");
  const realFetch = globalThis.fetch;
  let server, sent = [];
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
    const { checkDelivery } = await import("../server/lib/erasure.mjs");
    const call = async (path, body, token) => {
      const res = await realFetch(origin + path, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) });
      return { status: res.status, ...(await res.json()) };
    };
    const signUp = async (n, phone) => {
      const made = await call("/__auth", { action: "signup", email: `qa.testnum${n}@example.test`, password: "local-test-password", phone, home_city: "Vizag", user_metadata: { first_name: "QA", last_name: "Number" } });
      assert.equal(made.status, 200, made.error);
      return made.session.access_token;
    };
    const send = (phone_number, token) => call("/api/whatsapp/send-otp", { phone_number }, token);
    const verify = (phone_number, code, token) => call("/api/whatsapp/verify-otp", { phone_number, code }, token);

    // Off (the default): a real send, and the last 6 digits do not work.
    const a = await signUp(1, "+916000000101");
    const off = await send("+916000000101", a);
    assert.equal(off.status, 200, off.error);
    assert.equal(off.test_number, undefined);
    assert.equal(sent.length, 1);
    assert.notEqual(sent[0].code, "000101");
    assert.equal((await verify("+916000000101", "000101", a)).status, 400);

    // On: no message, the last 6 digits work, any other code does not.
    await setSwitch(pool, "test_phone_numbers", true, { id: "boss" });
    const b = await signUp(2, "+916000000102");
    const on = await send("+916000000102", b);
    assert.equal(on.status, 200, on.error);
    assert.equal(on.test_number, true);
    assert.equal(sent.length, 1, "nothing is sent to a test number");
    assert.equal((await verify("+916000000102", "000103", b)).status, 400);
    assert.equal((await verify("+916000000102", "000102", b)).verified, true);
    await assert.rejects(checkDelivery("916000000102", pool), /Test number/);

    // On: an ordinary number, also one just outside the range, still needs the real code.
    for (const [n, phone] of [[3, "+919000000103"], [4, "+916000001000"]]) {
      const token = await signUp(n, phone), before = sent.length;
      const res = await send(phone, token);
      assert.equal(res.status, 200, res.error);
      assert.equal(res.test_number, undefined);
      assert.equal(sent.length, before + 1);
      if (sent.at(-1).code !== phone.slice(-6)) assert.equal((await verify(phone, phone.slice(-6), token)).status, 400);
      assert.equal((await verify(phone, sent.at(-1).code, token)).verified, true);
      await checkDelivery(phone, pool);
    }

    // More than 5 test sign-ups from one place are not blocked by the message limits.
    for (let n = 10; n < 45; n++) {
      const phone = "+9160000002" + n, token = await signUp(n, phone);
      assert.equal((await send(phone, token)).status, 200, phone);
    }

    // Off again: a code asked for now is a real one.
    await setSwitch(pool, "test_phone_numbers", false, { id: "boss" });
    const c = await signUp(5, "+916000000105"), before = sent.length;
    await send("+916000000105", c);
    assert.equal(sent.length, before + 1);
  } finally {
    globalThis.fetch = realFetch;
    server?.close();
    await getPool().end().catch(() => {});
    await pool.end().catch(() => {});
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
