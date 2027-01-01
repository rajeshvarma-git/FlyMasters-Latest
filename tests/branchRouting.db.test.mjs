import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/k6/fixture.mjs';
import {placement,overdueRoutes,staffPlacement} from '../server/lib/branchRouting.mjs';
import {preview} from '../scripts/student-branch-preview.mjs';

test('BUG-09 picker, ambiguous cities, staff, partner and no default',()=>{
 const hyd={id:'QA H',city:'Hyderabad',is_active:true};
 const vzg={id:'QA V',city:'Vizag',is_active:true,is_head_office:true};
 const route=input=>placement([hyd,vzg],input);
 assert.deepEqual(route({branch_id:hyd.id}),{branch_source:'chosen',branch_id:hyd.id});
 assert.equal(route({branch_id:'QA invalid'}),null);
 assert.equal(placement([{...hyd,is_active:false}],{branch_id:hyd.id}),null);
 assert.equal(route({home_city:' HyDER abad '}).branch_source,'city_match');
 assert.equal(route({staff:hyd.id}).branch_source,'staff');
 assert.equal(route({partner:hyd.id}).branch_source,'partner');
 assert.equal(route({partner:null,home_city:hyd.city}).branch_id,vzg.id);
 assert.equal(placement([hyd,hyd,vzg],{home_city:hyd.city}).branch_source,'default');
 assert.equal(placement([hyd]).branch_id,null);
});

test('BUG-09 HYD and VZG routing, roles, review, alerts and guarded backfill',
 {skip:!process.env.TEST_DATABASE_URL?.includes('127.0.0.1')},()=>fixture(async({teams:[a,b],pool,call})=>{
 const request=async(role,path,body,expected=200,method=body?'POST':'GET')=>{
   const r=await call(a.tokens[role],'/api/'+path,method,body);
   assert.equal(r.status,expected,path+' '+r.text.slice(0,120));
   return JSON.parse(r.text);
 };
 const choose=branchId=>staffPlacement(pool,{body:{branchId},user:{},scope:{branchIds:[a.branch,b.branch]}});
 assert.equal(await choose(),null);
 assert.equal(await choose("QA invalid"),null);
 assert.deepEqual(await choose(b.branch),{branch_id:b.branch,branch_source:"staff"});
 const boss='super_admin', office=t=>'branches/'+t.branch+'/head-office';
 const move=id=>'leads/'+id+'/branch';
 const reason='QA branch change';
 await pool.query("UPDATE branches SET city='QA Hyderabad' WHERE id=$1",[a.branch]);
 const list=await request(boss,'public/branches');
 assert.deepEqual(Object.keys(list[0]).sort(),['city','id','name']);
 const add=async id=>pool.query(`INSERT INTO app_records(id,table_name,data,created_at)
 VALUES ($1,'student_leads','{"first_name":"QA Route"}',now()-interval '25 hours')`,[id]);
 assert.equal((await pool.query("SELECT count(*) FROM branches WHERE is_head_office AND code='HO'")).rows[0].count,'1');
 await pool.query("UPDATE branches SET is_head_office=false WHERE is_head_office");
 await add('QA-null');
 const db=await pool.connect();
 const run=(args=[])=>preview(db,args,()=>{});
 const flags=['--apply','--backup-id','QA-test','--confirm-production'];
 try{
   await assert.rejects(run(flags.slice(0,-1)),/backup-id/);
   await assert.rejects(run(['--apply','--confirm-production']),/backup-id/);
   await assert.rejects(run(flags),/Head Office/);
   await request('admin',office(a),{},403);
   await request(boss,office(b),{});
   await request(boss,office(a),{});
   assert.equal((await pool.query('SELECT id FROM branches WHERE is_head_office')).rows[0].id,a.branch);
   await request(boss,'branches/'+a.branch,{is_active:false},409,'PATCH');
   assert.ok((await run()).some(r=>r.id==='QA-null'&&r.branch_id===a.branch));
   assert.ok((await run(flags)).some(r=>r.id==='QA-null'));
   assert.equal((await run()).length,0);
 }finally{db.release()}
 await add('QA-default');
 await pool.query("UPDATE app_records SET data=data||'{\"home_city\":\"QA Hyderabad\"}'::jsonb WHERE id='QA-default'");
 const reviewList=await request(boss,'branch-routing');
 assert.ok(reviewList.records.find(r=>r.id==='QA-default').suggested);
 assert.equal((await request('admin','branch-routing')).review,true);
 assert.equal((await request('branch_head','branch-routing')).review,false);
 await pool.query("UPDATE app_records SET created_at=now() WHERE id='QA-null'");

 for(let i=0;i<2;i++)await overdueRoutes(pool,{role:boss,id:a.super_admin});
 assert.equal((await pool.query("SELECT * FROM alert_queue WHERE entity_id='QA-default' AND alert_type='routing_overdue'")).rowCount,1);
 assert.equal((await pool.query("SELECT * FROM alert_queue WHERE entity_id='QA-null' AND alert_type='routing_overdue'")).rowCount,0);
 const queue=async()=> (await request('admin','branch-routing')).records.map(r=>r.id);
 assert.ok((await queue()).includes('QA-default'));
 await request('admin',move('QA-default'),{keep:true});
 assert.ok(!(await queue()).includes('QA-default'));
 const change={branchId:b.branch,reason_code:'other',note:'QA branch change, a note that is long enough'};
 for(const role of ['admin','telecaller','counselor']) await request(role,move(a.studentLead),change,403);
 await request(boss,move(a.studentLead),{branchId:b.branch},400);
 const approve=async(actor,result)=>request(actor,'super/transfer-requests/'+result.requestId+'/decide',{accept:true,reason_code:"right_person",note:"QA yes, we have place for this person"});
 const placed=await request(boss,move('QA-null'),change);
 assert.equal(placed.pending,false);
 assert.equal(placed.to,b.branch);
 assert.equal((await pool.query("SELECT id FROM app_records WHERE table_name='notifications' AND data->>'title'='Branch placement' AND data->>'user_id'=$1 AND data->>'lead_id'='QA-null'",[b.branch_head])).rowCount,1);
 assert.ok(!(await queue()).includes('QA-null'));
 await pool.query('INSERT INTO user_branches(user_id,branch_id) VALUES($1,$2)',[a.admin,b.branch]);
 await approve(boss,await request('admin',move(a.studentLead),change));
 assert.equal((await pool.query("SELECT data FROM app_records WHERE id=$1",[a.studentLead])).rows[0].data.assigned_counselor_id,null);
 assert.equal((await pool.query("SELECT * FROM app_records WHERE table_name='notifications' AND data->>'title'='Transfer accepted' AND data->>'user_id'=$1",[b.branch_head])).rowCount,1);
 const blocked=await request(boss,'leads/bulk-assign',{ids:[a.studentLead],counselorId:a.counselor},409);
 assert.equal(blocked.skipped[0].reason,'counselor_other_branch');
 await request(boss,'leads/'+a.studentLead,{assigned_counselor_id:a.counselor},403,'PATCH');
 await request(boss,office(b),{});
 assert.equal((await request('branch_head',move(a.lead),change)).pending,true);
}));
