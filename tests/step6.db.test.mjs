import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { filterSchools } from '../src/shared/schoolSearch.mjs';
import {levelGroup} from '../server/lib/catalog/publicSearch.mjs';
import {levelOf,levelSQL} from '../server/lib/catalog/searchTerms.mjs';
import express from 'express';
import {once} from 'node:events';
import {fixture} from '../scripts/k6/fixture.mjs';
import {universityPage} from '../server/lib/catalog/page.mjs';
import {integrityCheck} from '../server/lib/integrity.mjs';

for (const [bug,file] of [[71,'admin/admin/Universities'],[89,'counselor/counselor/Shortlists']]) {
  test('BUG-'+bug+' searchable university list',()=>{
    const source=readFileSync('src/portals/'+file+'.tsx','utf8');
    assert.ok(source.includes('Search universities') && source.includes('filterSchools('));
  });
}

test('Step 6 catalogue',async t=>fixture(async({teams,pool,call})=>{
  await t.test('BUG-86 staff and directory agree with public level groups',async()=>{
    const examples=['accelerated bachelors',"'bachelors'",'postgraduate','combined masters','research Ph.D','UG','PG'];
    const {rows}=await pool.query(`SELECT value, ${levelSQL('value')} AS label FROM unnest($1::text[]) value`,[examples]);
    for(const {value,label} of rows){
      assert.equal(label.toLowerCase(),levelGroup(value));
      assert.equal(levelOf(value).toLowerCase(),levelGroup(value));
    }
  });
  await pool.query(`
    INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority,status) VALUES('QA','QA','QA',1,'applied');
    INSERT INTO catalog_universities(id,country_code,country,name,normalized,slug,city,website,priority)
    SELECT 'qa'||i,'GB','UK',case i when 1 then 'University of Oxford' when 2 then 'Massachusetts Institute of Technology'
      when 3 then 'University College London' else 'A Oxford MIT UCL QA '||i end,
      'qa'||i,'qa'||i,'London','https://example.org/',1 FROM generate_series(1,1758)i;
    INSERT INTO catalog_programs(id,university_id,name,normalized,level,fee_amount,fee_currency,source_file,source_sheet,source_row,import_id,priority,fingerprint)
    SELECT 'p'||i,'qa'||(1+i%1758),case i when 1758 then 'Computer Science' else 'QA Programme '||i end,'qa'||i,
      case when i%3=0 then 'M.S.' else 'B.Tech' end,12000,'GBP','QA','QA',i,(SELECT id FROM catalog_imports LIMIT 1),1,'qa'||i
    FROM generate_series(1,52740)i;
    ANALYZE catalog_programs; ANALYZE catalog_universities;
  `);
  const app=express();
  app.use(express.json(),(await import('../server/routes/universityInfo.mjs')).default);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const info=(token,publish=false)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+(publish?'admin/universities/qa1/info/publish':'university-info/qa1'),{
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    ...(publish?{method:'POST',body:JSON.stringify({info:{basic:{name:'University of Oxford'},links:{website:'https://example.org/'}}})}:{})
  });
  try {
    const find=async q=>(await universityPage(pool,'QA',[],q,0)).rows;
    const start=performance.now();
    const page=await info(teams[0].tokens.admin);
    assert.equal(page.status,200);
    const detail=await page.json();
    const elapsed=performance.now()-start;
    const clock=performance.now();
    const rows=await find('London MS in CS');
    console.log('ms: detail',elapsed,'search',performance.now()-clock);
    await t.test('BUG-84 scoped detail',()=>{
      assert.equal(detail.info.programs.length,30);
      assert.ok(elapsed<1500);
    });
    await t.test('BUG-87 cross-field terms',()=>assert.equal(rows[0]?.matched_program,'Computer Science'));
    await t.test('BUG-88 aliases',async()=>{
      for(const [q,id] of [['Oxford','qa1'],['MIT','qa2'],['UCL','qa3']])assert.equal((await find(q))[0].id,id);
    });
    await t.test('BUG-91 fee summary',async()=>assert.match((await find('Oxford'))[0].description||'',/GBP 12000/));
    await t.test('BUG-86 levels',async()=>{
      assert.equal(detail.info.programs[0].degree_level,'Masters');
      assert.equal((await (await import('../server/lib/catalog/reads.mjs')).catalogReads(pool).catalogDegrees('UK','University College London'))[0].name,'Bachelors');
    });
    for(const {tokens,code} of teams)for(const role of ['super_admin','admin','branch_head','counselor']){
      await t.test(code+' '+role+' catalogue',async()=>{
        const root=role==='counselor'?'/api/counselor':'/api';
        const schools=await call(tokens[role],root+'/university-catalog/universities?country=UK');
        assert.equal(schools.status,200);
        const list=JSON.parse(schools.text);
        assert.equal(list.length,1758);
        assert.equal(filterSchools(list,'UCL')[0].name,'University College London');
        assert.equal(filterSchools(list,'Oxford')[0].name,'University of Oxford');
        assert.equal(filterSchools(list,'no such university').length,0);
        const res=await call(tokens[role],root+'/university-programs?country=UK&university=University%20of%20Oxford&degree=Masters&q=CS');
        assert.equal(res.status,200);
        assert.equal(JSON.parse(res.text).rows[0]?.program_name,'Computer Science');
      });
      if(['admin','super_admin'].includes(role)) await t.test('BUG-70 '+code+' '+role+' seeded website only',async()=>{
        assert.equal((await info(tokens[role],true)).status,400);
      });
    }
    await t.test('BUG-144 restart preserves count',async()=>{
      const alerts=[];
      const run=()=>integrityCheck(pool,(signal,tags)=>{if(tags.rule==='country_checklist')alerts.push(signal)})();
      await run();await run();
      assert.deepEqual(alerts,['data_integrity']);
    });
  }finally{server.close()}
}));
