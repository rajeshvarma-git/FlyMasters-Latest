import pg from 'pg';
import {catalogReads} from '../server/lib/catalog/reads.mjs';
import {performance} from 'node:perf_hooks';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const url=new URL(process.env.TEST_DATABASE_URL);
if(url.hostname!=='127.0.0.1') throw Error('Loopback test DB required');
const db=new pg.Pool({connectionString:url.href,max:1});
const schema='catalog_perf_'+process.pid;
const size=Number(process.argv[2]||190000);
try {
  await db.query('CREATE SCHEMA '+schema+'; SET search_path='+schema);
  await db.query('CREATE TABLE app_records(id text PRIMARY KEY,table_name text,data jsonb,branch_id uuid,created_at timestamptz,updated_at timestamptz)');
  for(const name of ['019_catalog','020_catalog_reads']) await db.query(await readFile(new URL('../server/migrations/'+name+'.sql',import.meta.url),'utf8'));

  await db.query("INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,priority) SELECT 'u'||i,'US','USA','College '||i,'college '||i,'college-'||i,30 FROM generate_series(1,1700)i");
  await db.query(`WITH job AS (INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority) VALUES('fixture.csv','fixture','test',30) RETURNING id)
    INSERT INTO catalog_programs(id,university_id,name,normalized,level,course,source_file,source_sheet,source_row,import_id,priority,fingerprint)
    SELECT 'p'||i,'u'||(1+i%1700),'Program '||i,'program '||i,'masters','Computing','fixture.csv','Data',i,job.id,30,'test'
    FROM generate_series(1,$1::int)i,job`,[size]);
  await db.query("INSERT INTO catalog_legacy_ids SELECT 'prog-'||id,id,import_id FROM catalog_programs");
  await db.query("INSERT INTO catalog_legacy_ids SELECT 'uni-'||id,id,(SELECT id FROM catalog_imports LIMIT 1) FROM catalog_universities");
  // Exercise the migration backfill on a populated CAT1–6 catalogue.
  await db.query(await readFile(new URL('../server/migrations/021_catalog_search.sql',import.meta.url),'utf8'));
  await db.query("ANALYZE catalog_legacy_ids; ANALYZE catalog_program_counts; ANALYZE catalog_programs; ANALYZE catalog_universities; ANALYZE app_records");
  const api=catalogReads(db);
  const slow=[];
  for(const [label,read] of [
    ['countries',()=>api.catalogCountries()],['universities',()=>api.catalogUniversities('USA')],
    ['programs',()=>api.searchUniversityPrograms({country:'USA',university:'College 1'})],
    ['country page',()=>api.searchUniversityPrograms({country:'USA'})]
  ]){
    const start=performance.now();
    const result=await read();
    const ms=performance.now()-start;
    console.log(label,ms,result.total??result.length);
    if(label==='countries')assert.equal(result[0].program_count,size);
    else if(label==='universities')assert.equal(result.length,1700);
    else {
      assert.equal(result.total,label==='programs'?Math.floor(size/1700):size);
      assert.equal(result.rows.length,Math.min(100,result.total));
    }
    if(ms>=300)slow.push(label);
  }
  assert.deepEqual(slow,[]);
} finally {
  await db.query('DROP SCHEMA '+schema+' CASCADE');
  await db.end();
}
