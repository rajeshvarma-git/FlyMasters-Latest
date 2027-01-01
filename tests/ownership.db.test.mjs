import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/k6/fixture.mjs';

test('QA branch and time contracts',{skip:!process.env.TEST_DATABASE_URL?.includes('127.0.0.1')},async t=>{
 process.env.COUNSELOR_HR_ENABLED='true';
 await fixture(async({teams,pool,call})=>{
  const {jsonUpsert,jsonTable}=await import('../server/lib/db.mjs');
  const {readAppState}=await import('../server/student/postgres.ts');
  const request=async(team,path,body,role='branch_head',status=200)=>{
    const r=await call(team.tokens[role],'/api/'+path,body?'POST':'GET',body);
    assert.equal(r.status,status,path+' '+r.text.slice(0,90));
    return JSON.parse(r.text);
  };
  await t.test('legacy preview lists identifiers without changing records',async()=>{
    const {preview}=await import('../scripts/branch-work-preview.mjs');
    const db=await pool.connect();
    try{
      await db.query("INSERT INTO counselor_leave_requests(counselor_id) VALUES ('QA preview')");
      // Legacy rows predate the write guard. Seed only the fixture schema.
      await db.query('ALTER TABLE app_records DISABLE TRIGGER fm_assign_work');
      try{
        for(const [i,team] of teams.entries()){
          await db.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'notifications',$2,$3)",
            ['QA-old-'+i,{user_id:team.student},teams[1-i].branch]);
        }
      }finally{await db.query('ALTER TABLE app_records ENABLE TRIGGER fm_assign_work')}
      const before=await preview(db);
      assert.equal(before.counts.notifications,2);
      for(const [i,team] of teams.entries()){
        assert.equal(before.rows.find(r=>r.id==='QA-old-'+i).suggested,team.branch);
      }
      assert.equal(before.counts.leave,1);
      assert.deepEqual(await preview(db),before);
      console.log('QA preview',before.total,before.counts);
    }finally{db.release()}
  });
  for(const [i,a] of teams.entries()){
   const b=teams[1-i];
   const id='QA-'+i;
   await t.test('student ownership '+i,async()=>{
    for(const table of ['applications','university_shortlists','notifications','whatsapp_conversations','document_requests']){
     const key=id+table;
     await jsonUpsert(table,{id:key,user_id:a.student});
     await jsonUpsert(table,{id:key,branch_id:b.branch});
     for(const team of [a,b]){
       const rows=await jsonTable(table,{scope:{branchIds:[team.branch]}});
       assert.equal(rows.some(r=>r.id===key),team===a,table);
     }
    }
   });
   await t.test('linked SQL and thread records '+i,async()=>{
    const {rows:[short]}=await pool.query("INSERT INTO university_shortlists(student_id,branch_id) VALUES($1,$2) RETURNING id,branch_id",[a.student,b.branch]);
    assert.equal(short.branch_id,a.branch);
    await jsonUpsert('whatsapp_messages',{id:id+'msg',conversation_id:id+'whatsapp_conversations'});
    assert.equal((await pool.query("SELECT branch_id FROM app_records WHERE id=$1",[id+'msg'])).rows[0].branch_id,a.branch);
   });
   await t.test('staff records '+i,async()=>{
    await request(a,'counselor/attendance',{date:'2026-12-10',clock_in:'09:00'},'counselor');
    const own=await request(a,'state');
    assert.ok(own.attendance.some(r=>r.counselor_id===a.counselor));
    assert.ok(!(await request(b,'state')).attendance.some(r=>r.id===own.attendance[0].id));
   });
   await t.test('stored dates '+i,async()=>{
    await pool.query("INSERT INTO app_records(id,table_name,data,branch_id,created_at) VALUES ($1,'notifications',$2,$3,'2021-01-01Z')",[id,{user_id:a.student},a.branch]);
    for(let n=0;n<3;n++){
      const row=(await readAppState({table:'notifications'})).tables.notifications.find(r=>r.id===id);
      assert.equal(row.created_at,'2021-01-01T00:00:00.000Z');
      assert.equal(row.branch_id,a.branch);
    }
   });
   await t.test('leave routing '+i,async()=>{
    await request(a,'counselor/leave',{leave_type:'casual',start_date:'2027-02-01',end_date:'2027-02-01',reason:id,total_days:1},'counselor');
    for(const team of [a,b])assert.equal((await request(team,'state')).leave.some(r=>r.reason===id),team===a);
   });
   await t.test('setup audience '+i,async()=>{
    const {documentAppliesToStudent,studentForTargeting}=await import('../server/lib/documentTargeting.mjs');
    await request(a,'document-setup',{document_type:id,all_countries:true,all_students:true});
    const item=(await jsonTable('document_checklists')).find(r=>r.document_type===id);
    assert.ok(item);
    const router=(await import('../server/routes/config.mjs')).default;
    const handler=router.stack.find(l=>l.route?.path==='/api/student/checklists').route.stack.at(-1).handle;
    for(const team of [a,b]){
      const res={status(n){this.code=n;return this},json(body){this.body=body}};
      await handler({user:{role:'student',id:team.student}},res);
      assert.equal(res.body.checklists.some(list=>list.items.some(doc=>doc.document_type===id)),team===a);
    }
    for(const team of [a,b])assert.equal(documentAppliesToStudent(item,studentForTargeting({id:team.studentLead,branch_id:team.branch})),team===a);
   });
  }
  for(const [i,a] of teams.entries()){
   const b=teams[1-i];
   await t.test('pending, declined, competing decisions and handover '+i,async()=>{
    const path='leads/'+a.studentLead+'/branch';
    await pool.query("INSERT INTO user_branches(user_id,branch_id) VALUES($1,$2)",[a.admin,b.branch]);
    const ask=()=>request(a,path,{branchId:b.branch,reason_code:'other',note:'QA move to the other branch now'},'admin');
    const decide=id=>'super/transfer-requests/'+id+'/decide';
    const branch=async()=> (await pool.query('SELECT branch_id FROM app_records WHERE id=$1',[a.studentLead])).rows[0].branch_id;
    await pool.query('INSERT INTO private_conversations(counselor_id,student_id) VALUES (gen_random_uuid(),$1)',[a.student]);
    const first=await ask();
    for(const team of [a,b]) assert.equal((await request(team,'super/transfer-requests')).items.find(r=>r.id===first.requestId).can,team===b?'decide':null,'both branches see it, the receiving one decides');
    assert.equal(await branch(),a.branch);
    await request(a,decide(first.requestId),{accept:true,reason_code:'have_time',note:'QA yes, we have place for one'},'branch_head',403);
    await request(b,decide(first.requestId),{accept:false,reason_code:'no_time',note:'QA no, there is no place just now'});
    assert.equal(await branch(),a.branch);
    const {requestId}=await ask();
    const results=await Promise.all([b.tokens.branch_head,b.tokens.super_admin].map(token=>call(token,'/api/'+decide(requestId),'POST',{accept:true,reason_code:'have_time',note:'QA yes, we have place for one'})));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    assert.equal(await branch(),b.branch);
    assert.ok((await request(b,'super/transfer-requests?status=all')).items.some(r=>r.id===requestId&&r.status==='accepted'));
    assert.equal((await pool.query('SELECT counselor_id FROM private_conversations WHERE student_id=$1',[a.student])).rows[0].counselor_id,null);
    const notices=await jsonTable('notifications');
    assert.equal(notices.find(r=>r.id==='QA-old-'+i).branch_id,b.branch);
    assert.equal((await pool.query('SELECT branch_id FROM university_shortlists WHERE student_id=$1',[a.student])).rows[0].branch_id,b.branch);
    assert.equal((await pool.query('SELECT branch_id FROM app_records WHERE id=$1',['QA-'+i+'msg'])).rows[0].branch_id,b.branch);
    assert.equal(notices.filter(n=>n.user_id===a.student&&n.transfer_id===requestId&&!n.is_read).length,1);
    assert.ok(!notices.some(n=>n.user_id===a.super_admin&&n.transfer_id===requestId),'Super Admin reads the daily list');
    for(const team of [a,b]){
      assert.equal((await request(team,'state')).leads.some(r=>r.id===a.studentLead),team===b);
      for(const table of ['applications','university_shortlists','notifications','whatsapp_conversations','document_requests'])
        assert.equal((await jsonTable(table,{scope:{branchIds:[team.branch]}})).some(r=>r.id==='QA-'+i+table),team===b,table);
    }
   });
  }
 });
});
