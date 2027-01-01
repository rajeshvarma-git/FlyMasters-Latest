import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL;
test("staff alert ownership, read, snooze, conversion and later counselor assignment", { skip: !url }, async () => {
  const schema = "alert_test_" + process.pid;
  const admin = new pg.Client({connectionString: url});
  await admin.connect();
  await admin.query("CREATE SCHEMA " + schema);
  process.env.DATABASE_URL = url + (url.includes("?") ? "&" : "?") + "options=-c%20search_path%3D" + schema;
  const {pool,withTransaction} = await import("../server/lib/db.mjs");
  try {
    const {migrate} = await import("../server/lib/migrate.mjs");
    await migrate();
    const {default:router} = await import("../server/routes/config.mjs");
    const {convertOwnedLead} = await import("../server/lib/studentConversion.mjs");
    async function call(path,user,id) {
      const handler = router.stack.find(l => l.route?.path === "/api/alerts/"+path).route.stack.at(-1).handle;
      const res = { code:200, status(code){this.code=code;return this}, json(body){this.body=body} };
      await handler({user:{id:user},params:{id},body:{minutes:15},query:{}},res);
      return res;
    }
    const add = async (user,type) => (await pool.query(
      "INSERT INTO alert_queue(user_id,entity_type,entity_id,alert_type,title) VALUES ($1,'student_leads','lead-a',$2,'test') RETURNING id",
      [user,type])).rows[0].id;
    const feed = async user => (await call("feed",user)).body.alerts.map(row=>row.id);
    const id = await add("caller","lead_assigned");
    assert.equal((await call(":id/read","other",id)).code,404);
    assert.equal((await call(":id/snooze","other",id)).code,404);
    assert.deepEqual(await feed("caller"),[id]);
    assert.equal((await call(":id/snooze","caller",id)).code,200);
    assert.deepEqual(await feed("caller"),[]);
    await pool.query("UPDATE alert_queue SET snoozed_to=now()-interval '1 minute'");
    assert.deepEqual(await feed("caller"),[id]);
    await call(":id/read","caller",id);
    assert.deepEqual(await feed("caller"),[]);
    assert.equal((await call(":id/snooze","caller",id)).code,409);
    const stale = await add("caller","hot_lead_update");
    await call(":id/snooze","caller",stale);
    const unrelated = await add("caller","document_rejected");
    const {rows:[{branch_id}]}=await pool.query("SELECT id AS branch_id FROM branches WHERE code='HO'");
    const lead = {id:"lead-a",branch_id,assigned_telecaller_id:"caller",phone:"9876543210",preferences:{target_degree:"Masters"}, preferred_countries:["UK"],email:"qa@example.test",field_of_interest:"Math"};
    await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES ('lead-a','student_leads',$1,$2)",[lead,branch_id]);
    const {refreshReminders} = await import("../server/lib/alerts.mjs");
    const refresh = () => refreshReminders({id:"caller",role:"telecaller"},{allBranches:true,branchIds:[]},["caller"]);
    await pool.query("UPDATE app_records SET created_at=now()-interval '3 hours' WHERE id='lead-a'");
    await Promise.all([refresh(),refresh()]);
    assert.equal((await feed("caller")).length,2);
    const hot = await add("caller","lead_assigned");
    await pool.query("UPDATE alert_queue SET title='New lead assigned: QA', body='Marked hot — call today.' WHERE id=$1",[hot]);
    await pool.query("UPDATE app_records SET data=data||'{\"lead_status\":\"hot\"}'::jsonb WHERE id='lead-a'");
    assert.ok((await feed("caller")).includes(hot));
    await pool.query("UPDATE app_records SET data=data||'{\"lead_status\":\"cold\"}'::jsonb WHERE id='lead-a'");
    assert.ok(!(await feed("caller")).includes(hot));
    const convert = () => withTransaction(client=>convertOwnedLead(client,lead));
    assert.equal((await convert()).updated.entity_type,"student");
    await refresh();
    await pool.query("UPDATE alert_queue SET snoozed_to=NULL");
    assert.deepEqual(await feed("caller"),[unrelated]);
    const obsolete = await add("caller","lead_assigned");
    await pool.query("UPDATE alert_queue SET title='New lead assigned: QA' WHERE id=$1",[obsolete]);
    assert.deepEqual(await feed("caller"),[unrelated]);
    await pool.query(`UPDATE app_records SET data=data||'{"assigned_counselor_id":"advisor","user_id":"student"}'::jsonb WHERE id='lead-a'`);
    await pool.query(`INSERT INTO app_records(id,table_name,data,updated_at) VALUES
      ('doc','documents','{"user_id":"student","status":"uploaded","file_path":"proof"}',now()-interval '25 hours'),
      ('choice','university_shortlists','{"student_id":"student","student_consent":false}',now()-interval '25 hours'),
      ('recent','university_shortlists','{"student_id":"student"}',now()-interval '23 hours')`);
    const check = () => refreshReminders({id:"advisor",role:"counselor"},{allBranches:true,branchIds:[]},["advisor"]);
    await Promise.all([check(),check()]);
    assert.equal((await feed("advisor")).length,2);
    await pool.query(`UPDATE app_records SET data=data||'{"student_consent":true,"status":"approved"}'::jsonb WHERE id IN ('choice','doc')`);
    await check();
    assert.deepEqual(await feed("advisor"),[]);
    const later = await add("counselor","lead_assigned");
    assert.equal((await convert()).already,true);
    assert.deepEqual(await feed("counselor"),[later]);
  } finally {
    await pool.end();
    await admin.query("DROP SCHEMA "+schema+" CASCADE");
    await admin.end();
  }
});
