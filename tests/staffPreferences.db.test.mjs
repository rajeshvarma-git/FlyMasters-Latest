import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { rankFavorites } from "../server/lib/studentRanking.mjs";

const url = process.env.TEST_DATABASE_URL;
test("ranked choices follow branch, ownership, conversion and explicit counselor handoff", {skip: !url}, async () => {
  const schema = "ranking_test_" + process.pid;
  const admin = new pg.Client({connectionString:url});
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  process.env.ADMIN_SCOPE_ENFORCED = "true";
  const { pool, withTransaction } = await import("../server/lib/db.mjs");
  try {
    const { migrate } = await import("../server/lib/migrate.mjs");
    await migrate();
    const { default: router } = await import("../server/routes/cases.mjs");
    const route = router.stack.find(l => l.route?.path === "/api/case/lead/:leadId/preferences").route;
    const branch = (await pool.query("INSERT INTO branches(name,code) VALUES ('Test','PREF') RETURNING id")).rows[0].id;
    async function get(role, id, branchId=branch, path=route.path) {
      const req = {params:{leadId:"lead"},user:{role,id,branch_ids:[branchId]}};
      const res = {code:200,status(code){this.code=code;return this},set(){},json(body){this.body=body}};
      // Exercise every handler after authentication, including role and branch middleware.
      for (const layer of router.stack.find(l => l.route?.path === path).route.stack.slice(1)) {
        let next = false;
        await layer.handle(req, res, () => { next = true; });
        if (!next) break;
      }
      assert.ok(res.body);
      return res;
    }
    const add = (id,table,data) => pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES ($1,$2,$3,$4)",[id,table,data,branch]);
    await add("lead","student_leads",{user_id:"s",assigned_telecaller_id:"caller"});
    for (const id of ["a","b","c"]) {
      await add(id,"universities",{name:id.toUpperCase()});
      await add("fav-"+id,"user_favorites",{user_id:id==="c"?"other":"s",university_id:id});
    }
    for (const role of ["telecaller", "counselor"]) {
      assert.equal((await get(role, "caller", branch, "/api/case/inbox")).body.conversations.length, 1);
      assert.equal((await get(role, "caller", "outside", "/api/case/inbox")).body.conversations.length, 0);
      assert.equal((await get(role, "caller", "outside", "/api/case/lead/:leadId")).code, 404);
    }
    assert.equal((await get("student","s")).code,403);
    assert.equal((await get("admin","manager","outside")).code,404);
    assert.equal((await get("telecaller","caller","outside")).code,404);
    assert.equal((await get("telecaller","someone")).code,404);
    assert.equal((await get("counselor","later")).code,404);
    assert.equal((await get("telecaller","caller")).body.choices[0].name,"A");
    assert.equal(await withTransaction(client=>rankFavorites(client,"s",["a","b"],["b","a"])),true);
    const expected = [{rank:1,name:"B"},{rank:2,name:"A"}];
    for(const role of ["admin","branch_head","telecaller","counselor"]) {
      assert.deepEqual((await get(role,"caller")).body.choices,expected);
    }
    await pool.query(`UPDATE app_records SET data=data || '{"entity_type":"student","assigned_counselor_id":"later"}'::jsonb WHERE id='lead'`);
    assert.equal((await get("telecaller","caller")).code,404);
    assert.equal((await get("counselor","caller")).code,404);
    for (const role of ["telecaller", "counselor"]) {
      assert.equal((await get(role, "caller", branch, "/api/case/inbox")).body.conversations.length, 0);
      assert.equal((await get(role, "caller", branch, "/api/case/lead/:leadId")).code, 404);
    }
    assert.equal((await get("counselor","later",branch,"/api/case/inbox")).body.conversations.length, 1);
    assert.deepEqual((await get("counselor","later")).body.choices,expected);
    assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name IN ('applications','university_shortlists','case_conversations')")).rowCount,0);
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  }
});
