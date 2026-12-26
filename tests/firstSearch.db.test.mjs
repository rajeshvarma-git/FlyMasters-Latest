import test from "node:test";
import assert from "node:assert/strict";
import {setImmediate as tick} from "node:timers/promises";
import {fixture} from "../scripts/k6/fixture.mjs";
import * as search from "../server/lib/catalog/publicSearch.mjs";

test("an import refresh keeps the previous index readable until the replacement succeeds", async () => {
  let release;
  let gate;
  const pool = {async query(sql) {
    if (gate) await gate;
    return {rows: sql.includes("SELECT max(id)") ? [{id:null}] : []};
  }};
  const old = await search.catalogueIndex(pool);
  gate = new Promise(resolve => { release = resolve; });
  const refresh = search.catalogueIndex(pool, {fresh:true});
  try {
    assert.equal(await Promise.race([search.catalogueIndex(pool), tick("blocked")]), old);
  } finally { release(); }
  const published = await refresh;
  assert.notEqual(published, old);
  pool.query = async () => { throw Error("offline"); };
  await assert.rejects(search.catalogueIndex(pool, {fresh:true}), /offline/);
  assert.equal(await search.catalogueIndex(pool), published);
});

test("background startup shares the first build and retries after failure", async () => {
  let builds = 0;
  const pool = {async query(sql) {
    if (sql.includes("AS programs") && ++builds === 1) throw Error("offline");
    return {rows: sql.includes("SELECT max(id)") ? [{id:null}] : []};
  }};
  const failures = [];
  await search.prepareCatalogue(pool, err => failures.push(err));
  assert.equal(failures.length, 1);
  const warm = search.prepareCatalogue(pool);
  const result = await search.publicUniversities(pool, search.readFilters());
  await warm;
  assert.equal(result.total, 0);
  assert.equal(builds, 2);
});

test("each counselor sees their own inbox with bounded owner lookups", async () => fixture(async ({teams,pool,call}) => {
  const query = pool.query.bind(pool);
  for (const team of teams) {
    const insert = (table, id, data) => query(
      "INSERT INTO app_records(table_name,id,data,branch_id) VALUES($1,$2,$3,$4)",
      [table,id,{...data,id},team.branch]);
    await insert("profiles", "QA-profile-"+team.code, {user_id:team.counselor,full_name:"QA "+team.code});
    const thread = "QA-thread-"+team.code;
    await insert("case_conversations", thread, {student_user_id:team.student,lead_id:team.studentLead});
    await insert("case_messages", "QA-message-"+team.code, {conversation_id:thread,
      sender_role:"student",body:"QA message "+team.code,created_at:"2026-01-01T00:00:00Z"});
  }
  let reads = 0;
  pool.query = (...args) => { reads++; return query(...args); };
  for (const team of teams) {
    reads = 0;
    const response = await call(team.tokens.counselor, "/api/case/inbox");
    assert.equal(response.status, 200);
    const rows = JSON.parse(response.text).conversations;
    assert.deepEqual(rows.map(row => row.lead_id), [team.studentLead]);
    assert.equal(rows[0].owner.id, team.counselor);
    assert.equal(rows[0].owner.name, "QA "+team.code);
    assert.equal(rows[0].last_message.body, "QA message "+team.code);
    assert.equal(rows[0].unread, 1);
    assert.ok(reads <= 9, "inbox made " + reads + " database calls");
  }
}));
