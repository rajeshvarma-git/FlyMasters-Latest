import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("Approved Hyderabad and Vizag transfers: routing, competing decisions, history and rollback", {skip: !url}, async () => {
  const schema = "formal_" + process.pid;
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
        method: !body ? "GET" : path.endsWith("/branches") ? "PUT" : "POST",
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
      return status === 200 ? {...user,role,token:await login(email)} : null;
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
    const partner=randomUUID();
    await createAccount(pool,{id:partner,email:"partner@example.test",passwordHash:hashPassword(password),role:"partner"});
    await pool.query("INSERT INTO partners(id,user_id,full_name,referral_code,is_active,login_enabled) VALUES ($1,$2,'Agent','ABC123',true,true)",[partner,partner]);
    const partnerToken=await login("partner@example.test");
    for (const [student,reverse,from,to] of [
      [false,false,caller,c2],[false,true,c2,caller],[true,true,c2,c1],[true,false,c1,c2]
    ]) {
      const source=reverse?b:a, destination=reverse?a:b;
      const owner=reverse?viz:admin, next=reverse?admin:viz;
      const id=randomUUID(), uid=randomUUID(), thread=randomUUID();
      const field=student?"assigned_counselor_id":"assigned_telecaller_id";
      const data={id,user_id:uid,branch_id:source,entity_type:student?"student":"lead",
        lead_status:student?"converted":"warm",first_name:"Fixture"+id,application_status:"private",visa_status:"private",next_step_note:"private",email:id+"@example.test",
        [field]:from.id,converted_by_telecaller_id:student?caller.id:null,partner_id:"partner-fixture"};
      await pool.query(`INSERT INTO student_leads(id,user_id,branch_id,email,entity_type,lead_status,${field})
        VALUES($1,$2,$3,$4,$5,$6,$7)`,[id,uid,source,data.email,data.entity_type,data.lead_status,staffSqlKey(from.id)]);
      await jsonUpsert("student_leads",data);
      await createAccount(pool,{id:uid,email:data.email,passwordHash:hashPassword(password),role:"student",branchIds:[source]});
      const studentToken=await login(data.email);
      if(student) await pool.query("UPDATE app_records SET referred_by_partner_id=$2 WHERE id=$1",[id,partner]);
      await pool.query("INSERT INTO student_payments(student_id,branch_id,amount) VALUES($1,$2,100)",[uid,source]);
      await pool.query("INSERT INTO documents(user_id,branch_id) VALUES ($1,$2)",[uid,source]);
      const table=student?"private":"telecaller";
      await jsonUpsert(table+"_conversations",{id:thread,student_id:uid,branch_id:source,[student?"counselor_id":"telecaller_id"]:from.id});
      await jsonUpsert(table+"_messages",{id:randomUUID(),conversation_id:thread,branch_id:source});
      for(const type of ["applications","documents","university_shortlists","whatsapp_conversations"])
        await jsonUpsert(type,{id:randomUUID(),student_id:uid,lead_id:id,branch_id:source});
      const body={fromId:from.id,toUserId:to.id,kind:student?"counseling":"telecalling",leadIds:[id],reason_code:"other",note:"QA note: relocation to the other city",destination};
      for(const actor of [head,caller,c1,finance]) await request(actor.token,"transfer-requests",body,403);
      await request(multi.token,"transfer-work/"+from.id,body,403);
      process.env.ADMIN_ALL_BRANCHES="true";
      await request(owner.token,"transfer-work/"+from.id,body,403);
      process.env.ADMIN_ALL_BRANCHES="false";
      for(const token of [studentToken,partnerToken]) await request(token,"transfer-requests",body,403);
      const asked=await request(owner.token,"transfer-requests",body);
      await request(owner.token,"transfer-requests",body,409);
      const path="super/transfer-requests/"+asked.requestId+"/decide";
      const accept={accept:true,reason_code:"right_person",note:"QA yes, we have place for this person"};
      await request(multi.token,path,accept,403);
      const has=async (actor,route="state")=>(await request(actor.token,route)).leads.some(l=>l.id===id);
      assert.ok(await has(owner));
      assert.ok(!await has(next));
      if(student) {
        await pool.query("ALTER TABLE audit_log ADD CONSTRAINT test_block_transfer CHECK(action<>'transfer.decision') NOT VALID");
        await request(root,path,accept,400);
        await pool.query("ALTER TABLE audit_log DROP CONSTRAINT test_block_transfer");
        assert.ok(await has(owner));
        assert.equal((await pool.query("SELECT branch_id FROM documents WHERE user_id=$1",[uid])).rows[0].branch_id,source);
      }
      await pool.query("UPDATE user_roles SET is_active=false WHERE user_id=$1",[to.id]);
      await request(root,path,accept,409);
      await pool.query("UPDATE user_roles SET is_active=true WHERE user_id=$1",[to.id]);
      const decide=async()=> (await fetch("http://127.0.0.1:"+server.address().port+"/api/"+path,{
        method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+root},body:JSON.stringify(accept)})).status;
      assert.deepEqual((await Promise.all([decide(),decide()])).sort(),[200,409]);
      assert.ok(!await has(owner));
      assert.ok(await has(next));
      assert.ok(await has(multi));
      assert.ok(await has({token:root}));
      assert.equal(await has(hHead),reverse);
      assert.equal(await has(head),!reverse);
      assert.ok(!await has(from,from!==caller?"counselor/state":"telecaller/state"));
      assert.ok(await has(to,to===caller?"telecaller/state":"counselor/state"));
      await pool.query("UPDATE partners SET can_view_student_status=$2, show_application_status=true, show_visa_status=true, show_next_step=true, show_document_status=true WHERE id=$1",[partner,reverse]);
      if (student) await request(partnerToken,"students/"+id+"/progress",undefined,403);
      const {referrals,statusVisible} = await request(partnerToken,"partner/referrals");
      assert.equal(statusVisible,reverse);
      const mine = referrals.find(r=>r.name==="Fixture"+id);
      assert.equal(Boolean(mine),student);
      if (student) assert.deepEqual(mine,{name:"Fixture"+id,...(statusVisible?{stage:"Converted"}:{})});
      assert.notEqual((await request(studentToken,"student/checklists")).reason,"no_crm_record");
      for(const person of [finance,otherFinance])
        assert.equal((await request(person.token,"finance/payments")).payments.some(r=>r.student_id===uid),person===finance?!reverse:reverse);
      const saved=(await pool.query("SELECT branch_id,data FROM app_records WHERE id=$1",[id])).rows[0];
      assert.equal(saved.branch_id,destination);
      assert.equal(saved.data[field],to.id);
      assert.equal(saved.data.partner_id,data.partner_id);
      assert.equal(saved.data.converted_by_telecaller_id,data.converted_by_telecaller_id);
      for(const q of ["student_payments WHERE student_id=$1","documents WHERE user_id=$1","user_roles WHERE user_id=$1","student_leads WHERE user_id=$1"])
        assert.equal((await pool.query("SELECT branch_id FROM "+q,[uid])).rows[0].branch_id,destination);
      const linked=(await pool.query("SELECT * FROM app_records WHERE data->>'student_id'=$1 OR data->>'conversation_id'=$2",[uid,thread])).rows;
      assert.equal(linked.length,6);
      assert.ok(linked.every(r=>r.branch_id===destination));
      assert.equal(linked.find(r=>r.id===thread).data[student?"counselor_id":"telecaller_id"],to.id);
      const recipients=(await pool.query("SELECT data->>'user_id' AS uid FROM app_records WHERE data->>'transfer_id'=$1 AND data->>'title'='Transfer accepted'",[asked.requestId])).rows.map(r=>r.uid);
      assert.deepEqual(recipients.sort(),[from.id,to.id,head.id,hHead.id,admin.id,viz.id,multi.id].sort());
      const activity=await pool.query("SELECT id FROM audit_log WHERE action='staff.transfer_work' AND detail->>'request'=$1",[asked.requestId]);
      assert.equal(activity.rowCount,1);
      const undo="super/activity/"+activity.rows[0].id+"/undo";
      assert.equal((await request(root,undo,{})).restored,1);
      await request(root,undo,{},409);
      assert.ok(await has(owner));
      assert.ok(!await has(next));
      assert.equal((await pool.query("SELECT branch_id FROM app_records WHERE id=$1",[thread])).rows[0].branch_id,source);
    }
  } finally {
    server?.close();
    await pool.end();
    await db.query("DROP SCHEMA "+schema+" CASCADE");
    await db.end();
  }
});
