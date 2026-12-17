import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("Cross-branch access: masked lookup, decisions, expiry and retries", {skip: !url}, async () => {
  const schema = "cases_" + process.pid;
  const db = new pg.Client({connectionString: url});
  await db.connect();
  await db.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  process.env.ADMIN_SCOPE_ENFORCED = "true";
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
    const run = (actor,action,data={},status=200)=>request(actor.token || actor,"case-access",{action,...data},status);
    for (const actor of [head,...await Promise.all(["telecaller","counselor","accountant"].map(role=>make(role,[a])))])
      await run(actor,"list",{},403);
    const user = randomUUID(), lead=randomUUID();
    const email="private@example.test";
    await pool.query("INSERT INTO student_leads(id,user_id,branch_id,email,phone,first_name,field_of_interest) VALUES ($1,$2,$3,$4,'+91 99999 22222','Test','CS')",[lead,user,b,email]);
    await pool.query("INSERT INTO app_records(id,table_name,branch_id,data) VALUES ($1,'student_leads',$2,$3)",[randomUUID(),a,{first_name:"Other",email:"other@example.test",lead_status:"hot"}]);
    const search = (query,status,actor=admin)=>run(actor,"search",{query},status);
    await search(email,404,multi);
    await search(email,404,viz);
    const opposite = await search("other@example.test",200,viz);
    assert.equal(opposite.branch,"Hyderabad");
    await search("99999",400);
    const hit=await search("9999922222");
    assert.deepEqual(hit,{id:hit.id,masked:"T***",branch:"Vizag",status:"warm"});
    const reason="Check follow-up", item={id:hit.id,reason};
    await run(viz,"request",item,403);
    await run(admin,"request",{id:hit.id},400);
    await run(admin,"request",item);
    await run(admin,"request",{id:(await search(user)).id,reason},409);
    await run(admin,"read",item,403);
    await run(admin,"approve",item,403);
    assert.equal((await run(root,"list")).rows[0].lead,lead);
    await run(root,"approve",item);
    await run(root,"approve",item,409);
    assert.equal((await run(admin,"read",item)).field,"CS");
    await run(viz,"read",item,403);
    await run(root,"revoke",item);
    await run(admin,"read",item,403);
    const again={id:(await search(email)).id,reason};
    await run(admin,"request",again);
    await run(root,"approve",again);
    await pool.query("UPDATE case_access SET expires_at=now()-interval '1 minute' WHERE id=$1",[again.id]);
    await run(admin,"read",again,403);
    assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='case.expired'")).rowCount,1);
    await run(viz,"request",{id:opposite.id,reason});
    await run(root,"deny",{id:opposite.id,reason});
    await run(viz,"read",{id:opposite.id},403);
    const notes=await pool.query("SELECT data->>'user_id',data->>'message' FROM app_records WHERE table_name='notifications' AND data->>'title'='Cross-branch access' GROUP BY 1,2 HAVING count(*)>1");
    assert.equal(notes.rowCount,0);
    assert.equal((await pool.query("SELECT * FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'title'='Cross-branch access'",[multi.id])).rowCount,7);
    for(let i=0;i<7;i++) await search("unknown@example.test",404);
    await search(email,429);
    process.env.ADMIN_SCOPE_ENFORCED="false";
    await search(email,403);
  } finally {
    server?.close();
    await pool.end();
    await db.query("DROP SCHEMA "+schema+" CASCADE");
    await db.end();
  }
});
