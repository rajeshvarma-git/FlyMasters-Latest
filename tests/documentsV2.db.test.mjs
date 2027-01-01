// Documents v2 (docs/delivery/DOCUMENTS-V2.md): a checklist item's status is
// derived from the student's files of that type, plus an Admin waiver.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `dv2_${randomBytes(4).toString("hex")}`;
let pool, db, auth, policy, save, h, B1, reconcile, requirements, reconcileAll;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  ({ pool } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  await pool.query("INSERT INTO app_records(id,table_name,data) SELECT 'qa-'||country,'universities',jsonb_build_object('name','QA School','country',country) FROM unnest(ARRAY['United Kingdom','Canada']) country");
  const counselor = (await import("../server/routes/counselor.mjs")).default;
  const config = (await import("../server/routes/config.mjs")).default;
  db = await import("../server/student/postgres.ts");
  auth = await import("../server/lib/documentUploadAuthorization.mjs");
  policy = await import("../server/student/dataPolicy.ts");
  save = (await import("../server/lib/db.mjs")).jsonUpsert;
  ({ reconcileChecklistItems: reconcile } = await import("../server/lib/checklistFiles.mjs"));
  ({ requirements } = await import("../server/lib/studentRequirements.mjs"));
  ({ reconcileAll } = await import("../scripts/documents-reconcile.mjs"));
  const last = (router, path, method) => router.stack.find(l => l.route?.path === path && l.route.methods[method]).route.stack.at(-1).handle;
  h = {
    create: last(config, "/api/config/checklists", "post"),
    items: last(config, "/api/config/checklists/version/:id/items", "put"),
    publish: last(config, "/api/config/checklists/version/:id/publish", "post"),
    activate: last(config, "/api/students/:id/checklists", "post"),
    item: last(config, "/api/student-checklist-items/:id", "patch"),
    review: last(counselor, "/api/counselor/documents/:id", "patch"),
  };
  B1 = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
}

test.after(async () => {
  if (skip) return;
  await db.getPool().end();
  await pool.end();
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`DROP SCHEMA ${schema} CASCADE`);
  await admin.end();
});

const SUPER = { id: "boss", role: "super_admin", email: "boss@x.test", scope: { allBranches: true, branchIds: [] } };
async function run(handler, actor, params = {}, body = {}) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ body, headers: {}, ip: "t-" + Math.random(), params, query: {},
    user: { id: actor.id, role: actor.role, email: actor.email }, scope: actor.scope }, res);
  return res;
}
async function ok(handler, actor, params, body) {
  const r = await run(handler, actor, params, body);
  assert.equal(r.code, 200, JSON.stringify(r.body));
  return r.body;
}
async function template(country, names) {
  const t = await ok(h.create, SUPER, {}, { country, name: country + " Masters " + randomUUID().slice(0, 4), course_level: "Masters" });
  const items = [];
  for (const name of names) {
    const m = await pool.query("INSERT INTO document_master(code,name,accepted_formats,max_size_mb) VALUES ($1,$2,ARRAY['pdf','jpg','png'],5) RETURNING id",
      [country + "-" + name + "-" + randomUUID().slice(0, 6), name]);
    items.push({ document_master_id: m.rows[0].id, requirement: "mandatory" });
  }
  await ok(h.items, SUPER, t, { items });
  await ok(h.publish, SUPER, t);
  return t;
}
const statusOf = async (lead, country) => {
  const { lists } = await requirements(pool, lead);
  const list = lists.find(l => l.country.toLowerCase().includes(country.toLowerCase()) && l.version);
  return Object.fromEntries((list?.items || []).map(i => [i.name, i.status_code]));
};

test("checklist status follows the student's files: activation, deletes, waivers, locks and history", { skip }, async () => {
  const counselor = { id: randomUUID(), role: "counselor", email: "c@x.test", scope: { allBranches: false, branchIds: [B1] } };
  const uk = await template("UK", ["Passport", "Transcripts", "IELTS"]);
  const ca = await template("Canada", ["Transcripts", "Statement of Purpose"]);
  const lead = await save("student_leads", { id: randomUUID(), user_id: randomUUID(), branch_id: B1, entity_type: "student",
    lead_status: "converted", assigned_counselor_id: counselor.id, preferred_countries: ["United Kingdom", "Canada"],
    preferences: { target_degree: "Masters" } });
  const sid = lead.user_id;
  const viewer = { role: "student", id: sid, userId: sid, keys: new Set([sid, lead.id]), admin: false };
  await auth.setDocumentUploadAuthorization(lead, { enabled: true }, counselor.id);

  const upload = async (type, name = type) => {
    const doc = { id: randomUUID(), user_id: sid, document_type: type, status: "uploaded", file_path: `${sid}/${name}-${randomUUID().slice(0, 4)}.pdf` };
    await db.writeStorageFile(doc.file_path, "data:application/pdf;base64," + Buffer.from("%PDF-1.4").toString("base64"));
    await db.mutateAppState({ table: "documents", action: "insert", rows: [doc] }, sid);
    return doc;
  };
  const review = (doc, status, comments) => ok(h.review, counselor, doc, { status, comments });

  // S1 + S3: approved BEFORE any checklist exists, stored with a different case and spacing.
  const transcripts = await upload(" transcripts ", "transcripts");
  await review(transcripts, "approved");
  // S2: uploaded-only and rejected files before activation.
  const ielts = await upload("IELTS");
  const passport = await upload("Passport");
  await review(passport, "rejected", "The photo page is blurred");

  const activated = await ok(h.activate, counselor, lead, uk);
  assert.equal(activated.documents_already_available, 1, "the approved file counts at activation");
  assert.deepEqual(await statusOf(lead, "UK"), { IELTS: "uploaded", Passport: "resubmit", Transcripts: "accepted" });
  const item = async name => (await pool.query(
    `SELECT i.* FROM student_checklist_items i JOIN student_checklists c ON c.id=i.student_checklist_id
      WHERE c.student_id=$1 AND c.family_id=$2 AND i.pinned->>'name'=$3`, [lead.id, uk.family_id, name])).rows[0];
  assert.equal((await item("Transcripts")).document_record_id, transcripts.id);
  assert.equal((await item("Passport")).rejection_reason, "The photo page is blurred");

  // S8: a second country's checklist uses a different master row for Transcripts; the same file counts.
  await ok(h.activate, counselor, lead, ca);
  assert.equal((await statusOf(lead, "Canada")).Transcripts, "accepted");

  // S6: an approved file is locked for the student.
  for (const action of ["update", "delete"]) {
    assert.match(await policy.checkMutation(viewer, { table: "documents", action, payload: { status: "uploaded", file_path: sid + "/x.pdf" } }, [transcripts].map(d => ({ ...d, status: "approved" }))),
      /approved/i);
  }
  assert.match(await policy.checkMutation(viewer, { table: "documents", action: "upsert", rows: [{ ...transcripts, status: "uploaded" }] }, [{ ...transcripts, status: "approved" }]), /approved/i);
  // S7: a rejected file can still be replaced.
  const fresh = `${sid}/passport-new.pdf`;
  await db.writeStorageFile(fresh, "data:application/pdf;base64," + Buffer.from("%PDF-1.4").toString("base64"));
  assert.equal(await policy.checkMutation(viewer, { table: "documents", action: "update", payload: { status: "uploaded", file_path: fresh } }, [{ ...passport, status: "rejected" }]), null);
  await db.mutateAppState({ table: "documents", action: "update", filters: [{ column: "id", op: "eq", value: passport.id }],
    payload: { status: "uploaded", file_path: fresh, admin_comments: null } }, sid);
  assert.equal((await statusOf(lead, "UK")).Passport, "uploaded");

  // S4: a second Transcripts file is uploaded, then deleted: the approved one still counts.
  const extra = await upload("Transcripts", "extra");
  assert.equal((await statusOf(lead, "UK")).Transcripts, "accepted");
  await db.mutateAppState({ table: "documents", action: "delete", filters: [{ column: "id", op: "eq", value: extra.id }] }, sid);
  assert.equal((await statusOf(lead, "UK")).Transcripts, "accepted");
  // Deleting the only IELTS file returns that item to pending.
  await db.mutateAppState({ table: "documents", action: "delete", filters: [{ column: "id", op: "eq", value: ielts.id }] }, sid);
  assert.equal((await statusOf(lead, "UK")).IELTS, "pending");

  // S5: an Admin waiver survives reconciliation and the history script.
  const waived = await item("IELTS");
  await ok(h.item, { ...SUPER, role: "admin", scope: { allBranches: false, branchIds: [B1] } }, { id: waived.id },
    { status_code: "not_required", waiver_reason: "Medium of instruction letter accepted" });
  await reconcile(pool, lead.id);
  await reconcileAll({ apply: true, log: () => {} });
  assert.equal((await statusOf(lead, "UK")).IELTS, "not_required");

  // S9: history. Break an item the way old activations left it, then dry run and apply.
  await pool.query("UPDATE student_checklist_items SET status_code='pending', document_record_id=NULL WHERE id=$1", [(await item("Transcripts")).id]);
  assert.equal((await statusOf(lead, "UK")).Transcripts, "pending");
  const dry = await reconcileAll({ apply: false, log: () => {} });
  assert.equal(dry.byTransition["pending -> accepted"], 1);
  assert.equal((await statusOf(lead, "UK")).Transcripts, "pending", "dry run writes nothing");
  await reconcileAll({ apply: true, log: () => {} });
  assert.equal((await statusOf(lead, "UK")).Transcripts, "accepted");
  assert.equal((await reconcileAll({ apply: true, log: () => {} })).changes, 0, "second run changes nothing");

  // Gate view: what the submission check reads. Only the rejected Passport is still missing for the UK.
  const { lists } = await requirements(pool, lead, false);
  const missing = lists.filter(l => l.country.toLowerCase().includes("kingdom") || l.country === "UK")
    .flatMap(l => l.items).filter(i => i.requirement === "mandatory" && !["accepted", "not_required"].includes(i.status_code)).map(i => i.name);
  assert.deepEqual([...new Set(missing)], ["Passport"], "only the re-uploaded, not yet approved Passport is missing");
});
