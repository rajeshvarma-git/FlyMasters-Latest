// "New document needed" is not sent to a student who already sent that document or has it approved.
import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("a document notice goes only to students who still owe the document", { skip: !url }, async () => {
  const schema = "doc_notice_test_" + process.pid;
  const admin = new pg.Client({ connectionString: url });
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const { pool } = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { notifyTargeted } = await import("../server/routes/documentSetup.mjs");
    const file = (user, status, extra = {}) => pool.query("INSERT INTO app_records(id,table_name,data) VALUES($1,'documents',$2)", ["d-" + user, { user_id: user, document_type: "Passport", status, ...extra }]);
    await file("approved", "approved");
    await file("sent", "pending");
    await file("rejected", "rejected");
    await file("old", "approved", { archived: true });
    await notifyTargeted({ id: "setup", document_type: " passport ", is_active: true }, ["approved", "sent", "rejected", "old", "none"].map(id => ({ id })));
    const { rows } = await pool.query("SELECT data->>'user_id' AS id FROM app_records WHERE table_name='notifications' AND data->>'title'='New document needed' ORDER BY 1");
    assert.deepEqual(rows.map(r => r.id), ["none", "old", "rejected"]);
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
