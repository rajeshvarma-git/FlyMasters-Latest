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
  await t.test('QA repeat contact keeps one lead and the new note',async()=>{
    const contact=(phone,email,message)=>call('','/api/public/contact','POST',{name:'QA unchanged',phone,email,message});
    const repeat=()=>contact('9911002230','qa-visitor0@example.test','QA next');
    await pool.query("UPDATE app_records SET data=data||$1::jsonb WHERE table_name='student_leads' AND data->>'email'='qa-visitor0@example.test'",[{assigned_telecaller_id:teams[0].telecaller}]);
    assert.equal((await repeat()).status,200);
    assert.equal((await repeat()).status,200);
    const {rows}=await pool.query("SELECT data FROM app_records WHERE table_name='student_leads' AND data->>'email'='qa-visitor0@example.test'");
    assert.equal(rows.length,1);
    assert.equal(rows[0].data.first_name,'QA visitor');
    assert.equal(rows[0].data.enquiries.filter(e=>e.message==='QA next'&&e.created_at).length,1);
    assert.equal((await contact('9911002230','qa-visitor1@example.test','QA review')).status,200);
    assert.equal((await pool.query("SELECT id FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'message' LIKE '%QA next%'",[teams[0].telecaller])).rowCount,1);
    const queue=JSON.parse((await call(teams[1].tokens.admin,'/api/branch-routing')).text);
    assert.ok(queue.records.some(r=>r.review_only && r.enquiries[0].message==='QA review'));
    assert.equal((await contact('9911002230','qa-visitor0@example.test','QA limit')).status,429);
    assert.equal((await contact('9911002240','qa-other@example.test','QA shared IP')).status,200);
  });
  for(let i=0;i<6;i++) {
    const res=await call('','/api/public/contact','POST',{name:'QA repeat',phone:'991100225'+i,email:'qa-repeat@example.test',message:'QA note '+i});
    assert.equal(res.status,i===5?429:200);
  }
  const screen=JSON.parse((await call(teams[1].tokens.admin,'/api/branch-routing')).text);
  assert.ok(screen.records.some(r=>r.enquiries?.some(e=>e.message==='QA note 4')));
  for(const [index,team] of teams.entries()){
    await t.test("QA close contact reviews "+team.code,async()=>{
      const other=teams[1-index];
      await pool.query("UPDATE branches SET is_head_office=false");
      await pool.query("UPDATE branches SET is_head_office=true WHERE id=$1",[team.branch]);
      const {rows:[target]}=await pool.query("UPDATE app_records SET data=data||$1::jsonb WHERE table_name='student_leads' AND data->>'email'=$2 RETURNING id",[{assigned_telecaller_id:team.telecaller},'qa-visitor'+index+'@example.test']);
      const queue=async token=>JSON.parse((await call(token,'/api/branch-routing')).text).records;
      for(const action of ['link','dismiss']){
        const id=randomUUID(),message='QA '+id;
        await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'contact_reviews',$2,$3)",[id,{name:'QA visitor',phone:'+91991100223'+index,email:'qa-visitor'+(1-index)+'@example.test',message},team.branch]);
        const review=(await queue(team.tokens.admin)).find(r=>r.id===id);
        assert.deepEqual(review.matches.map(m=>m.id),[target.id]);
        const all=(await queue(team.tokens.super_admin)).find(r=>r.id===id);
        assert.equal(all.matches.length,2);
        const close=(token,body)=>call(token,'/api/contact-reviews/'+id,'POST',body);
        const body={action,leadId:target.id,reason:'QA duplicate'};
        assert.equal((await close(other.tokens.admin,body)).status,403);
        assert.equal((await close(team.tokens.admin,{action:'link',leadId:all.matches.find(m=>m.id!==target.id).id})).status,403);
        assert.equal((await close(team.tokens.admin,{action:'dismiss'})).status,400);
        const results=await Promise.all([close(team.tokens.admin,body),close(team.tokens.admin,body)]);
        assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
        assert.ok(!(await queue(team.tokens.admin)).some(r=>r.id===id));
        const {rows:[closed]}=await pool.query("SELECT data FROM app_records WHERE table_name='contact_reviews' AND id=$1",[id]);
        assert.equal(closed.data.closed_by,team.admin);
        assert.equal(closed.data.action,action);
        if(action==='dismiss')assert.equal(closed.data.reason,body.reason);
        else assert.equal(closed.data.linked_id,target.id);
        assert.equal((await pool.query("SELECT 1 FROM audit_log WHERE entity_id=$1 AND actor_id=$2",[id,team.admin])).rowCount,1);
        assert.equal((await pool.query("SELECT 1 FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'message' LIKE $2",[team.telecaller,'%'+message])).rowCount,action==='link'?1:0);
        const lead=(await pool.query("SELECT data FROM app_records WHERE id=$1",[target.id])).rows[0];
        assert.equal(lead.data.enquiries.filter(e=>e.message===message).length,action==='link'?1:0);
      }
    });
  }
  const empty=()=>call('','/api/public/contact','POST',{});
  for(let i=0;i<15;i++)assert.equal((await empty()).status,400);
  assert.equal((await empty()).status,429);
 });
});
