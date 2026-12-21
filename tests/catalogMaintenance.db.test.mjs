import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {randomUUID} from 'node:crypto';
import {normalizeCatalogue} from '../scripts/catalog-normalize.mjs';
import {sizeReport} from '../scripts/db-size-report.mjs';
import {purgeImport} from '../server/lib/catalog/purge.mjs';

const url=process.env.TEST_DATABASE_URL;
test('catalogue dry runs count changes, preserve bytes and require aged applied imports',{skip:!url},async()=>{
  const schema='maintenance_'+process.pid;
  const admin=new pg.Client({connectionString:url});
  await admin.connect();
  await admin.query('CREATE SCHEMA '+schema);
  process.env.DATABASE_URL=url+(url.includes('?')?'&':'?')+'options=-c%20search_path%3D'+schema;
  const {pool}=await import('../server/lib/db.mjs');
  try {
    await (await import('../server/lib/migrate.mjs')).migrate();
    const id=randomUUID();
    await pool.query("INSERT INTO catalog_imports(id,file_name,dataset,uploaded_by,priority,status,applied_at) VALUES ($1,'fixture','test','tester',1,'applied',now())",[id]);
    await pool.query("INSERT INTO catalog_files VALUES ($1,0,'test')",[id]);
    const req={params:{id},body:{dryRun:true},headers:{},user:{id:'tester',role:'super_admin'}};
    await assert.rejects(purgeImport(pool,req),/14 days/);
    await pool.query("UPDATE catalog_imports SET applied_at=now()-interval '15 days',status='pending'");
    await assert.rejects(purgeImport(pool,req),/14 days/);
    await pool.query("UPDATE catalog_imports SET status='applied'");
    const preview=await purgeImport(pool,req);
    assert.ok(preview.bytes>0 && preview.preview);
    assert.equal((await pool.query('SELECT octet_length(content) n FROM catalog_files')).rows[0].n,4);
    await pool.query("INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,city,priority) VALUES ('u','US','USA',$1,'school','school','Evanston, Evanston',1)",["'School'"]);
    await pool.query("INSERT INTO catalog_programs(id,university_id,name,normalized,source_file,source_sheet,source_row,import_id,priority,fingerprint) VALUES ('p','u',$1,'course','file','sheet',1,$2,1,'x')",['"Course"',id]);
    await pool.query("INSERT INTO app_records(id,table_name,data) VALUES ('old','universities',$1)",[{name:"'Legacy'",city:"City, City"}]);
    assert.deepEqual((await pool.query("SELECT data FROM catalog_records WHERE id='old'")).rows[0].data,{name:'Legacy',city:'City'});
    const counts=await normalizeCatalogue(pool);
    assert.deepEqual([counts.catalog_universities,counts.catalog_programs,counts.applied],[1,1,false]);
    assert.deepEqual((await pool.query("SELECT name,fm_display(name) label,fm_display(city,true) city,fm_display('Illinois , Chicago',true) place FROM catalog_universities")).rows[0],
      {name:"'School'",label:'School',city:'Evanston',place:'Illinois, Chicago'});
    assert.equal((await sizeReport(pool)).tables.length,15);
  } finally {
    await pool.end();
    await admin.query('DROP SCHEMA '+schema+' CASCADE');
    await admin.end();
  }
});
