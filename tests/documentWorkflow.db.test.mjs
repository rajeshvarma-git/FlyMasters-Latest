import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";

const URL = process.env.TEST_DATABASE_URL;
const skip = URL ? false : "set TEST_DATABASE_URL to run the PostgreSQL checks";
const schema = `ccs_${randomBytes(4).toString("hex")}`;

let pool;
let h;
let B1;
let B2;
let db, auth, policy, save;

if (!skip) {
  const admin = new pg.Pool({ connectionString: URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  process.env.DATABASE_URL = `${URL}${URL.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`;
  delete process.env.ADMIN_SIGNUP_CODE;
  delete process.env.ADMIN_SIGNUP_OPEN;
  ({ pool } = await import("../server/lib/db.mjs"));
  const { migrate } = await import("../server/lib/migrate.mjs");
  await migrate();
  await pool.query("INSERT INTO app_records(id,table_name,data) SELECT 'qa-'||country,'universities',jsonb_build_object('name','QA School','country',country) FROM unnest(ARRAY['United Kingdom','Canada']) country");
  const core = (await import("../server/routes/core.mjs")).default;
  const counselor = (await import("../server/routes/counselor.mjs")).default;
  const config = (await import("../server/routes/config.mjs")).default;
  db = await import("../server/student/postgres.ts");
  auth = await import("../server/lib/documentUploadAuthorization.mjs");
  policy = await import("../server/student/dataPolicy.ts");
  save = (await import("../server/lib/db.mjs")).jsonUpsert;
  const last = (router, path, method) => {
    const layer = router.stack.find((l) => l.route?.path === path && l.route.methods[method]);
    assert.ok(layer, `route not found: ${method.toUpperCase()} ${path}`);
    return layer.route.stack.at(-1).handle;
  };
  const guard = (router, path, method) => router.stack.find(l => l.route?.path === path && l.route.methods[method]).route.stack[1].handle;
  h = {
    publishRole: guard(config, "/api/config/checklists/version/:id/publish", "post"),
    fileRole: guard(counselor, "/api/counselor/documents/:id/file", "get"),
    adminFileRole: guard(core, "/api/documents/:id/file", "get"),
    create: last(config, "/api/config/checklists", "post"),
    items: last(config, "/api/config/checklists/version/:id/items", "put"),
    publish: last(config, "/api/config/checklists/version/:id/publish", "post"),
    revise: last(config, "/api/config/checklists/:familyId/revise", "post"),
    retire: last(config, "/api/config/checklists/:familyId/retire", "post"),
    activate: last(config, "/api/students/:id/checklists", "post"),
    staff: last(config, "/api/students/:id/checklists", "get"),
    student: last(config, "/api/student/checklists", "get"),
    review: last(counselor, "/api/counselor/documents/:id", "patch"),
    file: last(counselor, "/api/counselor/documents/:id/file", "get"),
    admin: last(core, "/api/documents/:id/file", "get"),
  };
  B1 = (await pool.query("INSERT INTO branches (name, code) VALUES ('Hyderabad', 'HYD') RETURNING id")).rows[0].id;
  B2 = (await pool.query("INSERT INTO branches (name, code) VALUES ('Vizag', 'VIZ') RETURNING id")).rows[0].id;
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
const scopeOf = (...branchIds) => ({ allBranches: false, branchIds });
const asC = (id, scope) => ({ id, role: "counselor", email: `${id}@x.test`, scope });

async function run(handler, { body = {}, params = {}, query = {}, actor, partner }) {
  const res = {
    code: 200, body: null,
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
  };
  const req = {
    body, headers: {}, ip: `c-${Math.random()}`, params, query,
    user: { id: actor.id, role: actor.role, email: actor.email },
    scope: actor.scope, partner,
  };
  await handler(req, res);
  return res;
}


async function ok(handler, actor, params = {}, body = {}) {
  const result = await run(handler, { actor, params, body });
  assert.equal(result.code, 200, JSON.stringify(result.body));
  return result.body;
}

for (const branch of ["Hyderabad", "Vizag"]) {
  test(branch + " UK Masters targeting, permission, review, reassignment and pinned history", { skip }, async () => {
    const home = branch === "Hyderabad" ? B1 : B2;
    const away = home === B1 ? B2 : B1;
    const counselor = asC(randomUUID(), scopeOf(home));
    const other = asC(randomUUID(), scopeOf(home));
    const admin = { ...SUPER, role: "admin", scope: scopeOf(home) };
    const template = await ok(h.create, SUPER, {}, { country: "UK", name: "UK Masters", course_level: "Masters" });
    const items = [];
    for (const name of ["Passport", "Transcripts", "IELTS"]) {
      const master = await pool.query("INSERT INTO document_master(code,name,accepted_formats,max_size_mb) VALUES ($1,$2,ARRAY['pdf','jpg','png'],1) RETURNING id", [branch + name, name]);
      items.push({ document_master_id: master.rows[0].id, requirement: "mandatory" });
    }
    await ok(h.items, SUPER, template, { items });
    assert.equal((await run(h.publishRole, { actor: admin })).code, 403);
    await ok(h.publish, SUPER, template);
    const secondList=await ok(h.create,SUPER,{},{country:"United Kingdom",name:"QA alternative",course_level:"Masters"});
    await ok(h.items,SUPER,secondList,{items});
    const collision=await run(h.publish,{actor:SUPER,params:secondList});
    assert.equal(collision.code,409);
    assert.match(collision.body.error,/already live/i);
    for (const role of ["partner", "telecaller", "student"]) {
      for (const guard of [h.fileRole, h.adminFileRole]) {
        assert.equal((await run(guard, { actor: { role } })).code, 403);
      }
    }
    const make = async (country, degree) => save("student_leads", {
      id: randomUUID(), user_id: randomUUID(), branch_id: home, entity_type: "student", lead_status: "converted",
      assigned_telecaller_id: randomUUID(), assigned_counselor_id: counselor.id,
      preferred_countries: [country], preferences: { target_degree: degree },
    });
    for (const [country, degree] of [["Canada", "Masters"], ["UK", "Bachelors"]]) {
      const wrong = await make(country, degree);
      assert.equal((await run(h.activate, { actor: counselor, params: wrong, body: template })).code, 400);
      assert.equal((await ok(h.student, { role: "student", id: wrong.user_id })).activated, false);
    }
    const outside = await make("Canada","Masters");
    await save("applications",{id:randomUUID(),user_id:outside.user_id,country:"UK",status:"in_progress"});
    assert.ok((await ok(h.staff,counselor,outside)).eligible.some(t=>t.family_id===template.family_id));
    await ok(h.activate,counselor,outside,template);
    const lead = await make("United Kingdom", "Masters");
    const student = { role: "student", id: lead.user_id, email: lead.user_id + "@example.test" };
    const viewer = { ...student, userId: student.id, keys: new Set([student.id, lead.id]), admin: false };
    const list = async () => (await ok(h.student, student)).checklists[0];
    assert.equal(await list(), undefined);
    await ok(h.activate, counselor, lead, template);
    assert.deepEqual((await list()).items.map(i => i.document_type), ["IELTS", "Passport", "Transcripts"]);
    const doc = { id: randomUUID(), user_id: student.id, document_type: "Passport", status: "uploaded", file_path: student.id + "/passport.pdf" };
    const gate = () => policy.checkMutation(viewer, { table: "documents", action: "insert", rows: [doc] }, []);
    assert.ok(await gate());
    for (const action of ["delete", "update"]) {
      assert.ok(await policy.checkMutation(viewer, { table: "documents", action, payload: { status: "uploaded" } }, [doc]));
    }
    await auth.setDocumentUploadAuthorization(lead, { enabled: true }, counselor.id);
    assert.equal(await gate(), null);
    const upload = () => db.mutateAppState({ table: "documents", action: "insert", rows: [doc] }, student.id);
    const store = bytes => db.writeStorageFile(doc.file_path, "data:application/pdf;base64," + Buffer.from(bytes).toString("base64"));
    await store("invalid");
    await assert.rejects(upload, /Invalid file type/);
    await store("%PDF-" + "x".repeat(1048576));
    await assert.rejects(upload, /Maximum file size/);
    await store("%PDF-1.4");
    await upload();
    await ok(h.file, counselor, doc);
    await ok(h.admin, admin, doc);
    assert.equal((await run(h.admin, { actor: { ...admin, scope: scopeOf(away) }, params: doc })).code, 403);
    assert.equal((await run(h.file, { actor: asC(counselor.id, scopeOf(away)), params: doc })).code, 403);
    assert.equal((await run(h.file, { actor: other, params: doc })).code, 403);
    assert.equal((await run(h.staff, { actor: { ...admin, scope: scopeOf(away) }, params: lead })).code, 403);
    assert.equal(await policy.canUseFile({ ...viewer, userId: randomUUID(), keys: new Set() }, doc.file_path, "read"), false);
    const reject = { status: "rejected", comments: "The second page is missing" };
    // Hold the first review inside its transaction. Reassign while that
    // decision is uncommitted, then let the new owner contest the same file.
    const lock = await pool.connect();
    let first, second;
    try {
      await lock.query("BEGIN");
      await lock.query("LOCK TABLE student_checklist_items IN ACCESS EXCLUSIVE MODE");
      first = run(h.review, { actor: counselor, params: doc, body: reject });
      const waitForWaiter = async pid => {
        // pg_stat_activity can cache the session list inside this transaction.
        // Look at live lock waiters, including reviewers that just connected.
        const deadline = Date.now() + 10000;
        while (Date.now() < deadline) {
          const blocked = await lock.query("SELECT DISTINCT pid FROM pg_locks WHERE NOT granted AND $1=ANY(pg_blocking_pids(pid))", [pid]);
          if (blocked.rowCount) return blocked.rows[0].pid;
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        assert.fail("Review did not reach the expected database lock");
      };
      const firstPid = await waitForWaiter(lock.processID);
      await save("student_leads", { ...lead, assigned_counselor_id: other.id });
      second = run(h.review, { actor: other, params: doc, body: { status: "approved" } });
      await waitForWaiter(firstPid);
    } finally {
      await lock.query("ROLLBACK");
      lock.release();
    }
    const results = await Promise.all([first, second]);
    assert.deepEqual(results.map(r => r.code).sort(), [200,409]);
    assert.match(results.find(r => r.code === 409).body.error, /already reviewed/);
    assert.equal((await list()).items[1].rejection_reason, reject.comments);
    const count = async table => (await pool.query("SELECT id FROM app_records WHERE table_name=$1 AND data->>'user_id'=$2", [table, student.id])).rowCount;
    assert.equal(await count("notifications"), 1);
    assert.equal((await run(h.file, { actor: counselor, params: doc })).code, 403);
    await ok(h.file, other, doc);
    const replacement = student.id + "/new.jpg";
    await db.writeStorageFile(replacement, "data:image/jpeg;base64,/9j/AA==");
    await db.mutateAppState({ table: "documents", action: "update", filters: [{ column: "id", op: "eq", value: doc.id }],
      payload: { status: "uploaded", file_path: replacement, admin_comments: null } }, student.id);
    await ok(h.review, other, doc, { status: "approved" });
    for (const action of ["delete","update","upsert","insert"]) {
      assert.match(await policy.checkMutation(viewer,{table:"documents",action,rows:[doc]},[{...doc,status:"approved"}]),/Approved documents/);
    }
    assert.equal(await count("notifications"), 2);
    assert.equal(await count("document_notifications"), 0);
    assert.equal(await policy.canUseFile(viewer, doc.file_path, "write"), false);
    assert.equal(await count("document_versions"), 1);
    const version=(await pool.query("SELECT id,data FROM app_records WHERE table_name='document_versions' AND data->>'document_id'=$1",[doc.id])).rows[0];
    assert.equal(version.data.admin_comments,"The second page is missing");
    const original = await ok(h.file, other, version);
    assert.equal(original.dataUrl, "data:application/pdf;base64," + Buffer.from("%PDF-1.4").toString("base64"));
    assert.equal((await ok(h.file, other, doc)).dataUrl, "data:image/jpeg;base64,/9j/AA==");
    assert.equal((await run(h.file,{actor:counselor,params:version})).code,403);
    assert.equal((await run(h.file,{actor:asC(other.id,scopeOf(away)),params:version})).code,403);
    for (const actor of [admin, other]) assert.equal((await ok(h.staff, actor, lead)).checklists[0].progress, 33);
    await auth.setDocumentUploadAuthorization(lead, { enabled: false }, other.id);
    assert.ok(await gate());
    for (const action of ["delete", "update"]) {
      assert.ok(await policy.checkMutation(viewer, { table: "documents", action, payload: { status: "uploaded" } }, [doc]));
    }
    await ok(h.revise, SUPER, { familyId: template.family_id }, { change_note: "Revision" });
    await ok(h.retire, SUPER, { familyId: template.family_id }, { reason: "End of intake" });
    assert.equal((await list()).progress, 33);
    await ok(h.file, other, doc);
    assert.ok(await db.readStorageFile(doc.file_path));
    assert.equal(await count("document_versions"), 1);
    const image = { ...doc, id: randomUUID(), document_type: "IELTS", file_path: student.id + "/ielts.png" };
    await db.writeStorageFile(image.file_path, "data:image/png;base64,iVBORw0KGgo=");
    await auth.setDocumentUploadAuthorization(lead, { enabled: true }, other.id);
    await db.mutateAppState({ table: "documents", action: "insert", rows: [image] }, student.id);
    assert.equal((await list()).items[0].status, "uploaded");
    const { staffRequirements } = await import("../server/lib/studentRequirements.mjs");
    const {requirements}=await import("../server/lib/studentRequirements.mjs");
    const requestId=randomUUID();
    await save("document_requests",{id:requestId,student_id:student.id,status:"pending",document_type:" passport ",is_mandatory:true});
    const merged=(await requirements(pool,lead,true)).lists.find(l=>l.country==="UK");
    const matches=merged.items.filter(i=>i.name.toLowerCase()==="passport");
    assert.equal(matches.length,1);
    assert.equal(matches[0].request_id,requestId);
    assert.equal(matches[0].status_code,"accepted");
    const extra = await save("document_checklists", {id: randomUUID(), document_type:"Bank letter", countries:["UK"],
      student_ids:[student.id], is_active:true, is_required:false});
    const { checkDocumentName } = await import("../server/lib/documentName.mjs");
    await assert.rejects(checkDocumentName(pool, " BANK LETTER ", ["United Kingdom"], {setup:true}), {status:409});
    await checkDocumentName(pool, "Bank letter", ["Canada"], {setup:true});
    const duplicate = await save("document_checklists",{...extra,id: randomUUID(),document_type:" BANK LETTER ",countries:["United Kingdom"]});
    const mapping = await pool.query("SELECT DISTINCT master_id FROM document_setup_map WHERE setup_id=ANY($1)",[[extra.id,duplicate.id]]);
    assert.equal(mapping.rowCount,1);
    assert.ok(mapping.rows[0].master_id);
    await save("document_requests",{id:randomUUID(),student_id:student.id,status:"pending",document_type:"Bank letter",is_mandatory:true});
    await save("document_checklists",{...extra,id:randomUUID(),document_type:"Internal only",staff_only:true});
    await pool.query("UPDATE document_master SET name='Changed passport',max_size_mb=99 WHERE id=$1",[items[0].document_master_id]);
    const unified = await list();
    assert.deepEqual(unified.items.map(i=>i.document_type),["Bank letter","IELTS","Passport","Transcripts"]);
    assert.equal(unified.items[0].is_required,true);
    assert.equal(unified.items[2].max_file_size_mb,1);
    assert.equal(unified.progress,25);
    assert.equal((await staffRequirements(pool,lead)).required_total,4);
    for (const actor of [admin,other]) assert.equal((await ok(h.staff,actor,lead)).checklists[0].progress,25);
  });
}

test("separate individual requests and named documents stay scoped and staff-only files stay private", { skip }, async () => {
  const id = randomUUID();
  const viewer = { userId: id, email: id + "@example.test", role: "student", keys: new Set([id]) };
  const lead = { id, user_id: id };
  await save("document_requests", { id: randomUUID(), student_id: id, status: "pending", document_type: "CV" });
  assert.equal((await auth.canStudentUploadDocument(lead, "CV")).source, "request");
  const named = await save("document_checklists", { id: randomUUID(), student_ids: [id], document_type: "Letter", is_active: true });
  const hidden = await save("document_checklists", { ...named, id: randomUUID(), document_type: "Private", staff_only: true });
  assert.equal((await auth.canStudentUploadDocument(lead, "Letter")).source, "named_document");
  assert.equal((await auth.canStudentUploadDocument(lead, "Private")).allowed, false);
  assert.equal((await auth.canStudentUploadDocument({ id: randomUUID() }, "Letter")).allowed, false);
  assert.deepEqual(await policy.visibleRows(viewer, "document_checklists", [hidden, named]), [named]);
  const doc = await save("documents", { id: randomUUID(), document_type: "Private", user_id: id, file_path: id + "/private.pdf" });
  assert.deepEqual(await policy.visibleRows(viewer, "documents", [doc]), []);
  assert.equal(await policy.canUseFile(viewer, doc.file_path, "read"), false);
});

test("QA publication requires a mandatory document", {skip}, async()=>{
    const template=await ok(h.create,SUPER,{},{country:"Canada",name:"QA optional only"});
    const {rows:[doc]}=await pool.query("INSERT INTO document_master(code,name) VALUES ('QA-OPT','QA optional') RETURNING id");
    const items=[{document_master_id:doc.id}];
    await ok(h.items, SUPER, template, { items:items.map(item=>({...item,requirement:"optional"})) });
    const optional=await run(h.publish,{actor:SUPER,params:template});
    assert.equal(optional.code,400);
    assert.match(optional.body.error,/mandatory|required/i);
    await ok(h.items,SUPER,template,{items:[{...items[0],requirement:"mandatory"}]});
    await ok(h.publish,SUPER,template);
    const extra=await ok(h.create,SUPER,{},{country:"Canada",name:"QA second level",course_level:"Masters"});
    await ok(h.items,SUPER,extra,{items});
    assert.equal((await run(h.publish,{actor:SUPER,params:extra})).code,409);
    const confirmed=await ok(h.publish,SUPER,extra,{confirmCountry:"Canada"});
    assert.equal(confirmed.status,"active");
    assert.equal((await pool.query("SELECT id FROM checklist_templates WHERE country='Canada' AND status='active'")).rowCount,2);
});

test("QA new checklist requires a catalogue country", {skip}, async()=>{
  for(const country of ["QA Narnia","","All"]){
    const result=await run(h.create,{actor:SUPER,body:{country,name:"QA invalid"}});
    assert.equal(result.code,400);
    assert.match(result.body.error,/catalogue/i);
  }
});

test('QA existing checklists remain usable after catalogue changes',{skip},async()=>{
  const family=await ok(h.create,SUPER,{},{country:'Canada',name:'QA archived destination'});
  const {rows:[doc]}=await pool.query("SELECT id FROM document_master LIMIT 1");
  await ok(h.items,SUPER,family,{items:[{document_master_id:doc.id,requirement:'mandatory'}]});
  await pool.query("DELETE FROM app_records WHERE table_name='universities' AND id='qa-Canada'");
  await ok(h.publish,SUPER,family,{confirmCountry:'Canada'});
  const revised=await ok(h.revise,SUPER,{familyId:family.family_id},{change_note:'QA revision'});
  assert.equal(revised.version,2);
  await ok(h.publish,SUPER,revised,{confirmCountry:'Canada'});
});
