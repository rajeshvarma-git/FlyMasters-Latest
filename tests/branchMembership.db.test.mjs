import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("membership editor: Hyderabad and Vizag, role boundaries, conflict and audit rollback", {skip: !url}, async () => {
  const schema = "members_" + process.pid;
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
    await make("admin",[],400);
    await make("branch_head",[closed],400);
    const change = (actor,user,expectedBranchIds,branchIds,status=200,reason="Cover both branches") =>
      request(actor,"users/"+user.id+"/branches",{ expectedBranchIds, expectedRole:user.role, branchIds, reason },status);
    const scope = async user => (await request(user.token,"branches")).branches.map(r=>r.id).sort();
    const both = [a,b].sort();
    for (const [user,home,other] of [[admin,a,b],[head,b,a]]) {
      assert.deepEqual(await scope(user),[home]);
      await change(admin.token,user,[home],[home,other],403);
      await change(head.token,user,[home],[home,other],403);
      await change(root,user,[home],[home,other],400," ");
      await change(root,user,[home],[home,home],400);
      await change(root,user,[home],[closed],400);
      await change(root,user,[home],[home,other]);
      assert.deepEqual(await scope(user),both);
      await change(root,user,[home],[other],409);
      await change(root,user,[home,other],[other,home]);
      assert.equal((await pool.query("SELECT branch_id FROM user_roles WHERE user_id=$1",[user.id])).rows[0].branch_id,other);
      await change(root,user,[other,home],[home]);
      assert.deepEqual(await scope(user),[home]);
      const history = (await pool.query("SELECT detail FROM audit_log WHERE action='user.branches' AND entity_id=$1 ORDER BY id",[user.id])).rows;
      assert.equal(history.length,3);
      const path = "super/activity?action=user.branches&account=" + user.id;
      await request(admin.token,path,undefined,403);
      const {items} = await request(root,path);
      assert.equal(items.length,3);
      assert.ok(items.every(item => item.entityId === user.id && item.actorId === "root"));
      assert.deepEqual(items[0].detail.branches,[home === a ? "Hyderabad" : "Vizag"]);
      assert.deepEqual(history[0].detail.previousBranchIds,[home]);
      assert.deepEqual(history[0].detail.branchIds,[home,other]);
      assert.equal(history[0].detail.reason,"Cover both branches");
    }
    for (const role of ["telecaller","counselor","accountant"]) {
      const user = await make(role,[a]);
      await change(admin.token,user,[a],[a,b],403);
      await change(user.token,user,[a],[a,b],403);
      await change(root,user,[a],[b,a]);
      assert.deepEqual(await scope(user),both);
      await change(admin.token,user,[b,a],[a],403);
      await change(root,user,[b,a],[b]);
      assert.deepEqual(await scope(user),[b]);
    }
    const racing = await make("telecaller",[b]);
    const save = branchIds => fetch("http://127.0.0.1:" + server.address().port + "/api/users/" + racing.id + "/branches", {
      method: "PUT", headers: {authorization:"Bearer " + root, "content-type":"application/json"},
      body: JSON.stringify({expectedBranchIds:[b],expectedRole:"telecaller",branchIds,reason:"Simultaneous edit"})
    }).then(r => r.status);
    assert.deepEqual((await Promise.all([save([a]),save([a,b])])).sort(),[200,409]);
    assert.equal((await pool.query("SELECT id FROM audit_log WHERE action='user.branches' AND entity_id=$1",[racing.id])).rowCount,1);
    await pool.query("ALTER TABLE audit_log ADD CONSTRAINT test_reject CHECK (action <> 'user.branches') NOT VALID");
    await change(root,admin,[a],[b],500);
    assert.deepEqual(await scope(admin),[a]);
    process.env.ADMIN_SCOPE_ENFORCED = "false";
    assert.equal((await request(root,"branches")).adminScopeEnforced,false);
    assert.ok((await scope(admin)).includes(b));
    assert.deepEqual(await scope(head),[b]);
  } finally {
    server?.close();
    await pool.end();
    await db.query("DROP SCHEMA "+schema+" CASCADE");
    await db.end();
  }
});
