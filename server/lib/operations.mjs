import pino from 'pino';
import {createHash, createHmac, randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {environment,windowStats} from './opsSafety.mjs';
import {options,restrictedTransport,withoutSessions} from '../../src/shared/observability.mjs';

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
      const route = (Array.isArray(path) ? path[0] : typeof path === 'string' ? path : fallback);
      log.info({requestId,route,status,durationMs,...actorFields(req.user || req.opsActor,key)});
      if (!['/ready','/health','/api/health'].includes(route) && req.method !== 'OPTIONS') stats.add(status,durationMs,branchDenied);
      if (status >= 500) notify('api_failure',requestId,route);
      if (status < 400 || req.method === 'GET') return;
      if (/otp.*(send|request)|(send|request).*otp/i.test(route)) notify('otp_failure',requestId,route);
      if (/upload|__storage/.test(route)) notify('upload_failure',requestId,route);
      if (/applications/.test(route)) notify('application_failure',requestId,route);
    });
    next();
  };
}

export async function installOperations(app,db,env,key) {
  const stage = environment(env);
  const commit = env.RAILWAY_GIT_COMMIT_SHA || env.GITHUB_SHA || 'local';
  const log = pino({base:{version,commit,environment:stage}});
  const stats = windowStats();
  const sdk = env.SENTRY_DSN && stage !== 'dev' ? await import('@sentry/node') : null;
  if (sdk) sdk.init({...options(env.SENTRY_DSN,commit,stage),includeLocalVariables:false,
    integrations:withoutSessions,transport:restrictedTransport(sdk.makeNodeTransport)});
  const notify = (signal,ref,route)=>{
    log.warn({signal,ref,route});
    sdk?.captureMessage(signal,{tags:{signal,ref},fingerprint:[signal,createHash('sha256').update(route || 'process').digest('hex').slice(0,16)]});
  };
  // Legacy calls can contain provider responses and user data. Discard their arguments.
  for (const method of ['log','info','warn','debug','error']) {
    console[method] = () => {
      if (method === 'error') {
        const site = new Error().stack?.split('\n')[2] || 'unknown';
        notify('process_failure',undefined,createHash('sha256').update(site).digest('hex').slice(0,16));
      }
      else log[method === 'log' ? 'info' : method]({event:'legacy_console',method});
    };
  }
  const middleware = observe({log,key,notify,stats});
  app.use((req,res,next)=>{
    if (!/^\/(api(?:\/|$)|__|health$|ready$)/i.test(req.path)) return next();
    const span = sdk?.startInactiveSpan({name:'FlyMasters request',op:'http.server',forceTransaction:true});
    if (span) res.once('close',()=>span.end());
    return middleware(req,res,next);
  });
  app.get('/health',(_req,res)=>res.json({ok:true}));
  app.get('/ready',async (_req,res)=>{
    const ok = await ready(db);
    res.status(ok ? 200 : 503).json({ok});
  });
  setInterval(()=>stats.flush().forEach(signal=>notify(signal)),300000).unref();
  return async function checkDeadlines() {
    try {
      const {rowCount} = await db.query('SELECT 1 FROM student_erasure WHERE user_id IS NOT NULL AND due_at < now() LIMIT 1');
      if (rowCount) notify('overdue_deletion');
    } catch { notify('deletion_monitor_failed'); }
  };
}
