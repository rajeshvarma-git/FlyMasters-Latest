import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {universityPage} from '../server/lib/catalog/page.mjs';
const url=process.env.TEST_DATABASE_URL;
test('BUG-07 programme and subject search respects country and active flag',{skip:!url||new URL(url).hostname!=='127.0.0.1'},async()=>{
 const db=new pg.Client({connectionString:url});await db.connect();
 try {
 await db.query(`CREATE TEMP TABLE catalog_records(id text,table_name text,data jsonb);
 CREATE TEMP TABLE catalog_school_keys(original text,public_id text);
 CREATE TEMP TABLE catalog_programs(university_id text,name text,specialization text,course text,active boolean,id text,fee_text text,fee_currency text,fee_amount numeric);
 CREATE TEMP TABLE app_records(table_name text,data jsonb);
 INSERT INTO catalog_records VALUES('QA1','universities','{"name":"QA School","country":"Canada"}');
 INSERT INTO catalog_school_keys VALUES('QA-id','QA1');
 INSERT INTO catalog_programs VALUES('QA-id','QA Robotics','Automation','Engineering',true),('QA-id','QA Robotics Z','Automation','Engineering',true),('QA-id','QA History','','',false)`);
 for(const q of ['robotics','automation','engineering','history']){
   const page=await universityPage(db,'QA',['Canada'],q,0);
   assert.equal(page.rows.length,q==='history'?0:1);
   if(q!=='history')assert.equal(page.rows[0].matched_program,'QA Robotics');
 }
 assert.equal((await universityPage(db,'QA',['UK'],'robotics',0)).rows.length,0);
 for(const q of ['school',''])assert.equal((await universityPage(db,'QA',[],q,0)).rows[0].matched_program,undefined);
 }finally{await db.end();}
});
