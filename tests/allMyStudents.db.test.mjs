// BUG-96: a document a counselor asks of "All my students" reaches every one of them, and nobody else.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixture} from "../scripts/k6/fixture.mjs";

test("all my students, all countries: each student of that counselor is asked, in two branches",{skip:!process.env.TEST_DATABASE_URL?.includes("127.0.0.1")},()=>fixture(async({teams,pool,call})=>{
  const countries=["Canada","New Zealand"];
  for(const [i,team] of teams.entries())
    await pool.query("UPDATE app_records SET data=data||$2 WHERE id=$1",[team.studentLead,{preferred_countries:[countries[i]]}]);
  const lists=async team=>{
    const reply=await call(team.tokens.student,"/api/student/checklists");
    assert.equal(reply.status,200,reply.text.slice(0,200));
    return JSON.parse(reply.text).checklists.flatMap(list=>list.items.map(item=>item.document_type));
  };
  for(const [i,team] of teams.entries()){
    const name="QA all mine "+i;
    const saved=await call(team.tokens.counselor,"/api/counselor/document-setup","POST",{document_type:name,all_countries:true,all_students:true});
    assert.equal(saved.status,200,saved.text.slice(0,200));
    for(const other of teams) assert.equal((await lists(other)).includes(name),other===team,name);
  }
  // A country chosen by hand still waits for "Enable documents" on each student, and the form says so.
  const [team]=teams;
  const limited=await call(team.tokens.counselor,"/api/counselor/document-setup","POST",{document_type:"QA Canada only",countries:["Canada"],all_students:true});
  assert.equal(limited.status,200,limited.text.slice(0,200));
  assert.ok(!(await lists(team)).includes("QA Canada only"));
  assert.match(readFileSync(new URL("../src/shared/components/DocumentSetup.tsx",import.meta.url),"utf8"),/after country documents are enabled/);
}));
