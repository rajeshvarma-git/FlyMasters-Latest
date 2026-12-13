import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("application handoff checks consent and ownership, serializes starts and rolls back partial writes", {skip:!url}, async () => {
  const schema = "application_test_" + process.pid;
  const admin = new pg.Client({connectionString:url});
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const {pool} = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const {saveCounselorApplication,commitApplicationChange} = await import("../server/lib/applicationWrites.mjs");
    const branch = (await pool.query("INSERT INTO branches(name,code) VALUES ('Application test','APPT') RETURNING id")).rows[0].id;
    const add = (id,table,data) => pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES ($1,$2,$3,$4)",[id,table,data,branch]);
    const list = async table => (await pool.query("SELECT data FROM app_records WHERE table_name=$1",[table])).rows.map(r=>r.data);
    const patch = (id,data) => pool.query("UPDATE app_records SET data=data || $2::jsonb WHERE id=$1",[id,data]);
    const save = (id,extra={}) => saveCounselorApplication({id,scope:{branchIds:[branch]},aliases:new Set(["advisor"]),
      actor:{id:"advisor",role:"counselor"},comments:"",intake:"September",...extra});
    await add("lead","student_leads",{user_id:"student",assigned_telecaller_id:"advisor"});
    const choice = {student_id:"student",university_id:"uni",university_name:"Example",course_name:"Math",student_consent:true};
    await add("first","university_shortlists",choice);
    await assert.rejects(save("first"), {httpStatus:403});
    await patch("lead",{assigned_counselor_id:"advisor"});
    await assert.rejects(save("first"), {httpStatus:409});
    await patch("lead",{entity_type:"student", preferences:{preferred_intake:"September"}});
    await assert.rejects(save("first",{scope:{branchIds:["elsewhere"]}}), {httpStatus:403});
    await patch("first",{student_consent:false});
    await assert.rejects(save("first"), {httpStatus:409});
    await patch("first",{student_consent:true});
    await pool.query("ALTER TABLE app_records ADD CONSTRAINT history_failure CHECK (table_name <> 'application_status_updates')");
    await assert.rejects(save("first"), /history_failure/);
    assert.equal((await list("applications")).length,0);
    assert.equal((await list("university_shortlists"))[0].application_id,undefined);
    await pool.query("ALTER TABLE app_records DROP CONSTRAINT history_failure");
    await add("second","university_shortlists",choice);
    const starts = await Promise.all([save("first",{intake:""}),save("second",{intake:""}),save("first",{intake:""})]);
    assert.equal(starts.filter(r=>!r.already).length,1);
    assert.equal((await list("application_status_updates")).length,1);
    assert.equal((await list("applications")).length,1);
    const app = starts[0].application;
    assert.equal(app.intake_term,"September");
    const router = (await import("../server/routes/counselor.mjs")).default;
    const handler = router.stack.find(layer => layer.route?.path === "/api/counselor/shortlists/:id/start-application").route.stack.at(-1).handle;
    const res = {status(code){this.code=code;return this},json(data){this.body=data}};
    await handler({params:{id:"first"},scope:{branchIds:[branch]},user:{id:"advisor"},body:{}},res);
    assert.equal(res.body.already,true);
    assert.equal(res.body.application.id,app.id);
    await assert.rejects(save(app.id,{status:"offer_received"}),{httpStatus:409});
    await save(app.id,{status:"submitted_to_university"});
    assert.ok((await list("university_shortlists")).every(row=>row.application_status==="submitted_to_university"));
    assert.equal(await commitApplicationChange(app,{...app,status:"withdrawn"},{}),false);
    await add("third","university_shortlists",{...choice,course_name:"Physics"});
    assert.notEqual((await save("third")).application.id,app.id);
    await add("fourth","university_shortlists",choice);
    assert.notEqual((await save("fourth",{intake:"January"})).application.id,app.id);
    await patch("lead",{preferences:{preferred_intake:"Not decided"}});
    await add("fifth","university_shortlists",{...choice,course_name:"Chemistry"});
    assert.equal((await save("fifth",{intake:""})).application.intake_term,"");
    await patch("lead",{assigned_counselor_id:"replacement"});
    await assert.rejects(save(app.id,{status:"offer_received"}),{httpStatus:403});
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
