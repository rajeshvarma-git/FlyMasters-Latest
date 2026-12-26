import {clientMessage, UserFacingError} from './UserFacingError.mjs';
import {appLog} from './log.mjs';
import pino from 'pino';
import {createHmac, randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {environment,windowStats} from './opsSafety.mjs';
import {scrub,sanitize,options,restrictedTransport,withoutSessions} from '../../src/shared/observability.mjs';

let publish=()=>{};
const sent=new WeakSet();
export function reportFailure(signal,fields,error,send=publish){
  if(error instanceof Error){
    if(sent.has(error))return;
    sent.add(error);
  }
  send(signal,undefined,undefined,{...fields,error});
}

export function isServerFault(error){
  return Boolean(error?.readName || error?.status>=500 ||
    /^[A-Z0-9]{5}$/.test(error?.code||'') || ['ECONNRESET','ECONNREFUSED','ETIMEDOUT'].includes(error?.code));
}

// Report a missed tick once, without overlapping a stalled job.
export function scheduled(job,period,run,notify=reportFailure,now=Date.now){
  let last=now(),running=false,warned=false;
  return async ()=>{
    const time=now();
    if((running||time-last>period*1.5)&&!warned){
      notify('job_failed',{job},new Error('Missed scheduled run'));
      warned=true;
    }
    if(running)return;
    last=time;
    running=true;
    try{await run();}
    catch(error){notify('job_failed',{job},error);}
    finally{running=false;warned=false;}
  };
}

export function fail(res,status,code,error,safeMessage){
  res.locals ??= {};
  const requestId=res.getHeader?.('X-Request-Id');
  const expected=error instanceof UserFacingError;
  if (!expected) {
    res.locals.opsError=error;
    appLog.exception(error,requestId);
  }
  const message=expected ? clientMessage(error) : safeMessage ||
    (code==='load'||error?.readName ? 'Could not load records. Please retry.' : clientMessage(error));
  const body=expected ? {error:message} : {error:message+(requestId && !safeMessage?' Ref '+requestId:''),requestId};
  if(res.json)return res.status(status).json(body);
  res.statusCode=status;
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(body));
}

// Required reads fail closed. A failed database lookup must never authorize a write.
export function readOr(name,query){
  const reject=error=>{
    const failure=new Error('Could not load records.',{cause:error});
    failure.readName=name;
    throw failure;
  };
  return query ? query.catch(reject) : reject;
}

const version = JSON.parse(readFileSync(new URL('../../package.json',import.meta.url))).version;
const migrations = readdirSync(new URL('../migrations/',import.meta.url)).filter(f=>f.endsWith('.sql'));
const roles = new Set(['student','admin','super_admin','branch_head','counselor','telecaller','partner','agent','freelancer','accountant']);
const studentPaths = new Set(['/__auth/recovery-options','/api/whatsapp/send-otp','/api/whatsapp/verify-otp','/api/whatsapp/app-message','/api/whatsapp/my-thread','/__auth','/__session','/__storage','/__local_db','/__branches','/__public_media','/__branch_choice','/__db_health']);

export function actorFields(actor,key) {
  const branch = actor?.branch_id ?? actor?.branchId;
  return {
    role:roles.has(actor?.role) ? actor.role : 'anonymous',
    branchId:/^[a-zA-Z0-9_-]{1,64}$/.test(branch || '') ? branch : null,
    userHash:actor?.id ? createHmac('sha256',key).update('ops:'+actor.id).digest('hex') : null
  };
}

export async function ready(db) {
  try {
    const {rows} = await db.query({text:'SELECT name FROM schema_migrations',query_timeout:4000});
    const known = new Set(rows.map(r=>r.name));
    return migrations.every(name=>known.has(name));
  } catch { return false; }
}

export function observe({log,key,notify,stats}) {
  const reported=new Map();
  return (req,res,next)=>{
    const requestId = 'FM-'+randomUUID().replaceAll('-','');
    const start = performance.now();
    const fallback = studentPaths.has(req.path) ? req.path : 'unmatched';
    res.setHeader('X-Request-Id',requestId);
    const json = res.json.bind(res);
    let branchDenied = false;
    res.json = body=>{
      if (res.statusCode >= 500 && !res.locals.manualTest && body?.requestId!==requestId)
        return json({error:'Something went wrong. Please retry. Ref '+requestId,requestId});
      if (res.statusCode >= 400 && body && typeof body === 'object' && !Array.isArray(body)) {
        branchDenied = /branch/i.test(String(body.error || body.code || ''));
        return json({...body,requestId});
      }
      return json(body);
    };
    res.once('close',()=>{
      const durationMs = Math.round(performance.now()-start);
      const status = res.writableFinished ? res.statusCode : 499;
      const path = req.route?.path;
      const template=Array.isArray(path) ? path[0] : typeof path==='string' ? path : fallback;
      const route=template.startsWith('/') && !template.startsWith('/api/') && req.originalUrl.startsWith('/api/catalog/') ? '/api/catalog'+template : template;
      const actor=actorFields(req.user || req.opsActor,key);
      const portal=route.match(/^\/api\/(admin|student|partner|telecaller|counselor)\//)?.[1] ||
        (['super_admin','branch_head'].includes(actor.role)?'admin':actor.role);
      const fields={method:req.method,status:String(status),role:actor.role,portal,branch:actor.branchId || 'none'};
      res.locals.opsFinish?.({...fields,route,ref:requestId});
      const report=signal=>notify(signal,requestId,route,{...fields,userHash:actor.userHash,error:signal==='api_failure'||signal==='manual_test'?res.locals.opsError:undefined});
      log.info({requestId,route,status,durationMs,...actor,...(res.locals.sessionEnd && {sessionEnd:res.locals.sessionEnd})});
      if (!['/ready','/health','/api/health'].includes(route) && req.method !== 'OPTIONS') stats.add(status,durationMs,branchDenied,{route,requestId,fields},report);
      const failed=res.locals.opsError;
      if(status>=500 && failed?.readName){
        const read=failed.readName;
        if(!(reported.get(read)>Date.now())){
          reported.set(read,Date.now()+300000);
          notify('read_failed',requestId,route,{...fields,read,error:failed.cause});
        }
        return;
      }
      if (status >= 500) report(res.locals.manualTest ? 'manual_test' : 'api_failure');
      if (status < 400 || req.method === 'GET') return;
      if (/otp.*(send|request)|(send|request).*otp/i.test(route)) report('otp_failure');
      if (/upload|__storage/.test(route)) report('upload_failure');
      if (/applications/.test(route)) report('application_failure');
    });
    next();
  };
}

export function sanitizeTransaction(event) {
  return sanitize({...event,tags:event.contexts?.trace?.data});
}

export function createNotifier(log,sdk){
  return (signal,ref,route,context={})=>{
    log.warn({signal,ref,route,rule:context.rule,count:context.count,read:context.read,job:context.job,kind:context.kind,
      cause:context.error instanceof Error ? scrub(context.error.message) : undefined});
    const {error,userHash,...fields}=context;
    const tags={signal,ref,route,...fields};
    const scope={tags,user:userHash ? {id:userHash} : undefined};
    if(error instanceof Error) sdk?.captureException(error,scope);
    else sdk?.captureMessage(signal,scope);
  };
}

export async function installOperations(app,db,env,key,started=()=>true) {
  const stage = environment(env);
  const commit = env.RAILWAY_GIT_COMMIT_SHA || env.GITHUB_SHA || 'local';
  const log = pino({base:{version,commit,environment:stage}});
  const stats = windowStats();
  const sdk = env.SENTRY_DSN_SERVER && stage !== 'dev' ? await import('@sentry/node') : null;
  if (sdk) sdk.init({...options(env.SENTRY_DSN_SERVER,commit,stage),includeLocalVariables:false,
    integrations:withoutSessions,
    beforeSendTransaction:sanitizeTransaction,transport:restrictedTransport(sdk.makeNodeTransport)});
  const notify=createNotifier(log,sdk);
  publish=notify;
  const middleware = observe({log,key,notify,stats});
  app.use((req,res,next)=>{
    if (!/^\/(api(?:\/|$)|__|health$|ready$)/i.test(req.path)) return next();
    const span = sdk?.startInactiveSpan({name:req.method+' unmatched',op:'http.server',forceTransaction:true});
    if (span) res.locals.opsFinish=tags=>{
      span.updateName(tags.method+' '+tags.route);
      span.setAttributes(tags);
      span.end();
    };
    return middleware(req,res,next);
  });
  app.get('/health',(_req,res)=>res.json({ok:true}));
  app.get('/ready',async (_req,res)=>{
    const ok = started() && await ready(db);
    res.status(ok ? 200 : 503).json({ok});
  });
  setInterval(()=>{
    const sample=stats.slowest;
    for (const signal of stats.flush()) {
      if (signal==='slow_api' && sample) notify(signal,sample.requestId,sample.route,sample.fields);
      else notify(signal);
    }
  },300000).unref();
  return async function checkDeadlines() {
    try {
      const {rowCount} = await db.query('SELECT 1 FROM student_erasure WHERE user_id IS NOT NULL AND due_at < now() LIMIT 1');
      if (rowCount) notify('overdue_deletion');
    } catch { notify('deletion_monitor_failed'); }
  };
}
