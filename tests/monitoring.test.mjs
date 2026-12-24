import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sanitize} from '../src/shared/observability.mjs';
import * as monitor from '../server/lib/operations.mjs';
import {windowStats} from '../server/lib/opsSafety.mjs';
import express from 'express';
import {once} from 'node:events';

test('117 five portal crash tags retain reference',()=>{
  for(const portal of ['admin','counselor','telecaller','student','partner']){
    const tags={portal,signal:'portal_crash',ref:'FM-'+'a'.repeat(32)};
    assert.deepEqual(sanitize({tags}).tags,tags);
  }
  for(const p of ['admin','counselor','telecaller'])assert.doesNotMatch(readFileSync('src/portals/'+p+'/App.tsx','utf8'),/<ErrorBoundary>/);
});
for(const signal of ['job_failed','message_failed','data_integrity','refusal_spike']){
  test('120/122 signal '+signal,()=>assert.equal(sanitize({tags:{signal}}).tags.signal,signal));
}
test('121 slow route is independent of other traffic and expires',()=>{
 const signals=[],s=windowStats();
 for(const time of [0,300001,300002,300003,300004]){
   s.add(200,10000,false,{route:'/api/catalog'},name=>signals.push([time,name]),time);
   s.add(200,1,false,{route:'/api/other'},()=>{},time);
 }
 assert.deepEqual(signals,[[300003,'slow_route']]);
});
test('118/119 load failures are distinct from empty after reload',async()=>{
 const events=[],app=express();
 app.use(monitor.observe({key:'QA',notify:(...a)=>events.push(a),stats:windowStats(),log:{info(){}}}));
 let broken=true;
 app.get('/api/students',async(req,res)=>{
   try {res.json(await monitor.readOr('students',broken?Promise.reject(Error('QA cause')):Promise.resolve([])))}
   catch(e){monitor.fail(res,500,'load',e)}
 });
 const server=app.listen(0,'127.0.0.1');
 await once(server,'listening');
 try{
   const load=()=>fetch('http://127.0.0.1:'+server.address().port+'/api/students');
   for(let i=0;i<2;i++){
     const r=await load();assert.equal(r.status,500);
     const b=await r.json();assert.equal(b.requestId,r.headers.get('x-request-id'));assert.doesNotMatch(b.error,/QA cause/);
   }
   broken=false;assert.deepEqual(await (await load()).json(),[]);
   assert.equal(events.length,1);assert.equal(events[0][0],'read_failed');assert.equal(events[0][3].error.message,'QA cause');
 }finally{server.close()}
});

test('120 failed send reports once with no destination or content',async()=>{
 const {createWhatsAppService}=await import('../server/lib/whatsappService.mjs');
 const events=[];
 const service=createWhatsAppService({config:{},reportFailure:(signal,tags)=>events.push({signal,...tags})});
 await assert.rejects(service.sendTextMessage('', 'QA',{recipientType:'staff'}));
 assert.deepEqual(events,[{signal:'message_failed',kind:'whatsapp'}]);
});
test('refusals stay separated by route and status',()=>{
 const stats=windowStats(),alerts=[];
 for(let n=0;n<31;n++)stats.add(403,2,true,{route:'/api/state'},s=>alerts.push(s),n);
 assert.deepEqual(alerts,['refusal_spike']);
});

test('120 late and failed job ticks alert once each',async()=>{
 let time=0;
 const seen=[];
 const tick=monitor.scheduled('reminders',100,async()=>{if(time===300)throw Error('QA');},
   (...args)=>seen.push(args),()=>time);
 for(time of [100,200,300,400,600])await tick();
 assert.deepEqual(seen.map(([signal,{job},error])=>[signal,job,error?.message]),[
   ['job_failed','reminders','QA'],['job_failed','reminders','Missed scheduled run']]);
});

test('failed integrity query identifies its rule and keeps the cause',async()=>{
 const {integrityCheck,rules}=await import('../server/lib/integrity.mjs');
 const db={release(){},async query(sql){
   if(sql===rules.work_branch)throw Error('QA rule failure');
   return {rows:[{count:0}]};
 }};
 const seen=[];
 await integrityCheck({connect:async()=>db},(...args)=>seen.push(args))();
 assert.equal(seen.length,1);
 assert.deepEqual(seen[0][1],{job:'integrity',rule:'work_branch'});
 assert.equal(seen[0][2].message,'QA rule failure');
});

for(const signal of ['job_failed','message_failed']){
 test(signal+' logs and sends one scrubbed reason',()=>{
   const logs=[],events=[];
   const send=monitor.createNotifier({warn:data=>logs.push(data)},{
     captureException(error,scope){events.push(sanitize({...scope,exception:{values:[{value:error.message}]}}))}
   });
   const error=Error('QA timeout qa@example.invalid +1 202 555 0100 message=QA private text');
   for(let i=0;i<2;i++)monitor.reportFailure(signal,{},error,send);
   for(const rows of [logs,events]){
     assert.equal(rows.length,1);
     assert.match(JSON.stringify(rows),/QA timeout/);
     assert.doesNotMatch(JSON.stringify(rows),/example|555|private text/);
   }
   assert.equal(events[0].tags.signal,signal);
 });
}
