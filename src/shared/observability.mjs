// Rebuild the envelope. Never forward SDK contexts, exception text, URLs, headers or breadcrumbs.
export const signals = ['api_failure','error_rate','slow_api','otp_failure','upload_failure',
  'application_failure','branch_denials','overdue_deletion','deletion_monitor_failed','process_failure'];
export function sanitize(event) {
  const tagged = signals.includes(event.tags?.signal) ? event.tags.signal : 'runtime_error';
  const ref = /^FM-[a-f0-9]{32}$/.test(event.tags?.ref) ? event.tags.ref : undefined;
  const clean = {event_id:event.event_id, timestamp:event.timestamp, environment:event.environment,
    release:event.release, platform:event.platform, tags:{signal:tagged,...(ref ? {ref} : {})}};
  if (event.type === 'transaction') return {...clean,type:'transaction',transaction:'FlyMasters request',
    start_timestamp:event.start_timestamp,spans:[],contexts:{trace:{
      trace_id:event.contexts?.trace?.trace_id,span_id:event.contexts?.trace?.span_id,op:'request'}}};
  const frame = event.exception?.values?.[0]?.stacktrace?.frames?.at(-1);
  const line = [frame?.lineno,frame?.colno].filter(Number.isInteger).join('-');
  return {...clean,level:'error',message:tagged,fingerprint:[tagged,/^[a-f0-9]{16}$/.test(event.fingerprint?.[1]) && tagged !== 'runtime_error' ? event.fingerprint[1] : line || 'handled']};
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
