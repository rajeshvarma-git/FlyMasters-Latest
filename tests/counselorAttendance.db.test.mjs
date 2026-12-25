// Step 9: counselor attendance. A counselor closes only their own open record, and the server sets
// the date, the times and the hours. Two ordinary branches (not Head Office) are checked.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;

test("counselor attendance: own open record only, with the server's India date, time and hours", { skip: !url }, async () => {
  const schema = "attendance_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  process.env.COUNSELOR_HR_ENABLED = "true";
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const router = (await import("../server/routes/counselor.mjs")).default;
    const handler = (path, method) => router.stack.find(l => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
    const clockIn = handler("/api/counselor/attendance", "post");
    const clockOut = handler("/api/counselor/attendance/:id", "patch");
    const call = async (handle, user, { id, body = {} } = {}) => {
      const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      await handle({ user: { id: user, role: "counselor" }, params: { id }, body, headers: {} }, res);
      return res;
    };
    const india = () => {
      const now = new Date();
      return { date: now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), time: now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }) };
    };
    const seconds = t => t.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
    const near = (stored, expected) => { const gap = Math.abs(seconds(stored) - seconds(expected)); return Math.min(gap, 86400 - gap) <= 120; };
    const rowOf = async id => (await pool.query("SELECT counselor_id, date::text AS date, clock_in::text AS clock_in, clock_out::text AS clock_out, total_hours::float AS total_hours, branch_id FROM counselor_attendance WHERE id=$1", [id])).rows[0];
    const rowsFor = async user => (await pool.query("SELECT id FROM counselor_attendance WHERE counselor_id=$1", [user])).rows;

    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VIZ') RETURNING id, is_head_office")).rows;
    assert.ok(branches.every(b => !b.is_head_office), "the test branches are not Head Office");
    const people = [];
    for (const { id: branch } of branches) {
      const me = randomUUID(), colleague = randomUUID();
      for (const user of [me, colleague]) {
        await pool.query("INSERT INTO user_roles(user_id, role, branch_id) VALUES ($1,'counselor',$2)", [user, branch]);
        await pool.query("INSERT INTO user_branches(user_id, branch_id) VALUES ($1,$2)", [user, branch]);
      }
      people.push({ branch, me, colleague });
    }

    for (const team of people) {
      const other = people.find(p => p !== team);

      // Allowed: clock in. Whatever the browser sends for the date and time is ignored.
      const before = india();
      const started = await call(clockIn, team.me, { body: { date: "2020-01-01", clock_in: "03:04:05", status: "present" } });
      assert.equal(started.code, 200, JSON.stringify(started.body));
      const mine = await rowsFor(team.me);
      assert.equal(mine.length, 1);
      const open = await rowOf(mine[0].id);
      assert.ok([before.date, india().date].includes(open.date), "clock-in date is the server's India date, got " + open.date);
      assert.ok(near(open.clock_in, before.time), "clock-in time is the server's India time, got " + open.clock_in);
      assert.equal(open.clock_out, null);
      assert.equal(String(open.branch_id), team.branch);
      // A second clock-in on the same day adds nothing.
      assert.equal((await call(clockIn, team.me, { body: { date: "2020-01-02", clock_in: "01:00:00" } })).code, 200);
      assert.equal((await rowsFor(team.me)).length, 1);

      // Refused: a colleague in the same branch, and a counselor in the other branch.
      for (const stranger of [team.colleague, other.me]) {
        const refused = await call(clockOut, stranger, { id: mine[0].id, body: { clock_out: "23:59:59", total_hours: 99 } });
        assert.equal(refused.code, 404, "another counselor's record is refused");
        assert.ok(refused.body.error);
        assert.deepEqual(await rowOf(mine[0].id), open, "the record is unchanged");
      }
      // Refused: an id that is not a record.
      for (const id of [randomUUID(), "not-an-id"]) {
        assert.equal((await call(clockOut, team.me, { id, body: { clock_out: "10:00:00", total_hours: 1 } })).code, 404);
      }

      // Allowed: own open record. The browser's time and hours are ignored.
      const closing = india();
      const done = await call(clockOut, team.me, { id: mine[0].id, body: { clock_out: "23:59:59", total_hours: 99 } });
      assert.equal(done.code, 200, JSON.stringify(done.body));
      const closed = await rowOf(mine[0].id);
      assert.ok(near(closed.clock_out, closing.time), "clock-out time is the server's India time, got " + closed.clock_out);
      assert.ok(closed.total_hours >= 0 && closed.total_hours < 1, "hours are worked out by the server, got " + closed.total_hours);
      assert.equal(closed.clock_in, open.clock_in);
      assert.equal(closed.date, open.date);

      // Refused: the same record again, because it is no longer open.
      const again = await call(clockOut, team.me, { id: mine[0].id, body: { clock_out: "01:00:00", total_hours: 50 } });
      assert.equal(again.code, 409);
      assert.ok(again.body.error);
      assert.deepEqual(await rowOf(mine[0].id), closed, "a closed record is not rewritten");

      // Hours come from the stored clock-in: an earlier clock-in today gives the matching hours.
      await pool.query("UPDATE counselor_attendance SET clock_in = (clock_out - interval '90 minutes'), clock_out = NULL, total_hours = NULL WHERE id=$1 AND clock_out >= time '01:30'", [mine[0].id]);
      const reopened = await rowOf(mine[0].id);
      if (reopened.clock_out === null) {
        assert.equal((await call(clockOut, team.me, { id: mine[0].id, body: { total_hours: 0 } })).code, 200);
        const hours = (await rowOf(mine[0].id)).total_hours;
        assert.ok(hours >= 1.45 && hours <= 1.6, "about an hour and a half, got " + hours);
      }
    }
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
