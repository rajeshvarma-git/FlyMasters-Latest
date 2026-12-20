import pg from 'pg';
import {Readable} from 'node:stream';
import {performance} from 'node:perf_hooks';
import {readFile} from 'node:fs/promises';
import {transaction,upload,stage,confirm,preview} from '../server/lib/catalog/pipeline.mjs';
import {apply} from '../server/lib/catalog/apply.mjs';
import assert from 'node:assert/strict';

const url=new URL(process.env.TEST_DATABASE_URL);
if(url.hostname!=='127.0.0.1') throw Error('Loopback test DB required');
const db=new pg.Pool({connectionString:url.href,max:1});
const schema='catalog_perf_'+process.pid;
const size=Number(process.argv[2]||100000);
function* synthetic(){
  yield 'University,Country,Name,Study Level,Yearly Tuition Fees,Open Intakes,IELTS Score\n';
  for(let i=0;i<size;i+=1000) {
    let chunk='';
    for(let n=i;n<Math.min(size,i+1000);n++)chunk+='Example '+(n%500)+',UK,Computing '+n+',Masters,GBP 15000,September,7\n';
    yield chunk;
  }
}
try {
  await db.query('CREATE SCHEMA '+schema+'; SET search_path='+schema);
  await db.query('CREATE TABLE app_records(id text PRIMARY KEY,table_name text,data jsonb,branch_id uuid,created_at timestamptz,updated_at timestamptz)');
  for(const name of ['019_catalog','020_catalog_reads','021_catalog_search']) await db.query(await readFile(new URL('../server/migrations/'+name+'.sql',import.meta.url),'utf8'));
  const id=await transaction(db,c=>upload(c,Readable.from(synthetic()),{file:'bench.csv',dataset:'Nexus',actor:'fixture'}));
  const [sheet]=await stage(db,id);
  console.log('parsed',sheet.rows);
  await confirm(db,id,{[sheet.signature]:sheet.mapping});
  const report=await preview(db,id);
  console.log(report);
  assert.equal(report.statuses.new,size);
  const start=performance.now();
  await apply(db,id,{approve:true});
  const elapsed=performance.now()-start;
  console.log('apply ms',elapsed);
  assert.equal((await db.query('SELECT count(*)::int n FROM catalog_programs WHERE active')).rows[0].n,size);
  assert.ok(elapsed<120000);
} finally {
  await db.query('DROP SCHEMA '+schema+' CASCADE');
  await db.end();
}
