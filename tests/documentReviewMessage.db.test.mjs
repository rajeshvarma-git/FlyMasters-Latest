import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

// BUG-129. A document review used to save the reviewer's comment as the whole student update,
// so a comment of "done" produced an update that only said "done".
const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `brm_${randomBytes(4).toString("hex")}`;

let pool, save, reviewDocument, reviewMessage, HYD, VIZ;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool, jsonUpsert: save } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  ({ reviewDocument, reviewMessage } = await import("../server/lib/documentReview.mjs"));
  HYD = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
  VIZ = (await pool.query("INSERT INTO branches (name, code) VALUES ('Vizag', 'VIZ') RETURNING id")).rows[0].id;
}

test.after(async () => {
  if (skip) return;
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

/** One uploaded document for a new student in the branch, reviewed through the shared function. */
async function review({ branchId, via, status, comments, type = "Passport" }) {
  const studentId = randomUUID();
  const doc = { id: randomUUID(), user_id: studentId, document_type: type, status: "uploaded",
    file_path: `${studentId}/file.pdf`, created_at: new Date().toISOString() };
  await save("documents", doc, { branchId });
  await pool.query("INSERT INTO app_storage (path, data_url) VALUES ($1, 'data:application/pdf;base64,QQ==')", [doc.file_path]);
  const req = { params: { id: doc.id }, body: {}, headers: {}, get: () => undefined,
    user: { id: `staff-${via}`, role: via === "admin" ? "admin" : "counselor", email: `${via}@x.test` } };
  const res = { code: 200, body: undefined, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await reviewDocument(req, res, doc, via, status, comments);
  // Read as the student would after a reload: straight from the saved rows.
  const { rows } = await pool.query(
    "SELECT data, branch_id FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1", [studentId]);
  const saved = await pool.query("SELECT data FROM app_records WHERE table_name='documents' AND id=$1", [doc.id]);
  return { res, updates: rows, document: saved.rows[0].data };
}

const cases = [
  ["counselor", "approved", undefined, "Passport was approved."],
  ["counselor", "approved", "done", "Passport was approved. Note from your counselor: done"],
  ["counselor", "approved", "   ", "Passport was approved."],
  ["counselor", "rejected", "Page 3 is blurred, scan it again", "Passport was rejected. Please upload a corrected file. Reason: Page 3 is blurred, scan it again"],
  ["admin", "approved", undefined, "Passport was approved."],
  ["admin", "approved", "  done ", "Passport was approved. Note from Fly Masters: done"],
  ["admin", "approved", "\n\t ", "Passport was approved."],
  ["admin", "rejected", "This is another person's passport", "Passport was rejected. Please upload a corrected file. Reason: This is another person's passport"],
];

test("BUG-129 the review update is a full sentence for every reviewer, decision and comment", { skip }, async () => {
  for (const [index, [via, status, comments, expected]] of cases.entries()) {
    const branchId = index % 2 ? VIZ : HYD;
    const { res, updates, document } = await review({ branchId, via, status, comments });
    const label = `${via} ${status} ${JSON.stringify(comments)}`;
    assert.equal(res.code, 200, label);
    assert.equal(updates.length, 1, `${label}: one update`);
    assert.equal(updates[0].data.message, expected, label);
    assert.equal(updates[0].data.title, status === "approved" ? "Document approved" : "Document rejected", label);
    assert.equal(updates[0].branch_id, branchId, `${label}: update stays in the student's branch`);
    assert.equal(document.status, status, label);
    // The comment itself is still stored on the document exactly as the reviewer typed it.
    if (comments !== undefined) assert.equal(document.admin_comments, comments, label);
  }
});

test("BUG-129 a rejection with no reason is still refused and sends no update", { skip }, async () => {
  for (const via of ["counselor", "admin"]) for (const comments of [undefined, "", "   "]) {
    const { res, updates, document } = await review({ branchId: via === "admin" ? VIZ : HYD, via, status: "rejected", comments });
    assert.equal(res.code, 400, `${via} ${JSON.stringify(comments)}`);
    assert.equal(updates.length, 0);
    assert.equal(document.status, "uploaded");
  }
});

test("BUG-129 the message wording, without a database", { skip }, () => {
  assert.equal(reviewMessage("Transcripts", "rejected", undefined, "counselor"), "Transcripts was rejected. Please upload a corrected file.");
  assert.equal(reviewMessage("Transcripts", "rejected", "  ", "admin"), "Transcripts was rejected. Please upload a corrected file.");
  assert.equal(reviewMessage("Transcripts", "approved", null, "admin"), "Transcripts was approved.");
  assert.equal(reviewMessage("Transcripts", "approved", "ok", "admin"), "Transcripts was approved. Note from Fly Masters: ok");
  assert.equal(reviewMessage("Transcripts", "approved", "ok", "counselor"), "Transcripts was approved. Note from your counselor: ok");
});

test("BUG-129 an update saved before the fix is left as it was", { skip }, async () => {
  const studentId = randomUUID();
  const old = { id: randomUUID(), user_id: studentId, title: "Document approved", message: "done", type: "success", is_read: false };
  await save("notifications", old, { branchId: HYD });
  await review({ branchId: HYD, via: "counselor", status: "approved", comments: "done" });
  const { rows } = await pool.query("SELECT data FROM app_records WHERE table_name='notifications' AND id=$1", [old.id]);
  assert.equal(rows[0].data.message, "done");
});
