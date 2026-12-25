import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("R2 Hyderabad and Vizag application lifecycle, consent, serialized starts, rollback and branch document rights", {skip:!url}, async () => {
  const schema = "application_test_" + process.pid;
  const admin = new pg.Client({connectionString:url});
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const {pool} = await import("../server/lib/db.mjs");
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const {saveCounselorApplication,commitApplicationChange} = await import("../server/lib/applicationWrites.mjs");
    const branches = (await pool.query("INSERT INTO branches(name,code) VALUES ('Hyderabad','HYD'),('Vizag','VIZ') RETURNING id")).rows;
    for (const { id: branch } of branches) {
      const away = branches.find(b => b.id !== branch).id;
      const route = async (file, path, method, user, id, body, scoped = branch) => {
        const router = (await import("../server/routes/" + file + ".mjs")).default;
        const handler = router.stack.find(l => [l.route?.path].flat().includes(path) && l.route.methods[method]).route.stack.at(-1).handle;
        const res = {code:200,set(){},status(code){this.code=code;return this},json(data){this.body=data;return this}};
        await handler({headers:{},params:{id,leadId:id},user:{branch_id:scoped,...user},body,scope:{branchIds:[scoped]}}, res);
        return res;
      };
      const add = (id,table,data) => pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES ($1,$2,$3,$4)",[id,table,data,branch]);
      const list = async table => (await pool.query("SELECT data FROM app_records WHERE table_name=$1",[table])).rows.map(r=>r.data);
      const patch = (id,data) => pool.query("UPDATE app_records SET data=data || $2::jsonb WHERE id=$1",[id,data]);
      const save = (id,extra={}) => saveCounselorApplication({id,scope:{branchIds:[branch]},aliases:new Set(["advisor"]),
        actor:{id:"advisor",role:"counselor"},comments:"",intake:"September",...extra});
      await add("lead","student_leads",{user_id:"student",assigned_telecaller_id:"advisor"});
      const choice = {student_id:"student",university_id:"uni",university_name:"Example",course_name:"Math",location:"London, United Kingdom",student_consent:true};
      await add("first","university_shortlists",choice);
      await assert.rejects(save("first"), {httpStatus:403});
      await patch("lead",{assigned_counselor_id:"advisor"});
      await assert.rejects(save("first"), {httpStatus:409});
      await patch("lead",{entity_type:"student", preferences:{preferred_intake:"September"}});
      await assert.rejects(save("first",{scope:{branchIds:["elsewhere"]}}), {httpStatus:403});
      const academic = (role,id,body,where=branch) => route("cases","/api/case/lead/:leadId/academics",body?"put":"get",{role,id},"lead",body,where);
      const academicRead = await academic("counselor","advisor");
      assert.equal(academicRead.code,200);
      const details={expected:academicRead.body,highest_qualification:"Bachelors",target_degree:"Masters",preferred_intake:"September",academic_score:"88%",study_budget:"INR 25 lakh"};
      assert.equal((await academic("admin","manager",details,away)).code,403);
      assert.equal((await academic("counselor","other",details)).code,403);
      assert.equal((await academic("counselor","advisor",details)).code,200);
      assert.equal((await academic("admin","manager",details)).code,409);
      const secondEdit={...details,expected:(await academic("admin","manager")).body,academic_score:"89%"};
      assert.equal((await academic("admin","manager",secondEdit)).code,200);
      assert.equal((await list("profiles"))[0].academic_score,"89%");
      assert.equal((await list("student_leads"))[0].preferences.target_degree,"Masters");
      assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='student.academics' AND branch_id=$1",[branch])).rowCount,2);
      await patch("first",{student_consent:false});
      await assert.rejects(save("first"), {httpStatus:409});
      const {rankFavorites} = await import("../server/lib/studentRanking.mjs");
      const {withTransaction} = await import("../server/lib/db.mjs");
      for (const id of ["a","b","c"]) {
        await add(id,"universities",{name:id.toUpperCase()});
        await add("fav-"+id,"user_favorites",{university_id:id,user_id:"student"});
      }
      assert.equal(await withTransaction(client=>rankFavorites(client,"student",["a","b","c"],["c","a","b"])),true);
      const preferences = await route("cases","/api/case/lead/:leadId/preferences","get",
        {role:"counselor",id:"advisor",branch_ids:[branch]},"lead",{});
      assert.deepEqual(preferences.body.choices.map(row=>row.name),["C","A","B"]);
      await add("decline","university_shortlists",{...choice,university_id:"other",student_consent:false});
      const decide = (id,decision) => route("cases","/api/case/me/shortlists/:id/decision","post",{role:"student",id:"student"},id,{decision});
      assert.equal((await decide("decline","decline")).code,200);
      await assert.rejects(save("decline"),/consent/);
      await pool.query("DELETE FROM app_records WHERE id='decline'");
      assert.equal((await decide("first","accept")).code,200);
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
      assert.equal((await list("notifications")).filter(n=>n.title==="Application started" && n.user_id==="student").length,1);
      assert.equal(res.body.application.id,app.id);
      await assert.rejects(save(app.id,{status:"offer_received"}),{httpStatus:409});
      const adminChange = (role,status,scoped=branch) => route("core","/api/applications/:id","patch",{id:"manager",role},app.id,{status,comments:"REF-001"},scoped);
      const submit = () => save(app.id,{status:"submitted_to_university",comments:"REF-001"});
      for (const [field,value,reason] of [['course_name','Program not set',/course/i],['intake_term',' ',/intake/i]]) {
        await patch(app.id,{[field]:value});
        await assert.rejects(save(app.id,{status:'submitted_to_university',intake:'',comments:'QA'}),reason);
        assert.match((await adminChange('admin','submitted_to_university')).body.error,reason);
        await patch(app.id,{[field]:app[field]});
      }
      await assert.rejects(submit(), /Activate/);
      const tpl = (await pool.query("INSERT INTO checklist_templates(family_id,name,country,version) VALUES(gen_random_uuid(),'UK Masters','UK',1) RETURNING *")).rows[0];
      const checklist = (await pool.query("INSERT INTO student_checklists(student_id,template_id,family_id,country,branch_id) VALUES('lead',$1,$2,'UK',$3) RETURNING id",[tpl.id,tpl.family_id,branch])).rows[0];
      for (const [name,privateOnly] of [["Passport",false],["Internal",true]]) {
        const master = (await pool.query("INSERT INTO document_master(code,name,restricted_visible) VALUES($1,$2,$3) RETURNING id",[name+branch,name,privateOnly])).rows[0];
        await pool.query("INSERT INTO student_checklist_items(student_checklist_id,document_master_id,requirement,status_code) VALUES($1,$2,'mandatory','pending')",[checklist.id,master.id]);
      }
      await assert.rejects(submit(), /approval: Passport$/);
      assert.match((await adminChange("admin","submitted_to_university")).body.error,/Passport/);
      assert.equal((await adminChange("branch_head","submitted_to_university")).code,403);
      assert.equal((await adminChange("admin","submitted_to_university",away)).code,403);
      await pool.query("UPDATE student_checklist_items SET status_code='accepted' WHERE student_checklist_id=$1 AND document_master_id IN (SELECT id FROM document_master WHERE name='Passport')",[checklist.id]);
      await assert.rejects(submit(), /Passport/);
      const item = (await pool.query("SELECT id FROM student_checklist_items WHERE student_checklist_id=$1 AND status_code='accepted'",[checklist.id])).rows[0];
      const mark = (role,status_code,waiver_reason) => route("config","/api/student-checklist-items/:id","patch",{role,id:"advisor"},item.id,{status_code,waiver_reason});
      assert.equal((await list("documents")).length,0);
      for (const status of ["accepted","uploaded","under_review"]) {
        assert.equal((await mark("counselor",status)).code,400);
      }
      assert.equal((await mark("super_admin","accepted")).code,400);
      assert.equal((await mark("counselor","not_required","Reason")).code,403);
      assert.equal((await mark("admin","not_required")).code,400);
      assert.match((await adminChange("admin","submitted_to_university")).body.error,/Passport/);
      assert.equal((await mark("admin","not_required","University exemption")).code,200);
      assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='document.waive' AND entity_id=$1",[item.id])).rowCount,1);
      await add("extra","document_requests",{student_id:"student",document_type:"Bank letter",status:"pending",is_mandatory:true});
      await assert.rejects(submit(), /Bank letter/);
      await patch("extra",{is_mandatory:false});
      await add("named","document_checklists",{student_ids:["student"],document_type:"Named transcript",countries:["UK"],is_required:true,is_active:true});
      await assert.rejects(submit(), /Named transcript/);
      assert.match((await adminChange("admin","submitted_to_university")).body.error,/Named transcript/);
      await patch("named",{is_required:false});
      await add("dc-resume","document_checklists",{document_type:"Resume",countries:["All"],is_active:true,is_required:true});
      const {requirements} = await import("../server/lib/studentRequirements.mjs");
      const current = async (branch_id=branch) => (await requirements(pool,{id:"lead",user_id:"student",branch_id,preferred_countries:["UK"]})).lists.find(l=>l.version);
      const {pickerStudents} = await import("../server/routes/documentSetup.mjs");
      const people = pickerStudents([
        {id:"early",user_id:"student",first_name:"Sam"},
        {id:"lead",user_id:"student",entity_type:"student",first_name:"Sam"},
        {id:"other",user_id:"other",first_name:"Sam"},
      ]);
      assert.equal(people.length,2);
      const person = people.find(row=>row.id==="student");
      assert.equal(person.lead_id,"lead");
      assert.deepEqual(person.lead_ids.sort(),["early","lead"]);
      const beforeAsk = await current();
      assert.ok(!beforeAsk.items.some(i=>i.name==="Resume"));
      const toggle = is_active => route("documentSetup","/api/document-setup/:id","patch",{role:"admin",id:"office"},"dc-resume",{is_active});
      assert.equal((await toggle(true)).code,200);
      const asked = await current();
      assert.equal(asked.required,beforeAsk.required+1);
      assert.equal((await current(away)).required,beforeAsk.required);
      assert.equal(asked.items.filter(i=>i.name==="Resume").length,1);
      await assert.rejects(submit(),/Resume/);
      assert.equal((await toggle(false)).code,200);
      assert.equal((await current()).required,beforeAsk.required);
      await add("elsewhere","document_requests",{student_id:"student",countries:["Canada"],document_type:"Canada only",is_mandatory:true,status:"pending"});
      await add("mixed","document_requests",{student_id:"student",countries:["Canada","UK"],mandatory_countries:["Canada"],document_type:"Mixed scope",is_mandatory:true,status:"pending"});
      await add("optional","document_requests",{student_id:"student",countries:["UK"],document_type:"Optional UK",is_mandatory:false,status:"pending"});
      const submitted = branch === branches[0].id ? (await submit()).application : await (async () => {
        assert.equal((await adminChange("super_admin","submitted_to_university")).code,200);
        return (await list("applications"))[0];
      })();
      assert.ok(submitted.submitted_at);
      assert.ok(submitted.submitted_by);
      assert.equal(submitted.university_reference,"REF-001");
      assert.equal((await adminChange("admin","enrolled")).code,400);
      const student = await route("cases","/api/case/me/applications/:id","patch",{id:"student",role:"student"},app.id,{status:"withdrawn"});
      assert.equal(student.code,403);
      assert.match(student.body.error,/Ask your counselor/);
      assert.ok((await list("university_shortlists")).every(row=>row.application_status==="submitted_to_university"));
      assert.equal(await commitApplicationChange(app,{...app,status:"withdrawn"},{}),false);
      await add("third","university_shortlists",{...choice,course_name:"Physics"});
      assert.notEqual((await save("third")).application.id,app.id);
      await add("fourth","university_shortlists",choice);
      assert.notEqual((await save("fourth",{intake:"January"})).application.id,app.id);
      await patch("lead",{preferences:{preferred_intake:"Not decided"}});
      await add("fifth","university_shortlists",{...choice,course_name:"Chemistry"});
      const fifth=(await save("fifth",{intake:""})).application;
      assert.equal(fifth.intake_term,"");
      assert.equal((await save(fifth.id,{status:fifth.status,intake:"January"})).application.intake_term,"January");
      assert.equal((await save(fifth.id,{status:fifth.status,intake:""})).application.intake_term,"January");
      await add("missing","university_shortlists",{...choice,university_id:"qa2",university_name:"QA2",course_name:""});
      await assert.rejects(save("missing"),/course/i);
      const named = await save("missing",{course:"QA Mathematics"});
      assert.equal((await list("applications")).find(a=>a.id===named.application.id).course_name,"QA Mathematics");
      await patch("lead",{assigned_counselor_id:"replacement"});
      await assert.rejects(save(app.id,{status:"offer_received"}),{httpStatus:403});
      await save(app.id,{status:"offer_received",aliases:new Set(["replacement"]),actor:{id:"replacement",role:"counselor",name:"New advisor"}});
      const { visibleRows } = await import("../server/student/dataPolicy.ts");
      const viewer = { role:"student", userId:"student", keys:new Set(["student","lead"]), email:"student@example.test" };
      const safe = await visibleRows(viewer,"applications",[submitted]);
      assert.equal(safe.length,1);
      assert.ok(!JSON.stringify(safe).includes("REF-001"));
      const state = async (role,scope) => (await route("core","/api/state","get",{role,id:"manager"},"",{},scope)).body;
      for (const role of ["admin","branch_head"]) {
        const local = await state(role,branch);
        assert.equal(local.applications.find(a=>a.id===app.id).status,"offer_received");
        assert.equal(local.applicationEvents.filter(e=>e.application_id===app.id).length,3);
        const foreign = await state(role,away);
        assert.equal(foreign.applications.length,0);
        assert.equal(foreign.applicationEvents.length,0);
      }
      const events = (await list("application_status_updates")).filter(e=>e.application_id===app.id);
      const studentEvents = await visibleRows(viewer,"application_status_updates",events);
      assert.equal(studentEvents.length,3);
      assert.ok(!JSON.stringify(studentEvents).includes("REF-001"));
      assert.deepEqual(events.map(e=>e.status).sort(), ["in_progress","offer_received","submitted_to_university"]);
      assert.equal(events.find(e=>e.status==="offer_received").updated_by_name,"New advisor");
      const offer = (replyBy,where=branch) => save(app.id,{status:"offer_received",replyBy,scope:{branchIds:[where]},aliases:new Set(["replacement"])});
      await assert.rejects(offer("2099-02-29"),/date/i);
      await assert.rejects(offer("2000-01-01"),/date/i);
      await assert.rejects(offer("2099-01-01",away),{httpStatus:403});
      for (const date of ["2099-01-01","2099-01-02",null]) {
        const historyCount=(await list("application_status_updates")).length;
        const before=(await list("notifications")).length;
        await Promise.all([offer(date),offer(date)]);
        await offer(date);
        const notices=await list("notifications");
        assert.equal(notices.length,before+1);
        assert.equal((await list("application_status_updates")).length,historyCount+1);
        const alert=notices.find(n=>n.title==="Offer reply date changed" && n.message.includes(date ? "Reply by" : "cleared"));
        assert.equal(alert.user_id,viewer.userId);
        assert.equal(alert.action_url,"/student/applications");
        const reread=(await list("applications")).find(a=>a.id===app.id);
        assert.equal((await visibleRows(viewer,"applications",[reread]))[0].reply_by,date);
        assert.equal((await state('admin',branch)).applications.find(a=>a.id===app.id).reply_by,date);
      }
      assert.equal((await adminChange('admin','rejected')).code,200);
      await assert.rejects(offer(undefined),/reason/i);
      const correction = comments=>route('core','/api/applications/:id','patch',{id:'manager',role:'admin'},app.id,{status:'offer_received',comments});
      assert.equal((await correction('')).code,409);
      assert.equal((await correction('QA corrected decision')).code,200);
      assert.ok((await list('application_status_updates')).some(e=>e.application_id===app.id && e.from_status==='rejected' && e.notes==='QA corrected decision'));
      assert.equal((await adminChange("admin","withdrawn")).code,200);
      assert.equal((await adminChange("admin","offer_accepted")).code,409);
      await pool.query("DELETE FROM app_records WHERE table_name='university_shortlists'");
      assert.equal((await list("applications")).find(a=>a.id===app.id).status,"withdrawn");
      await add("dc","document_checklists",{created_by:"staff",created_by_role:"admin",document_type:"Passport",is_active:true});
      const edit = scoped => route("documentSetup","/api/document-setup/:id","patch",{id:"head",role:"branch_head"},"dc",{is_active:false},scoped);
      assert.equal((await edit(away)).code,403);
      const edited = await edit(branch);
      assert.equal(edited.code,200,JSON.stringify(edited.body));
      assert.equal((await list("document_checklists")).find(row=>row.document_type==="Passport").is_active,false);
      assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='document_setup.edit' AND branch_id=$1",[branch])).rowCount,1);
      await pool.query("DELETE FROM app_records");
      await pool.query("DELETE FROM student_checklists");
    }
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
