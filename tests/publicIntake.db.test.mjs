import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/k6/fixture.mjs';

test('QA public intake and portal continuity',{skip:!process.env.TEST_DATABASE_URL?.includes('127.0.0.1')},async t=>{
 await fixture(async({pool,teams,base,call})=>{
  const {issueRefreshToken}=await import('../server/lib/refreshTokens.mjs');
  for(const [i,team] of teams.entries()){
   await t.test('QA staff reload '+team.code,async()=>{
    for(const role of ['admin','super_admin','branch_head','telecaller','counselor','accountant','partner']){
     const session=await issueRefreshToken(pool,{userId:team[role]});
     const body={refreshToken:session.token,retryId:randomUUID().replaceAll('-','')};
     const refresh=()=>call('','/api/auth/refresh','POST',body);
     const [a,b]=await Promise.all([refresh(),refresh()]);
     assert.equal(a.status,200,role);
     assert.equal(b.status,200,role);
     assert.equal(JSON.parse(a.text).refreshToken,JSON.parse(b.text).refreshToken);
     assert.equal(JSON.parse(b.text).user.role,role);
    }
   });
   await t.test('QA contact routing '+team.code,async()=>{
    await pool.query("UPDATE branches SET is_head_office=false WHERE is_head_office");
    await pool.query("UPDATE branches SET is_head_office=true WHERE id=$1",[team.branch]);
    const input={name:'QA visitor',phone:'991100223'+i,email:'qa-visitor'+i+'@example.test',country:'UK',level:'Masters',message:'QA contact'};
    const send=()=>fetch(base+'/api/public/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    for(const result of await Promise.all([send(),send()])){
     assert.equal(result.status,200);assert.deepEqual(await result.json(),{ok:true});
    }
    const {rows}=await pool.query("SELECT id,branch_id FROM app_records WHERE table_name='student_leads' AND data->>'email'=$1",[input.email]);
    assert.equal(rows.length,1);
    assert.equal(rows[0].branch_id,team.branch);
    for(const viewer of teams){
     const screen=await call(viewer.tokens.admin,'/api/branch-routing');
     assert.equal(JSON.parse(screen.text).records.some(r=>r.id===rows[0].id),viewer===team);
    }
   });
  }
  const empty=()=>call('','/api/public/contact','POST',{});
  assert.equal((await empty()).status,400);
  assert.equal((await empty()).status,429);
 });
});
