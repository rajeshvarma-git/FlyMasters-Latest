import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/k6/fixture.mjs';
import {mergeUSA} from '../scripts/usa-merge.mjs';
test('preview and explicit local consolidation preserve both branches',()=>fixture(async({pool,teams})=>{
 await pool.query(`INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,priority)
 VALUES ('qa1','US','USA','QA School','qa school','qa1',1),('qa2','US','USA','"QA School"','"qa school"','qa2',1);
 WITH i AS (INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority) VALUES ('QA','QA','QA',1) RETURNING id)
 INSERT INTO catalog_programs(id,university_id,name,normalized,source_file,source_sheet,source_row,import_id,priority,fingerprint)
 SELECT 'QAc','qa2','QA','qa','QA','QA',1,id,1,'QA' FROM i`);
 for(const t of teams)for(const table of ['user_favorites','applications','university_shortlists'])
 await pool.query('INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,$2,$3,$4)',[t.code+table,table,{university_id:'qa2',user_id:t.student},t.branch]);
 const db=await pool.connect();
 try{
 assert.equal((await mergeUSA(db)).groups.length,1);
 assert.equal((await db.query('SELECT * FROM catalog_university_aliases')).rowCount,0);
 await assert.rejects(mergeUSA(db,{apply:true,keep:'qa1',duplicate:'qa2'}));
 await mergeUSA(db,{apply:true,keep:'qa1',duplicate:'qa2',backup:'QA'});
 assert.equal((await db.query("SELECT * FROM catalog_universities")).rowCount,2);
 assert.equal((await db.query("SELECT university_id FROM catalog_search WHERE id='QAc'")).rows[0].university_id,'qa1');
 assert.equal((await db.query("SELECT * FROM app_records WHERE data->>'university_id'='qa1'")).rowCount,6);
 assert.equal((await mergeUSA(db)).groups.length,0);
 }finally{db.release()}
}));
