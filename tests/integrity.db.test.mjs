import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {integrityCheck,rules} from '../server/lib/integrity.mjs';
const url=process.env.TEST_DATABASE_URL;
test('122 two non-office branches, counts rise once and failed checks report once',{skip:!url||new URL(url).hostname!=='127.0.0.1'},async()=>{
 const schema='qa_monitor_'+process.pid;
 const admin=new pg.Client({connectionString:url});
 await admin.connect();
 await admin.query('CREATE SCHEMA '+schema);
 process.env.DATABASE_URL=url+'?options=-c%20search_path%3D'+schema;
 const {pool}=await import('../server/lib/db.mjs');
 try{
  await (await import('../server/lib/migrate.mjs')).migrate();
  const events=[];
  const check=integrityCheck(pool,(signal,tags)=>events.push({signal,...tags}));
  await check();
  assert.equal(events.some(e=>e.signal==='job_failed'),false);
  events.length=0;
  const {rows}=await pool.query("INSERT INTO branches(name,code) VALUES ('QA A','QAA'),('QA B','QAB') RETURNING id");
  for(const [i,b] of rows.entries()){
    await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES ($1,'student_leads',$2,$3),($4,'applications',$5,$6)",
      ['QA'+i,{name:'QA',phone:''},b.id,'QAapp'+i,{lead_id:'QA'+i,status:'submitted_to_university'},rows[1-i].id]);
  }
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
  await check();await check();
  assert.deepEqual(events.map(e=>e.rule).sort(),Object.keys(rules).sort());
  for(const rule of ['work_branch','lead_contact','application_details','missing_date']){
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
  assert.deepEqual(jobs,[['job_failed',{job:'integrity'}]]);
 }finally{await pool.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end()}
});
