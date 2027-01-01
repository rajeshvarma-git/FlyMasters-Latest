import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("Temporary coverage: both branches, manager eligibility, decisions, expiry, audit and isolation", {skip: !url}, async () => {
  const schema = "cover_" + process.pid;
  const db = new pg.Client({connectionString: url});
  await db.connect();
  await db.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  process.env.ADMIN_ALL_BRANCHES = "false";
  const { pool } = await import("../server/lib/db.mjs");
  let server;
  try {
    await (await import("../server/lib/migrate.mjs")).migrate();
    const { createAccount } = await import("../server/lib/accountWrites.mjs");
    const { hashPassword } = await import("../server/lib/password.mjs");
    const password = randomUUID();
    await createAccount(pool, { id: "root", email: "root@example.test", passwordHash: hashPassword(password), role: "super_admin", metadata: {} });
    const app = express();
    app.use(express.json(), (await import("../server/routes/core.mjs")).default);
    app.use((await import("../server/routes/superControls.mjs")).default);
    app.use((await import("../server/routes/counselor.mjs")).default);
    for(const route of ["partner","config","finance"]) app.use((await import("../server/routes/"+route+".mjs")).default);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const request = async (token, path, body, status=200) => {
      const result = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
        method: !body ? "GET" : /^(leads|documents|applications)\//.test(path) ? "PATCH" : path.endsWith("/branches") ? "PUT" : "POST",
        headers: {"content-type":"application/json", authorization:"Bearer " + token}, body: JSON.stringify(body)
      });
      const data = await result.json();
      assert.equal(result.status, status, path + " " + (data.error || ""));
      return data;
    };
    const login = async email => (await request("", "auth/signin", { email, password })).token;
    const root = await login("root@example.test");
    const [a,b,closed] = (await pool.query("INSERT INTO branches(name,code,is_active) VALUES ('Hyderabad','HYD',true),('Vizag','VIZ',true),('Closed','CLO',false) RETURNING id")).rows.map(r=>r.id);
    assert.equal((await request(root,"branches")).adminScopeEnforced, true);
    const make = async (role,branchIds,status=200) => {
      const email = randomUUID()+"@example.test";
      const user = await request(root,"users",{ role, branchIds, email, password, firstName:role, lastName:"Fixture" },status);
      return status === 200 ? {...user,role,email,token:await login(email)} : null;
    };
    const admin = await make("admin",[a]);
    const head = await make("branch_head",[b]);

    const viz = await make("admin",[b]);
    const multi = await make("admin",[a,b]);

    const hHead=await make("branch_head",[a]);
    const caller=await make("telecaller",[a]);
    const c1=await make("counselor",[a]);
    const c2=await make("counselor",[b]);
    const finance=await make("accountant",[b]);
    const {jsonUpsert}=await import("../server/lib/db.mjs");
    const {staffSqlKey}=await import("../server/lib/staffSqlKey.mjs");
    const otherFinance=await make("accountant",[a]);

    const run=(actor,body,status)=>request(actor.token || actor,"branch-coverage",body,status);
    const reason="Annual leave";
    const endsAt=new Date(Date.now()+3600000).toISOString();
    const proposal=(absent,cover,branchId)=>({action:"request",branchId,absent:absent.email,substitute:cover.email,endsAt,reason});
    const first=proposal(admin,viz,a);
    for(const role of ["partner","student"]) {
      const email=role+"@example.test";
      await createAccount(pool,{id:randomUUID(),email,passwordHash:hashPassword(password),role});
      await run(await login(email),first,403);
    }
    for(const person of [caller,c1,c2,finance,otherFinance]) await run(person,first,403);
    await run(admin,proposal(admin,head,a),409);
    await run(admin,proposal(admin,multi,a),409);
    await run(admin,proposal(viz,admin,b),403);
    await run(admin,{...first,reason:" "},400);
    await run(admin,{...first,endsAt:"2000-01-01"},400);
    const membership=async()=> (await pool.query("SELECT * FROM user_branches ORDER BY user_id,branch_id")).rows;
    const before=await membership();
    for(const [absent,cover,branch,finish] of [[admin,viz,a,"revoke"],[head,hHead,b,"expire"],[viz,admin,b,"revoke"],[hHead,head,a,"expire"]]) {
      const lead=randomUUID(),student=randomUUID(),doc=randomUUID(),application=randomUUID();
      await pool.query("INSERT INTO app_storage(path,data_url) VALUES ($1,'data:application/pdf;base64,JVBERi0=')",[doc]);
      await jsonUpsert("documents",{id:doc,file_path:doc,user_id:student,document_type:"Passport",status:"uploaded",branch_id:branch});
      await jsonUpsert("applications",{id:application,user_id:student,status:"submitted",university_name:"Test",branch_id:branch});
      await pool.query("INSERT INTO student_payments(student_id,branch_id,amount) VALUES($1,$2,100)",[student,branch]);
      await jsonUpsert("student_leads",{id:lead,user_id:student,first_name:"Synthetic",email:lead+"@example.test",lead_status:"warm",branch_id:branch});
      const visible=async()=> (await request(cover.token,"state")).leads.some(r=>r.id===lead);
      const body=proposal(absent,cover,branch);
      const {id}=await run(absent,body);
      assert.ok(!await visible());
      await run(absent,body,409);
      const approve={id,action:"approve",reason:"Verified leave"};
      await run(cover,approve,403);
      await run(multi,approve,403);
      const decide=async()=> (await fetch("http://127.0.0.1:"+server.address().port+"/api/branch-coverage",{
        method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+root},body:JSON.stringify(approve)})).status;
      assert.deepEqual((await Promise.all([decide(),decide()])).sort(),[200,409]);
      assert.ok(await visible());
      assert.ok(await visible());
      assert.equal((await request(cover.token,"branches")).branches.length,1);
      if(cover.role==="admin") {
        await request(cover.token,"case-access",{action:"search",query:lead+"@example.test"},404);
        await request(cover.token,"users/"+caller.id+"/branches",{expectedBranchIds:[a],branchIds:[b],expectedRole:"telecaller",reason},403);
      }
      await request(cover.token,"leads/"+lead,{notes:"Checked by cover"});
      await request(cover.token,"documents/"+doc,{status:"rejected",comments:"  "},400);
      await request(cover.token,"documents/"+doc,{status:"approved"});
      await request(cover.token,"documents/"+doc,{status:"rejected",comments:"The file came after the last date"},409);
      await request(cover.token,"applications/"+application,{status:"submitted",comments:"Cover review"});
      if(cover.role==="admin") assert.ok(!(await request(cover.token,"finance/payments")).payments.some(p=>p.student_id===student));
      for(const person of [finance,otherFinance])
        assert.equal((await request(person.token,"finance/payments")).payments.some(p=>p.student_id===student),person===finance?branch===b:branch===a);
      const events=(await request(root,"super/activity?action=coverage.")).items.filter(r=>r.entityId===id);
      assert.equal(events.filter(r=>r.action==="coverage.view").length,1);
      assert.equal(events.filter(r=>r.action==="coverage.operation").length,5);
      if(finish==="revoke") {
        const revoke={id,action:"revoke",reason:"Returned"};
        await run(root,revoke);
        await run(root,revoke,409);
      } else {
        await pool.query("UPDATE branch_coverage SET starts_at=now()-interval '2 hours',ends_at=now()-interval '1 minute' WHERE id=$1",[id]);
        assert.ok(!await visible());
        await run(root,{action:"list"});
      }
      assert.ok(!await visible());
      await request(cover.token,"leads/"+lead,{notes:"Too late"},403);
      await request(cover.token,"documents/"+doc,{status:"rejected"},403);
      await request(cover.token,"applications/"+application,{status:"submitted"},403);
      const notices=(await pool.query("SELECT data FROM app_records WHERE data->>'coverage_id'=$1",[id])).rows.map(r=>r.data);
      assert.equal(new Set(notices.map(n=>n.user_id+n.title)).size,notices.length);
      assert.equal(notices.filter(n=>n.user_id===cover.id).length,3);
      assert.equal(notices.filter(n=>n.user_id===multi.id).length,2);
      assert.equal(notices.filter(n=>n.user_id===caller.id).length,0);
      assert.deepEqual(await membership(),before);
    }
    await pool.query("ALTER TABLE audit_log ADD CONSTRAINT block_coverage CHECK (action<>'coverage.pending') NOT VALID");
    await run(admin,first,500);
    await pool.query("ALTER TABLE audit_log DROP CONSTRAINT block_coverage");
    const {id}=await run(admin,first);
    await run(root,{action:"deny",id,reason:"Replacement unavailable"});
    await run(root,{action:"approve",id,reason},409);
    const future={...first,action:"grant",startsAt:new Date(Date.now()+900000).toISOString()};
    const scheduled=await run(root,future);
    assert.ok(!(await request(viz.token,"state")).temporaryCoverage);
    await pool.query("UPDATE user_roles SET is_active=false WHERE user_id=$1",[viz.id]);
    const list=await run(root,{action:"list"});
    assert.equal(list.rows.find(r=>r.id===scheduled.id).status,"revoked");
    await pool.query("UPDATE user_roles SET is_active=true WHERE user_id=$1",[viz.id]);
    process.env.ADMIN_ALL_BRANCHES="true";
    await run(admin,first,409);
  } finally {
    server?.close();
    await pool.end();
    await db.query("DROP SCHEMA "+schema+" CASCADE");
    await db.end();
  }
});
