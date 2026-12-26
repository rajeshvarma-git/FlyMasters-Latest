// BUG-109: after an account is deleted the student gets one confirmation. Email when email is on;
// WhatsApp to their verified number when email is off. Contact details are never kept for a retry.
// Students of two ordinary branches (not Head Office) are checked.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;

test("deletion is confirmed by WhatsApp when email is off, exactly once, and nothing is kept", { skip: !url }, async () => {
  const schema = "erase_confirm_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { approveErasure, requestErasure, publicPolicy } = await import("../server/lib/erasure.mjs");
    const text = "Your Fly Masters student account has been deleted.";
    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VIZ') RETURNING id, is_head_office")).rows;
    assert.ok(branches.every(b => !b.is_head_office));
    const boss = randomUUID();
    let serial = 0;
    /** A student with a pending deletion request. `verified` decides whether they have a verified WhatsApp number. */
    const student = async (branch, verified) => {
      const id = randomUUID(), email = id + "@example.test", phone = "9198765" + String(10000 + serial++);
      await pool.query("INSERT INTO auth_users(id,email,password) VALUES($1,$2,'x')", [id, email]);
      await pool.query("INSERT INTO user_roles(user_id,role,branch_id) VALUES($1,'student',$2)", [id, branch]);
      const add = (key, table, data) => pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,$2,$3,$4)", [key, table, { id: key, ...data }, branch]);
      await add("p" + id, "profiles", { user_id: id, first_name: "QA", ...(verified ? { whatsapp_verified: true, whatsapp_number: phone } : {}) });
      await add(randomUUID(), "student_leads", { user_id: id, first_name: "QA", phone: verified ? phone : "919000000000" });
      assert.equal(await requestErasure(pool, id), true);
      const request = (await pool.query("SELECT id FROM student_erasure WHERE user_id=$1", [id])).rows[0].id;
      return { id, email, phone, request };
    };
    const senders = () => {
      const emails = [], whatsapps = [];
      return { emails, whatsapps, email: async message => { emails.push(message); }, whatsapp: async (to, body) => { whatsapps.push({ to, body }); return { ok: true }; } };
    };
    const traces = async person => (await pool.query(
      `SELECT (SELECT count(*) FROM app_records WHERE data::text LIKE '%'||$1||'%' OR data::text LIKE '%'||$2||'%')
            + (SELECT count(*) FROM communication_log WHERE recipient_addr IN ($1,$2))
            + (SELECT count(*) FROM audit_log WHERE detail::text LIKE '%'||$1||'%' OR detail::text LIKE '%'||$2||'%')
            + (SELECT count(*) FROM student_erasure WHERE to_jsonb(student_erasure)::text LIKE '%'||$1||'%' OR to_jsonb(student_erasure)::text LIKE '%'||$2||'%') AS n`,
      [person.phone, person.email])).rows[0].n;
    const gone = async person => assert.equal((await pool.query("SELECT 1 FROM auth_users WHERE id=$1", [person.id])).rowCount, 0, "the account is deleted");

    for (const { id: branch } of branches) {
      // Email on: one email, no WhatsApp.
      let person = await student(branch, true), out = senders();
      assert.deepEqual(await approveErasure(pool, person.request, boss, out.email, { emailOn: true, whatsapp: out.whatsapp }), { deleted: true, confirmed: true, channel: "email" });
      assert.deepEqual([out.emails.length, out.whatsapps.length], [1, 0]);
      assert.equal(out.emails[0].to, person.email);
      await gone(person);

      // Email off, verified WhatsApp number: one WhatsApp message to that number, no email.
      person = await student(branch, true); out = senders();
      assert.deepEqual(await approveErasure(pool, person.request, boss, out.email, { emailOn: false, whatsapp: out.whatsapp }), { deleted: true, confirmed: true, channel: "whatsapp" });
      assert.deepEqual(out.emails, []);
      assert.deepEqual(out.whatsapps, [{ to: person.phone, body: text }]);
      await gone(person);
      assert.equal(await traces(person), "0", "no contact detail is kept");
      // Asking again does nothing and sends nothing.
      assert.equal(await approveErasure(pool, person.request, boss, out.email, { emailOn: false, whatsapp: out.whatsapp }), null);
      assert.equal(out.whatsapps.length, 1, "the student gets one message");

      // Email off, no verified number: nothing is sent to an unverified number, and the staff member is told.
      person = await student(branch, false); out = senders();
      assert.deepEqual(await approveErasure(pool, person.request, boss, out.email, { emailOn: false, whatsapp: out.whatsapp }), { deleted: true, confirmed: false, channel: null });
      assert.deepEqual([out.emails.length, out.whatsapps.length], [0, 0]);
      await gone(person);

      // Email off, WhatsApp fails (refused, a test-mode send, or an error): reported as not confirmed, nothing kept, no retry.
      for (const failing of [async () => ({ ok: false, error: "refused" }), async () => ({ ok: true, dev: true }), async () => { throw new Error("network"); }]) {
        person = await student(branch, true); out = senders();
        let tries = 0;
        const result = await approveErasure(pool, person.request, boss, out.email, { emailOn: false, whatsapp: (...args) => { tries += 1; return failing(...args); } });
        assert.deepEqual(result, { deleted: true, confirmed: false, channel: "whatsapp" });
        assert.equal(tries, 1, "one attempt, no retry");
        assert.deepEqual(out.emails, []);
        await gone(person);
        assert.equal(await traces(person), "0", "no contact detail is kept for a retry");
      }

      // Email off and no WhatsApp sender available: not confirmed.
      person = await student(branch, true); out = senders();
      assert.deepEqual(await approveErasure(pool, person.request, boss, out.email, { emailOn: false }), { deleted: true, confirmed: false, channel: null });
      assert.deepEqual(out.emails, []);
    }
    assert.equal(publicPolicy().receipt.includes("WhatsApp"), true);
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
