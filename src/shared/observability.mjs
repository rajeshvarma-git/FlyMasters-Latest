// Rebuild the envelope. Never forward SDK contexts, exception text, URLs, headers or breadcrumbs.
export const signals = ['manual_test','api_failure','error_rate','slow_api','otp_failure','upload_failure',
  'application_failure','branch_denials','overdue_deletion','deletion_monitor_failed','process_failure',
  'portal_crash','read_failed','message_failed','job_failed','slow_route','data_integrity','refusal_spike'];

export function scrub(value) {
  return String(value ?? '').slice(0,2048)
    .replace(/(?:https?:\/\/|postgres(?:ql)?:\/\/)\S+/ig,'[url]')
    .replace(/\?[^\s]*/g,'')
    .replace(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/gi,'[email]')
    .replace(/\b(?:bearer\s+|(?:access[_-]?token|refresh[_-]?token|token|password|authorization|secret|cookie|api[_-]?key)["']?\s*[:=]\s*["']?(?:bearer\s+)?)[^\s,;]+/gi,'[token]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+|[\w-]{36,}/g,'[token]')
    .replace(/\+?\d(?:[ ().-]*\d){7,14}\b/g,'[phone]')
    .replace(/\b\d{4,6}\b/g,'[otp]')
    .replace(/\S+\.(?:pdf|jpg|jpeg|png|docx?|xlsx?)\b/gi,'[file]')
    .replace(/\b(name|chat|body|document|filename|content|message|text)["']?\s*[:=][\s\S]*/gi,'$1=[redacted]')
    .replace(/[\r\n]+/g,' ').slice(0,512);
}
export function sanitize(event) {
  const tags=event.tags || {};
  const signal=signals.includes(tags.signal) ? tags.signal : 'runtime_error';
  const safe={signal};
  for(const key of ['rule','job','read','kind']) if(/^[a-z][a-z0-9_]{0,55}$/.test(tags[key] || '')) safe[key]=tags[key];
  if(/^\d{1,10}$/.test(String(tags.count))) safe.count=String(tags.count);
  for(const key of ['portal','role','branch']) if(/^[\w-]{1,64}$/.test(tags[key] || '')) safe[key]=tags[key];
  if(/^FM-[a-f0-9]{32}$/.test(tags.ref)) safe.ref=tags.ref;
  if(/^[1-5]\d\d$/.test(tags.status)) safe.status=String(tags.status);
  if(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(tags.method)) safe.method=tags.method;
  if(safe.ref && /^\/[a-zA-Z0-9_:/*.-]+$/.test(tags.route)) safe.route=tags.route;
  const screen=String(event.transaction || '').split(/[?#]/)[0].split('/').find(part=>
    ['documents','dashboard','universities','shortlists','applications','queue','chat','profile','students','leads','settings','notifications','messages','reports','users','login'].includes(part));
  const transaction=safe.method && safe.route ? safe.method+' '+safe.route : (safe.portal || 'web')+' '+(screen || 'screen');
  const clean={event_id:event.event_id,timestamp:event.timestamp,environment:event.environment,
    release:event.release,platform:event.platform,tags:safe,transaction};
  if(/^[a-f0-9]{64}$/.test(event.user?.id)) clean.user={id:event.user.id};
  if(event.type==='transaction') return {...clean,type:'transaction',start_timestamp:event.start_timestamp,
    spans:[],contexts:{trace:{trace_id:event.contexts?.trace?.trace_id,span_id:event.contexts?.trace?.span_id,op:'request'}}};
  const values=event.exception?.values?.map(ex=>({
    type:scrub(ex.type || 'Error'),value:scrub(ex.value),
    stacktrace:{frames:(ex.stacktrace?.frames || []).map(f=>({
      filename:scrub(f.filename?.split(/[?#]/)[0].split(/[\\/]/).pop()),
      function:scrub(f.function),lineno:f.lineno,colno:f.colno,in_app:f.in_app
    }))}
  }));
  if(values?.length) return {...clean,level:'error',exception:{values}};
  return {...clean,level:'error',message:scrub(event.message || signal),fingerprint:[signal,transaction]};
}
export function options(dsn,release,environment) {
  return {dsn, release, environment, tracesSampleRate:0.1, sendDefaultPii:false, maxBreadcrumbs:0,
    beforeSend:sanitize,beforeSendTransaction:sanitize,sendClientReports:false,
    propagateTraceparent:false,tracePropagationTargets:[],autoSessionTracking:false};
}

// Sessions can carry a distinct user ID outside beforeSend. Never forward sessions,
// attachments, logs, dynamic sampling baggage or unexpected future item types.
export function restrictedTransport(factory) {
  return settings => {
    const transport = factory(settings);
    return {
      flush:timeout => transport.flush(timeout),
      send:([header,items])=>{
        const allowed = items.filter(([h])=>h.type==='event' || h.type==='transaction');
        if (!allowed.length) return Promise.resolve({});
        return transport.send([{event_id:header.event_id,sent_at:header.sent_at},allowed]);
      }
    };
  };
}
export function withoutSessions(defaults) {
  return defaults.filter(i=>!i.name.includes('Session'));
}

export function showReference(status,errorName) {
  return status===null ? errorName!=='AbortError' : status>=500 && status<600;
}
