import pg from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
test("R3 master migration dry run retains every setup row and existing evidence", {skip:!process.env.TEST_DATABASE_URL}, async()=>{
const db=new pg.Client({connectionString:process.env.TEST_DATABASE_URL});
await db.connect();
try{
  await db.query("BEGIN");
  const schema="r3_dry_"+process.pid;
  await db.query("CREATE SCHEMA "+schema);
  await db.query("SET LOCAL search_path TO "+schema);
  const sql=n=>readFileSync('server/migrations/'+n,'utf8');
  for(const n of readdirSync('server/migrations').filter(n=>n.endsWith('.sql') && n<'015').sort()) await db.query(sql(n));
  await db.query("INSERT INTO document_master(code,name) VALUES('passport','Passport')");
  const names=['Test','10TH','vissa',' TEST','10th','Vissa', ...Array.from({length:18},(_,i)=>'Document '+i)];
  for(const [i,document_type] of names.entries()) await db.query("INSERT INTO app_records(id,table_name,data) VALUES($1,'document_checklists',$2)",[String(i),{document_type}]);
  await db.query("INSERT INTO app_records(id,table_name,data) VALUES ('f','documents','{}'),('r','document_requests','{}'),('v','document_versions','{}')");
  await db.query(sql("015_document_master.sql"));
  await db.query("SELECT map_document_setup(id,data) FROM app_records WHERE table_name='document_checklists'");
  assert.equal((await db.query("SELECT id FROM app_records WHERE id IN ('f','r','v')")).rowCount,3);
  const result=(await db.query("SELECT count(*) mapped,count(distinct master_id) distinct_items,count(conflict) conflicts,(select count(*) from document_master) masters,(select count(*) from app_records where table_name='document_checklists') preserved FROM document_setup_map")).rows[0];
  assert.deepEqual(result,{mapped:"24",distinct_items:"21",conflicts:"0",masters:"22",preserved:"24"});
}finally{await db.query("ROLLBACK");await db.end();}
});
