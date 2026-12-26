import {universityPage} from '../server/lib/catalog/page.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/k6/fixture.mjs';
test('unfiltered university pages transfer only a page plus one sentinel',async()=>{
 const db={query:async(sql,args)=>{
   if(sql.includes('SELECT id,data FROM catalog_records')){
     assert.match(sql,/LIMIT 26 OFFSET/);
     assert.equal(args[0],25);
     return {rows:Array.from({length:26},(_,i)=>({id:String(i),data:{name:'QA'}}))};
   }
   return {rows:[]};
 }};
 const page=await universityPage(db,'QA',[],'',25);
 assert.equal(page.rows.length,25);
 assert.equal(page.more,true);
});
test('inbox reads each assigned set once and shares owner lookups within one request',async()=>fixture(async({teams,pool,call})=>{
 const {readAppState}=await import('../server/student/postgres.ts');
 const documents=await readAppState({table:'documents',includeUsers:false});
 assert.equal(documents.authUsers.length,0);
 assert.equal(documents.tables.documents.length,2);
 for(const team of teams){
  await pool.query("INSERT INTO app_records(id,table_name,data,branch_id) SELECT id||'qa',table_name,data||jsonb_build_object('user_id',id),branch_id FROM app_records WHERE id=$1",[team.studentLead]);
  const query=pool.query;
  let owners=0,assignments=0;
  pool.query=function(sql,...args){
   if(typeof sql==='string'&&sql.includes('SELECT email FROM auth_users WHERE id::text'))owners++;
   if(args[0]?.[0]==='student_leads'&&String(args[0][1]).includes('assigned_'))assignments++;
   return query.call(this,sql,...args);
  };
  try{
   const r=await call(team.tokens.counselor,'/api/case/inbox');
   assert.equal(r.status,200);
   assert.equal(JSON.parse(r.text).conversations.length,2);
   assert.equal(owners,1);
   assert.equal(assignments,1);
  }finally{pool.query=query}
 }
}));
