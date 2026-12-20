import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import express from 'express';
import pino from 'pino';
import {observe,ready} from '../server/lib/operations.mjs';
import {environment,verifyDatabase,windowStats} from '../server/lib/opsSafety.mjs';
import {options,sanitize} from '../src/shared/observability.mjs';

test('Pino and Sentry omit personal fields, raw URLs, request and response bodies',async t=>{
  const app = express();
  let output = '';
  const log = pino({base:null},{write:line=>{output+=line;}});
  const alerts = [];
  app.use(observe({log,key:'synthetic',stats:windowStats(),notify:name=>alerts.push(name)}));
  app.post('/api/applications/:id',(req,res)=>{
    req.user = {role:'admin',id:'private-id',branch_id:'hyderabad',name:'private-name'};
    res.status(500).json({error:'private-message'});
  });
  const server = app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const response = await fetch('http://127.0.0.1:'+server.address().port+'/api/applications/private.pdf?otp=123456',{
    method:'POST',headers:{authorization:'private-token','x-request-id':'private-id'},body:'private-chat'
  });
  const id = response.headers.get('x-request-id');
  assert.match(id,/^FM-[a-f0-9]{32}$/);
  assert.equal((await response.json()).requestId,id);
  const line = JSON.parse(output);
  assert.equal(line.route,'/api/applications/:id');
  assert.equal(line.requestId,id);
  assert.equal(line.branchId,'hyderabad');
  assert.equal(line.userHash.length,64);
  assert.deepEqual(alerts,['api_failure','application_failure']);
  assert.doesNotMatch(output,/private|123456/);
  const event = {exception:{values:[{value:'private'}]},request:{url:'private'},user:{email:'private'},
    extra:{phone:'private'},contexts:{device:'private'},tags:{signal:'private'},breadcrumbs:['private'],spans:['private']};
  for(const type of ['transaction',undefined]) assert.doesNotMatch(JSON.stringify(sanitize({...event,type})),/private/);
  assert.equal(options('dsn','sha','production').tracesSampleRate,0.1);
});

test('readiness fails closed on missing files or unreachable database',async()=>{
  assert.equal(await ready({query:async()=>{throw Error('offline')}}),false);
  assert.equal(await ready({query:async()=>({rows:[]})}),false);
  const rows = readdirSync(new URL('../server/migrations/',import.meta.url)).map(name=>({name}));
  assert.equal(await ready({query:async()=>({rows})}),true);
});

test('both directions of Railway database mixup refused even with identical internal hostnames',async()=>{
  for(const name of ['production','staging']) {
    const env = {NODE_ENV:'production',RAILWAY_ENVIRONMENT_NAME:name};
    for(const marker of ['production','staging',null]) {
      const verify = verifyDatabase({query:async()=>({rows:[{marker}]})},env);
      if(marker===name) await verify;
      else await assert.rejects(verify,/mismatch/);
    }
  }
  assert.throws(()=>environment({RAILWAY_ENVIRONMENT_NAME:'prod-typo'}));
});

test('five minute thresholds and reset',()=>{
  const w = windowStats();
  for(let i=0;i<100;i++) w.add(i<2?500:200,i<5?3001:3000,false);
  assert.deepEqual(w.flush(),[]);
  for(let i=0;i<5;i++) w.add(403,3001,true);
  w.add(500,3001,false);
  assert.deepEqual(w.flush(),['error_rate','slow_api','branch_denials']);
  assert.deepEqual(w.flush(),[]);
});

test('staging delivery checks a single test destination and fails closed',async()=>{
  const {checkDelivery} = await import('../server/lib/erasure.mjs');
  const db = {query:async()=>({rowCount:0})};
  const previous = {...process.env};
  try {
    process.env.RAILWAY_ENVIRONMENT_NAME='staging';
    delete process.env.STAGING_WHATSAPP_TEST_NUMBER;
    await assert.rejects(checkDelivery('+15550100000',db),/restricted/);
    process.env.STAGING_WHATSAPP_TEST_NUMBER='+15550100000';
    await assert.rejects(checkDelivery('+15550100001',db),/restricted/);
    await checkDelivery('15550100000',db);
  } finally {
    for (const key of ['RAILWAY_ENVIRONMENT_NAME','STAGING_WHATSAPP_TEST_NUMBER']) {
      if(previous[key]===undefined) delete process.env[key];
      else process.env[key]=previous[key];
    }
  }
});

test('OTP and upload failures are classified even without Express route metadata',async t=>{
  const app = express();
  const alerts = [];
  app.use(observe({log:{info(){}},key:'test',stats:windowStats(),notify:name=>alerts.push(name)}));
  app.use((_req,res)=>res.status(400).json({error:'test'}));
  const server = app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const ids = new Set();
  for (const path of ['/api/whatsapp/send-otp','/__storage']) {
    const response = await fetch('http://127.0.0.1:'+server.address().port+path,{method:'POST'});
    ids.add((await response.json()).requestId);
  }
  assert.equal(ids.size,2);
  assert.deepEqual(alerts,['otp_failure','upload_failure']);
});

test('Sentry wire payload excludes session identifiers and canary content',async()=>{
  const sdk = await import('@sentry/node');
  const {restrictedTransport,withoutSessions} = await import('../src/shared/observability.mjs');
  const envelopes = [];
  const transport = restrictedTransport(()=>({
    send:async envelope=>{envelopes.push(envelope);return {statusCode:200};},
    flush:async()=>true
  }));
  sdk.init({...options('https://public@localhost/1','abcdef1','staging'),integrations:withoutSessions,transport});
  sdk.setUser({email:'secret@example.invalid'});
  sdk.setExtra('content','private-payload');
  sdk.addBreadcrumb({message:'private-breadcrumb'});
  sdk.captureException(new Error('private-exception'));
  sdk.captureMessage('otp_failure',{tags:{signal:'otp_failure',ref:'FM-'+'a'.repeat(32)}});
  await sdk.close(15000);
  await transport({}).send([{trace:{transaction:'private-route'}},[[{type:'session'},{did:'private-id'}]]]);
  const data = JSON.stringify(envelopes);
  assert.doesNotMatch(data,/private-|secret@example/);
  assert.match(data,/otp_failure/);
  assert.match(data,/runtime_error/);
  assert.match(data,/FM-/);
});
