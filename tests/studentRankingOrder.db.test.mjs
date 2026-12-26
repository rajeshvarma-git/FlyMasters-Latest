// A student with courses saved long ago can still change their order. The page and the server must sort them alike.
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { rankedIds } from "../src/shared/rankedIds.mjs";

const url = process.env.TEST_DATABASE_URL;

test("the order the page shows is the order the server accepts", { skip: !url }, async () => {
  const schema = "rank_order_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  const student = await import("../server/student/postgres.ts");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { rankFavorites } = await import("../server/lib/studentRanking.mjs");
    // Stored together, but saved by the student on different days, newest id first.
    for (const [id, day] of [["school-c", "01"], ["school-a", "02"], ["school-b", "03"]])
      await pool.query("INSERT INTO app_records(id,table_name,data,created_at) VALUES($1,'user_favorites',$2,'2026-12-20T00:00:00Z')",
        ["fav-" + id, { id: "fav-" + id, user_id: "student", university_id: id, created_at: `2026-12-${day}T00:00:00Z` }]);
    const state = await student.readAppState({ table: "user_favorites" });
    const shown = rankedIds(state.tables.user_favorites);
    assert.deepEqual(shown, ["school-c", "school-a", "school-b"]);
    const client = await pool.connect();
    try { assert.equal(await rankFavorites(client, "student", shown, ["school-a", "school-c", "school-b"]), true); }
    finally { client.release(); }
  } finally {
    await student.getPool().end().catch(() => {});
    await pool.end().catch(() => {});
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
