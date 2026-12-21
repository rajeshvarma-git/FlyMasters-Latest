import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import express from 'express';
import pino from 'pino';
import {observe,ready,sanitizeTransaction} from '../server/lib/operations.mjs';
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
  const response = await fetch('http://127.0.0.1:'+server.address().port+'/api/applications/private.pdf?otp=123456&token=private-query',{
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
  const event = {exception:{values:[{value:'failed 123456'}]},request:{url:'private'},user:{email:'private'},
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
      if(marker===name || (name==='production' && marker===null)) await verify;
      else await assert.rejects(verify,/mismatch/);
    }
  }
  assert.equal(environment({RAILWAY_ENVIRONMENT_NAME:'pr-55'}),'staging');
});

test('five minute thresholds and reset',()=>{
  const w = windowStats();
  for(let i=0;i<100;i++) w.add(i<2?500:200,i<5?3001:3000,false);
  assert.deepEqual(w.flush(),[]);
  for(let i=0;i<5;i++) w.add(403,3001,true);
  w.add(500,3002,false,{route:'/api/catalog/programs'});
  assert.equal(w.slowest.route,'/api/catalog/programs');
  assert.deepEqual(w.flush(),['error_rate','slow_api','branch_denials']);
  assert.deepEqual(w.flush(),[]);
  assert.equal(w.slowest,undefined);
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
  sdk.init({...options('https://public@localhost/1','abcdef1','staging'),integrations:withoutSessions,transport,
    beforeSendTransaction:sanitizeTransaction,tracesSampleRate:1});
  const span=sdk.startInactiveSpan({name:'GET unmatched',op:'http.server',forceTransaction:true});
  span.updateName('GET /api/catalog/programs');
  span.setAttributes({ref:'FM-'+'b'.repeat(32),method:'GET',route:'/api/catalog/programs',status:'200',portal:'student'});
  span.end();
  sdk.setUser({email:'secret@example.invalid'});
  sdk.setExtra('content','private-payload');
  sdk.addBreadcrumb({message:'private-breadcrumb'});
  sdk.captureException(new Error('send failed +91 98765 43210'));
  sdk.captureMessage('otp_failure',{tags:{signal:'otp_failure',ref:'FM-'+'a'.repeat(32)}});
  await sdk.close(15000);
  await transport({}).send([{trace:{transaction:'private-route'}},[[{type:'session'},{did:'private-id'}]]]);
  const data = JSON.stringify(envelopes);
  assert.doesNotMatch(data,/private-|secret@example/);
  assert.match(data,/otp_failure/);
  assert.match(data,/runtime_error/);
  assert.match(data,/FM-/);
  assert.ok(data.includes('GET /api/catalog/programs'));
  assert.ok(data.includes('[phone]') && !data.includes('98765'));
});

test('Pino preserves levels and messages while stripping sensitive patterns', async()=>{
  const {createLogger}=await import('../server/lib/log.mjs');
  const lines=[];
  const log=createLogger({write:s=>lines.push(JSON.parse(s))});
  log.info('Database migrated');
  log.warn('OTP 123456 user@example.test');
  log.error('send failed +91 98765 43210 Bearer secret123 token=hidden /__auth?token=hidden', {body:'sensitive'});
  assert.deepEqual(lines.map(l=>l.level),[30,40,50]);
  assert.equal(lines[0].msg,'Database migrated');
  assert.match(lines[2].msg,/send failed .*phone/);
  assert.doesNotMatch(JSON.stringify(lines.map(l=>l.msg)),/98765|123456|example|secret|hidden|sensitive/);
});

test('safe exception diagnostics and endpoint-specific trace survive',()=>{
  const tags={method:'GET',route:'/api/students/:id',ref:'FM-'+'a'.repeat(32),status:'500',portal:'admin',role:'admin',branch:'hyderabad'};
  const frame={filename:'https://example.test/assets/App.js?token=secret',function:'save',lineno:15,colno:2,in_app:true};
  const event=sanitize({tags,exception:{values:[{type:'TypeError',value:'Failed for +91 98765 43210',stacktrace:{frames:[frame]}}]}});
  const error=event.exception.values[0];
  assert.equal(error.type,'TypeError');
  assert.equal(error.value,'Failed for [phone]');
  assert.deepEqual(error.stacktrace.frames[0],{...frame,filename:'App.js'});
  assert.equal(event.tags.branch,'hyderabad');
  assert.equal(sanitize({tags,type:'transaction'}).transaction,'GET /api/students/:id');
});
test('no reference for rejected OTP, session refresh or aborted requests',async()=>{
  const {showReference}=await import('../src/shared/observability.mjs');
  for(const status of [200,400,401,403,409,429]) assert.equal(showReference(status),false);
  assert.equal(showReference(null,'AbortError'),false);
  assert.equal(showReference(null,'TypeError'),true);
  assert.equal(showReference(503),true);
});

test('install does not intercept third-party console methods',async()=>{
  const {installOperations}=await import('../server/lib/operations.mjs');
  const original=[console.log,console.warn,console.error];
  await installOperations(express(),{}, {NODE_ENV:'test'},'synthetic');
  assert.deepEqual([console.log,console.warn,console.error],original);
});

test('fresh database and session markers enforce Railway startup policy',
  {skip:!process.env.TEST_DATABASE_URL},async()=>{
    const {Client}=await import('pg');
    const db=new Client({connectionString:process.env.TEST_DATABASE_URL});
    await db.connect();
    try {
      const verify=name=>verifyDatabase(db,{RAILWAY_ENVIRONMENT_NAME:name,NODE_ENV:'production'});
      await db.query("SELECT set_config('flymasters.environment','',false)");
      await verify('production');
      await assert.rejects(verify('staging'),/mismatch/);
      await db.query("SELECT set_config('flymasters.environment','staging',false)");
      await verify('pr-55');
      await assert.rejects(verify('production'),/mismatch/);
      await db.query("SELECT set_config('flymasters.environment','production',false)");
      await verify('production');
      await assert.rejects(verify('staging'),/mismatch/);
    } finally {await db.end();}
});
