import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {randomUUID} from 'node:crypto';
import {normalizeCatalogue} from '../scripts/catalog-normalize.mjs';
import {sizeReport} from '../scripts/db-size-report.mjs';


const url=process.env.TEST_DATABASE_URL;
test('catalogue dry runs count changes, preserve bytes and require aged applied imports',{skip:!url},async()=>{
  const schema='maintenance_'+process.pid;
  const admin=new pg.Client({connectionString:url});
  await admin.connect();
  await admin.query('CREATE SCHEMA '+schema);
  process.env.DATABASE_URL=url+(url.includes('?')?'&':'?')+'options=-c%20search_path%3D'+schema;
  const {purgeImport}=await import('../server/lib/catalog/purge.mjs');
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
    const {universityPage}=await import('../server/lib/catalog/page.mjs');
    await pool.query("INSERT INTO app_records(id,table_name,data) SELECT 'legacy'||i,'universities',jsonb_build_object('name','College '||i,'country','United Kingdom','city','London') FROM generate_series(1,51)i");
    const first=await universityPage(pool,'student',['UK'],'London',0);
    const last=await universityPage(pool,'student',['UK'],'London',50);
    assert.equal(first.rows.length,25);
    assert.ok(first.more && !last.more);
    assert.equal(last.rows.length,1);
    assert.ok(!first.rows.some(u=>u.id===last.rows[0].id));
    assert.equal((await universityPage(pool,'student',['Canada'],'London',0)).rows.length,0);
    await pool.query("INSERT INTO app_records(id,table_name,data) VALUES ('fav-gate','user_favorites',jsonb_build_object('user_id','owner','university_id',$1::text))",[first.rows[0].id]);
    const owner=await universityPage(pool,'owner',['UK'],'London',0);
    assert.equal(owner.saved[first.rows[0].id],first.rows[0].name);
    assert.deepEqual((await universityPage(pool,'other',['UK'],'London',0)).saved,{});
    const counts=await normalizeCatalogue(pool);
    assert.deepEqual([counts.catalog_universities,counts.catalog_programs,counts.applied],[1,1,false]);
    assert.deepEqual((await pool.query("SELECT name,fm_display(name) label,fm_display(city,true) city,fm_display('Illinois , Chicago',true) place FROM catalog_universities")).rows[0],
      {name:"'School'",label:'School',city:'Evanston',place:'Illinois, Chicago'});
    assert.equal((await sizeReport(pool)).tables.length,15);
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      const applied=await normalizeCatalogue(client,true);
      assert.equal(applied.catalog_programs,1);
      assert.equal((await normalizeCatalogue(client)).catalog_programs,0);
      assert.equal((await client.query("SELECT 1 FROM audit_log WHERE action='catalog.normalize'")).rowCount,1);
      assert.deepEqual((await client.query('SELECT id,name,normalized,source_file,import_id FROM catalog_programs')).rows[0],
        {id:'p',name:'Course',normalized:'course',source_file:'file',import_id:id});
    }finally{await client.query('ROLLBACK');client.release();}
    await pool.query(`INSERT INTO catalog_programs(id,university_id,name,normalized,source_file,source_sheet,source_row,import_id,priority,fingerprint)
      SELECT 'p'||i,'u','Course '||i,'course'||i,'file','sheet',i,$1,1,'hash'||i FROM generate_series(1,189999) i`,[id]);
    await pool.query('ANALYZE catalog_programs');
    const {catalogReads}=await import('../server/lib/catalog/reads.mjs');
    const start=performance.now();
    const hits=await catalogReads(pool).searchUniversityPrograms({q:'189999',limit:20});
    const ms=performance.now()-start;
    console.log('catalog_search 190000 rows',ms.toFixed(1),'ms');
    assert.equal(hits.rows.length,1);
    assert.ok(ms<1000,'catalogue free-text search took '+ms+' ms');
  } finally {
    await pool.end();
    await admin.query('DROP SCHEMA '+schema+' CASCADE');
    await admin.end();
  }
});
