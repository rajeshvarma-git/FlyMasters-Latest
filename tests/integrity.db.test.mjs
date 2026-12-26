import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {once} from 'node:events';
import {integrityCheck,rules} from '../server/lib/integrity.mjs';
const url=process.env.TEST_DATABASE_URL;
test('122 two non-office branches, counts rise once and failed checks report once',{skip:!url||new URL(url).hostname!=='127.0.0.1'},async t=>{
 const schema='qa_monitor_'+process.pid;
 const admin=new pg.Client({connectionString:url});
 await admin.connect();
 await admin.query('CREATE SCHEMA '+schema);
 process.env.DATABASE_URL=url+'?options=-c%20search_path%3D'+schema;
 const {pool,jsonUpsert}=await import('../server/lib/db.mjs');
 try{
  await (await import('../server/lib/migrate.mjs')).migrate();
  const events=[];
  const check=integrityCheck(pool,(signal,tags)=>events.push({signal,...tags}));
  await check();
  assert.equal(events.some(e=>e.signal==='job_failed'),false);
  events.length=0;
  const {rows}=await pool.query("INSERT INTO branches(name,code) VALUES ('QA A','QAA'),('QA B','QAB') RETURNING id");
  // Simulate legacy mismatches from before automatic ownership existed.
  await pool.query('ALTER TABLE app_records DISABLE TRIGGER fm_assign_work');
  for(const [i,b] of rows.entries()){
    await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES ($1,'student_leads',$2,$3),($4,'applications',$5,$6)",
      ['QA'+i,{name:'QA',phone:''},b.id,'QAapp'+i,{lead_id:'QA'+i,status:'submitted_to_university'},rows[1-i].id]);
  }
  // A document with no branch is invisible to its Branch Head, so it must be counted.
  const wrong=async()=>Number((await pool.query(rules.work_branch)).rows[0].count), before=await wrong();
  await pool.query("INSERT INTO app_records(id,table_name,data) VALUES ('QAdoc','documents',$1)",[{user_id:'QA0',document_type:'Resume'}]);
  assert.equal(await wrong(),before+1);
  await pool.query("DELETE FROM app_records WHERE id='QAdoc'");
  await pool.query('ALTER TABLE app_records ENABLE TRIGGER fm_assign_work');
  await pool.query(`UPDATE app_records SET data=data||'{"user_id":"QA-linked"}'::jsonb WHERE id IN ('QA0','QA1')`);
  assert.equal(Number((await pool.query(rules.ambiguous_branch)).rows[0].count),1);
  await pool.query(`
    INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,priority)
      VALUES ('QA','QA','QA country','"QA"','qa','qa',1);
    WITH imported AS (
      INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority) VALUES ('QA','QA','QA',1) RETURNING id
    ) INSERT INTO catalog_programs(id,university_id,name,normalized,source_file,source_sheet,source_row,import_id,priority,fingerprint)
      SELECT 'QA','QA','QA','qa','QA','QA',1,id,1,'QA' FROM imported;
    INSERT INTO communication_rules(name,event,is_active) VALUES ('QA','QA',true);
    INSERT INTO counselor_leave_requests(counselor_id) VALUES (gen_random_uuid());
    WITH closed AS (
      INSERT INTO branches(name,code,is_active) VALUES ('QA closed','QAC',false) RETURNING id
    ) INSERT INTO user_roles(user_id,branch_id) SELECT 'QA',id FROM closed;
  `);
  await t.test('legacy message IDs return 404 or edit an owned JSON-only message',async()=>{
    const router=(await import('../server/routes/counselor.mjs')).default;
    const patch=router.stack.find(l=>l.route?.path==='/api/counselor/messages/:id'&&l.route.methods.patch).route.stack.at(-1).handle;
    const edit=async(id,branch=rows[0])=>{
      const res={locals:{},status(n){this.code=n;return this},json(body){this.body=body}};
      await patch({user:{id:'QAstaff'},scope:{branchIds:[branch.id]},params:{id},body:{message:'QA edited'}},res);
      return res;
    };
    for(const id of ['msg-123','12345']){
      const res=await edit(id);
      assert.equal(res.code,404);
      assert.equal(res.body.error,'Message not found.');
    }
    await jsonUpsert('student_leads',{id:'QAstudent',entity_type:'student',assigned_counselor_id:'QAstaff'},{branchId:rows[0].id});
    await jsonUpsert('private_conversations',{id:'QAthread',student_id:'QAstudent'});
    await jsonUpsert('private_messages',{id:'msg-123',conversation_id:'QAthread',sender_id:'QAstaff',message:'QA original'});
    assert.equal((await edit('msg-123',rows[1])).code,403);
    assert.equal((await edit('msg-123')).body.message,'QA edited');
    assert.equal((await pool.query("SELECT data FROM app_records WHERE table_name='private_messages' AND id='msg-123'")).rows[0].data.message,'QA edited');
  });
  await t.test('missing_date uses the persisted timestamp and detects one actual null',async()=>{
    await jsonUpsert('notifications',{id:'QAdate',created_at:new Date().toISOString()});
    const db=await pool.connect();
    try{
      await db.query('BEGIN');
      assert.equal((await db.query(rules.missing_date)).rows[0].count,'0');
      await db.query('ALTER TABLE app_records ALTER COLUMN created_at DROP NOT NULL');
      await db.query("UPDATE app_records SET created_at=NULL WHERE id='QAdate'");
      assert.equal((await db.query(rules.missing_date)).rows[0].count,'1');
    }finally{await db.query('ROLLBACK');db.release()}
  });
  await check();await check();
  assert.deepEqual(events.map(e=>e.rule).sort(),Object.keys(rules).filter(r=>r!=='missing_date').sort());
  for(const rule of ['work_branch','lead_contact','application_details']){
    assert.deepEqual(events.filter(e=>e.rule===rule),[{signal:'data_integrity',rule,count:'2'}]);
  }
  assert.ok(!JSON.stringify(events).includes('QA'));
  const core=(await import('../server/routes/core.mjs')).default;
  const state=core.stack.find(l=>l.route?.path==='/api/state').route.stack.at(-1).handle;
  for(const table of ['notifications','private_messages','private_conversations']){
    await pool.query('ALTER TABLE '+table+' RENAME TO qa_unavailable');
    try{
      for(const branch of rows){
      const res={locals:{},status(n){this.code=n;return this},json(b){this.body=b}};
      await state({user:{role:'admin',id:'QA'},scope:{allBranches:false,branchIds:[branch.id]}},res);
      assert.equal(res.code,500);
      assert.equal(res.locals.opsError?.readName,table);
      assert.ok(!JSON.stringify(res.body).includes(table));
      }
    }finally{await pool.query('ALTER TABLE qa_unavailable RENAME TO '+table)}
  }
  for(const [i,branch] of rows.entries()){
    const res={locals:{},status(n){this.code=n;return this},json(b){this.body=b}};
    await state({user:{role:'admin',id:'QA'},scope:{allBranches:false,branchIds:[branch.id]}},res);
    assert.equal(res.code,undefined);
    assert.ok(res.body.leads.some(l=>l.id==='QA'+i));
    assert.ok(!res.body.leads.some(l=>l.id==='QA'+(1-i)));
  }
  const jobs=[];
  await integrityCheck({connect:async()=>{throw Error('QA')}},(...args)=>jobs.push(args))();
  assert.equal(jobs.length,1);
  assert.equal(jobs[0][2].message,'QA');
  await t.test('session and scope failures deny access and report one cause each',async t=>{
    const {session}=await import('../server/lib/auth.mjs');
    const {allow}=await import('../server/lib/scopeGuards.mjs');
    const {JWT_SECRET}=await import('../server/lib/env.mjs');
    const jwt=(await import('jsonwebtoken')).default;
    const {observe}=await import('../server/lib/operations.mjs');
    const app=(await import('express')).default();
    const seen=[];
    app.use(observe({key:'QA',notify:(...args)=>seen.push(args),stats:{add(){}},log:{info(){}}}));
    t.mock.method(pool,'query',async()=>{throw Error('QA lookup failed')});
    app.get('/api/session',session,(_,res)=>res.send('granted'));
    app.get('/api/scope',async(_,res)=>{
      if(await allow(res,Promise.reject(Error('QA lookup failed'))))res.send('granted');
    });
    const server=app.listen(0,'127.0.0.1');
    try{
      await once(server,'listening');
      for(const path of ['session','scope']){
        const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{headers:{Authorization:'Bearer '+jwt.sign({id:'QA'},JWT_SECRET)}});
        assert.equal(r.status,500);
        const body=await r.json();
        assert.match(body.error,/Please retry.*FM-/);
        assert.doesNotMatch(JSON.stringify(body),/QA|granted/);
        assert.equal(seen.length,1);
        assert.equal(seen.pop()[3].error?.message,'QA lookup failed');
      }
    }finally{server.close()}
  });
 }finally{await pool.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end()}
});
