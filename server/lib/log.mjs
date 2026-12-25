import pino from 'pino';
import {scrub} from '../../src/shared/observability.mjs';
export function createLogger(sink) {
  const logger=pino({base:{version:process.env.npm_package_version || '1.0.0',
    commit:process.env.RAILWAY_GIT_COMMIT_SHA || process.env.GITHUB_SHA || 'local'}},sink);
  const methods=Object.fromEntries(['log','debug','info','warn','error'].map(method=>[method,(...args)=>{
    const text=args.map(arg=>arg instanceof Error ? arg.message :
      ['string','number','boolean'].includes(typeof arg) ? String(arg) : '').filter(Boolean).join(' ');
    logger[method==='log'?'info':method](scrub(text));
  }]));
  // Keep the complete call chain without serializing driver fields or local paths.
  methods.exception=(error,requestId)=>{
    const seen=new Set(), causes=[];
    for(let cause=error;cause && !seen.has(cause);cause=cause.cause){
      seen.add(cause);
      const frames=String(cause.stack || "").split("\n").filter(line=>/^\s+at /.test(line))
        .map(line=>scrub(line.trim().replace(/(?:file:\/\/\/|[A-Za-z]:[\\/]|\/)[^()]*[\\/]/g,"")));
      causes.push({name:scrub(cause.name),message:scrub(cause.message ?? cause),frames});
    }
    logger.error({requestId:scrub(requestId),causes},"Request failed");
  };
  return methods;
}
export const appLog=createLogger();
