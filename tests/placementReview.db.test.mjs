import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../scripts/k6/fixture.mjs';
import { rules } from '../server/lib/integrity.mjs';
import { matchesAudienceBranch } from '../server/lib/documentTargeting.mjs';

test('QA placement and handover contracts',{skip:!process.env.TEST_DATABASE_URL?.includes('127.0.0.1')},async t=>{
 await fixture(async({pool,teams,call})=>{
  const [a,b]=teams;
  const {setSwitch}=await import('../server/lib/switches.mjs');
  const query=(text,args)=>pool.query(text,args);
  const row=async id=>(await query('SELECT data,branch_id FROM app_records WHERE id=$1',[id])).rows[0];
  async function send(token,path,body,method='POST'){
   const r=await call(token,'/api/'+path,method,body);
   assert.equal(r.status,200,path+' '+r.text.slice(0,120));
   return JSON.parse(r.text);
  }
  const boss=a.tokens.super_admin;
  const move=(id,branch)=>send(boss,'leads/'+id+'/branch',{branchId:branch,reason_code:'other',note:'QA route, a note that is long enough'});
  for(const [i,team] of teams.entries()){
   await t.test('QA audience lifecycle '+i,async()=>{
    const token=team.tokens.admin, name='QA lifecycle '+i;
    await send(token,'document-setup',{document_type:name,all_students:true,all_countries:true});
    const id=(await query("SELECT id FROM app_records WHERE table_name='document_checklists' AND data->>'document_type'=$1",[name])).rows[0].id;
    const patch=(who,is_active)=>send(who,'document-setup/'+id,{is_active},'PATCH');
    const check=async global=>{
     const item=(await row(id)).data;
     for(const candidate of teams)assert.equal(matchesAudienceBranch(item,candidate.branch),global||team===candidate);
    };
    await check(false);
    await patch(token,false);await patch(boss,true);await check(true);
    await patch(boss,false);await patch(token,true);await check(false);
   });
  }
  for(const same of [true,false])await t.test('QA multiple case links '+same,async()=>{
   const uid=randomUUID(), lead=randomUUID();
   const save=async(kind,data,branch=null)=>(await query('INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,$2,$3,$4) RETURNING branch_id',[randomUUID(),kind,data,branch])).rows[0].branch_id;
   await query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'student_leads',$2,$3)",[lead,{user_id:uid},a.branch]);
   await save('student_leads',{user_id:uid},same?a.branch:b.branch);
   assert.equal(await save('applications',{user_id:uid}),same?a.branch:null);
   assert.equal(await save('notifications',{user_id:uid},b.branch),same?a.branch:b.branch);
   assert.equal(await save('notifications',{lead_id:lead,user_id:uid},b.branch),a.branch);
   if(!same)assert.ok(Number((await query(rules.ambiguous_branch)).rows[0].count)>0);
  });
  for(const same of [true,false])await t.test('QA legacy case links '+same,async()=>{
   const uid=randomUUID();
   for(const branch of [a.branch,same?a.branch:b.branch])
     await query("INSERT INTO student_leads(user_id,email,branch_id) VALUES($1,$2,$3)",[uid,'QA'+randomUUID()+'@example.test',branch]);
   const result=await query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'notifications',$2,$3) RETURNING branch_id",[randomUUID(),{user_id:uid},b.branch]);
   assert.equal(result.rows[0].branch_id,same?a.branch:b.branch);
  });
  await t.test('QA first placement and immediate assignment',async()=>{
   await setSwitch(pool,'transfer_needs_approval',false);
   try{
    await query('INSERT INTO user_branches(user_id,branch_id) VALUES($1,$2)',[a.admin,b.branch]);
    for(const source of [null,a.branch]){
     const id=randomUUID();
     await query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'student_leads',$2,$3)",[id,{first_name:'QA route',entity_type:'lead',branch_source:'default'},source]);
     if(source)await send(a.tokens.admin,'leads/'+id+'/branch',{branchId:b.branch,reason_code:'other',note:'QA initial route, a note that is long enough'});
     else await move(id,b.branch);
     assert.equal((await row(id)).branch_id,b.branch);
     await send(boss,'leads/'+id,{assigned_telecaller_id:b.telecaller},'PATCH');
     assert.equal((await row(id)).data.assigned_telecaller_id,b.telecaller);
     assert.equal((await query("SELECT id FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'lead_id'=$2",[b.branch_head,id])).rowCount,1);
    }
   }finally{await setSwitch(pool,'transfer_needs_approval',true)}
  });
  await t.test('QA owner decision with receiving head',async()=>{
   const result=await move(b.studentLead,a.branch);
   assert.equal((await row(result.requestId)).data.status,'accepted');
   const alerts=await query("SELECT data FROM app_records WHERE table_name='notifications' AND data->>'transfer_id'=$1",[result.requestId]);
   for(const id of [a.branch_head,b.student])assert.equal(alerts.rows.filter(r=>r.data.user_id===id&&!r.data.is_read).length,1);
  });
  await query("UPDATE user_roles SET is_active=false WHERE user_id=ANY($1)",[[b.super_admin,b.branch_head]]);
  assert.equal((await query("SELECT 1 FROM user_roles WHERE role='super_admin' AND is_active")).rowCount,1);
  async function accepted(r,id){
   const request=(await row(r.requestId)).data;
   assert.equal(request.status,'accepted');
   assert.equal(request.decided_by,a.super_admin);
   for(const action of ['transfer.request','transfer.decision'])
     assert.equal((await query("SELECT 1 FROM audit_log WHERE action=$1 AND entity_id=$2",[action,r.requestId])).rowCount,1);
   assert.equal((await row(id)).branch_id,b.branch);
   assert.equal((await query("SELECT id FROM app_records WHERE table_name='notifications' AND data->>'transfer_id'=$1 AND data->>'title'='Transfer needs your approval'",[r.requestId])).rowCount,0);
  }
  await t.test('QA one owner without destination reviewer',async()=>{
   const result=await move(a.studentLead,b.branch);
   await accepted(result,a.studentLead);
   assert.equal((await query("SELECT id FROM app_records WHERE table_name='notifications' AND data->>'user_id'=$1 AND data->>'transfer_id'=$2",[a.student,result.requestId])).rowCount,1);
  });
  await t.test('QA owner transfers work',async()=>{
   const r=await send(boss,'transfer-requests',{kind:'telecalling',leadIds:[a.lead],fromId:a.telecaller,toUserId:b.telecaller,destination:b.branch,reason_code:'other',note:'QA handover, a note that is long enough'});
   await accepted(r,a.lead);
   assert.equal((await row(a.lead)).data.assigned_telecaller_id,b.telecaller);
  });
 });
});
