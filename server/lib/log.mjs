import pino from 'pino';
import {scrub} from '../../src/shared/observability.mjs';
export function createLogger(sink) {
  const logger=pino({base:{version:process.env.npm_package_version || '1.0.0',
    commit:process.env.RAILWAY_GIT_COMMIT_SHA || process.env.GITHUB_SHA || 'local'}},sink);
  return Object.fromEntries(['log','debug','info','warn','error'].map(method=>[method,(...args)=>{
    const text=args.map(arg=>arg instanceof Error ? arg.message :
      ['string','number','boolean'].includes(typeof arg) ? String(arg) : '').filter(Boolean).join(' ');
    logger[method==='log'?'info':method](scrub(text));
  }]));
}
export const appLog=createLogger();
