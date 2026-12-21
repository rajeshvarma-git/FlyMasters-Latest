import pino from 'pino';
import {createHmac, randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {environment,windowStats} from './opsSafety.mjs';
import {sanitize,options,restrictedTransport,withoutSessions} from '../../src/shared/observability.mjs';

const version = JSON.parse(readFileSync(new URL('../../package.json',import.meta.url))).version;
const migrations = readdirSync(new URL('../migrations/',import.meta.url)).filter(f=>f.endsWith('.sql'));
const roles = new Set(['student','admin','super_admin','branch_head','counselor','telecaller','partner','agent','freelancer','accountant']);
const studentPaths = new Set(['/api/whatsapp/send-otp','/api/whatsapp/verify-otp','/api/whatsapp/app-message','/api/whatsapp/my-thread','/__auth','/__session','/__storage','/__local_db','/__branches','/__public_media','/__branch_choice','/__db_health']);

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
  return (req,res,next)=>{
    const requestId = 'FM-'+randomUUID().replaceAll('-','');
    const start = performance.now();
    const fallback = studentPaths.has(req.path) ? req.path : 'unmatched';
    res.setHeader('X-Request-Id',requestId);
    const json = res.json.bind(res);
    let branchDenied = false;
    res.json = body=>{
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
      const report=signal=>notify(signal,requestId,route,{...fields,userHash:actor.userHash,error:res.locals.opsError});
      log.info({requestId,route,status,durationMs,...actor});
      if (!['/ready','/health','/api/health'].includes(route) && req.method !== 'OPTIONS') stats.add(status,durationMs,branchDenied,{route,requestId,fields});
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

export async function installOperations(app,db,env,key) {
  const stage = environment(env);
  const commit = env.RAILWAY_GIT_COMMIT_SHA || env.GITHUB_SHA || 'local';
  const log = pino({base:{version,commit,environment:stage}});
  const stats = windowStats();
  const sdk = env.SENTRY_DSN_SERVER && stage !== 'dev' ? await import('@sentry/node') : null;
  if (sdk) sdk.init({...options(env.SENTRY_DSN_SERVER,commit,stage),includeLocalVariables:false,
    integrations:withoutSessions,
    beforeSendTransaction:sanitizeTransaction,transport:restrictedTransport(sdk.makeNodeTransport)});
  const notify = (signal,ref,route,context={})=>{
    log.warn({signal,ref,route});
    const {error,userHash,...fields}=context;
    const tags={signal,ref,route,...fields};
    const scope={tags,user:userHash ? {id:userHash} : undefined};
    if(error instanceof Error) sdk?.captureException(error,scope);
    else sdk?.captureMessage(signal,scope);
  };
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
    const ok = await ready(db);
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
