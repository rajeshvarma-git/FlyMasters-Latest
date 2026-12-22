import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {options, runCleanup} from '../scripts/prelaunch-cleanup.mjs';

const remote={DATABASE_URL:'postgres://qa.example.test/db?sslmode=require'};
const args=['--apply','--ids','QA1'];
const backup=['--backup-id','QA-backup'];
const confirm=['--confirm-production'];
test('remote preview is default, apply needs backup, confirmation and explicit IDs',()=>{
  assert.equal(options([],remote).apply,false);
  assert.equal(options(['--dry-run'],remote).apply,false);
  for(const flags of [[],backup,confirm]) assert.throws(()=>options([...args,...flags],remote));
  assert.throws(()=>options(['--apply',...backup,...confirm],remote));
  assert.throws(()=>options([...args,...confirm,'--backup-id','--apply'],remote));
  assert.deepEqual(options([...args,...backup,...confirm],remote).ids,['QA1']);
  const local={DATABASE_URL:'postgres://127.0.0.1/qa'};
  assert.throws(()=>options(args,local));
  assert.equal(options([...args,...backup],local).apply,true);
  assert.throws(()=>options([...args,...backup],{...local,NODE_ENV:'production'}));
});

const url=process.env.TEST_DATABASE_URL;
test('Nepal preview includes ordinary names and distinct students, apply is limited to requested IDs',
 {skip:!url || new URL(url).hostname!=='127.0.0.1' || process.env.NODE_ENV!=='test'},async()=>{
 const db=new pg.Client({connectionString:url});
 await db.connect();
 try{
  await db.query(`
    CREATE TEMP TABLE catalog_universities(id text,name text,country text,active boolean,created_at timestamptz default now());
    CREATE TEMP TABLE catalog_school_keys(original text,canonical text,public_id text);
    CREATE TEMP TABLE catalog_legacy_ids(old_id text,current_id text);
    CREATE TEMP TABLE app_records(id text,table_name text,data jsonb);
    CREATE TEMP TABLE checklist_templates(id uuid default gen_random_uuid(),name text,status text);
    CREATE TEMP TABLE user_roles(user_id text,role text,is_active boolean);
    CREATE TEMP TABLE university_shortlists(student_id uuid);
    INSERT INTO catalog_universities(id,name,country,active) VALUES
      ('QA1','Example College','Nepal',true),('QA2','QA School','Nepal',true),
      ('QA3','QA Closed','Nepal',false),('QA4','QA Other','Canada',true);
    INSERT INTO catalog_school_keys VALUES ('QA1','QA1','QA-public'),('QA2','QA2','QA2');
    INSERT INTO app_records VALUES ('QA-lead','student_leads','{"user_id":"QA-user"}'),
      ('QA-a','applications','{"user_id":"QA-user","university_id":"QA1"}'),
      ('QA-s','university_shortlists','{"student_id":"QA-lead","university_id":"QA-public"}'),
      ('QA-f','user_favorites','{"user_id":"QA-other","university_id":"QA-public"}'),
      ('QA-p','profiles','{"first_name":"QA example","user_id":"QA-user"}');
    INSERT INTO checklist_templates(name,status) VALUES ('QA test','active');
    INSERT INTO user_roles VALUES ('QA-user','student',true);
  `);
  const preview=await runCleanup(db,options([],remote),()=>{});
  assert.deepEqual(preview.nepalUniversities.map(r=>r.id),['QA1','QA2']);
  const first=preview.nepalUniversities[0];
  assert.equal(first.name,'Example College');
  assert.ok(first.created_at);
  assert.equal(first.student_count,2);
  const output=[];
  await runCleanup(db,options([...args,...backup,...confirm],remote),row=>output.push(row));
  assert.equal(output[0].counts.nepalUniversities,2);
  assert.equal(output[1].mode,'deactivate');
  const after=await runCleanup(db,options([],remote),()=>{});
  assert.deepEqual(after.nepalUniversities.map(r=>r.id),['QA2']);
  assert.deepEqual(after.checklists,preview.checklists);
  assert.deepEqual(after.qaStudents,['QA-user']);
  assert.equal((await db.query("SELECT active FROM catalog_universities WHERE id='QA4'")).rows[0].active,true);
 }finally{await db.end();}
});
