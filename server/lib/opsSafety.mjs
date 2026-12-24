import { appLog } from './log.mjs';
export function environment(env) {
  const name = (env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_ENVIRONMENT || env.APP_ENV || env.NODE_ENV || 'dev').toLowerCase();
  if (['production','staging'].includes(name)) return name;
  if (env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_ENVIRONMENT || env.NODE_ENV === 'production') return 'staging';
  return 'dev';
}
export async function verifyDatabase(db, env) {
  const name = environment(env);
  if (name === 'dev') return;
  const result = await db.query("SELECT current_setting('flymasters.environment',true) AS marker");
  if (name === 'production' && !result.rows[0]?.marker) {
    appLog.warn('Production database marker missing. Confirm database ownership and set flymasters.environment.');
    return;
  }
  if (result.rows[0]?.marker !== name) throw Error('Database environment mismatch or missing marker');
}

export function windowStats() {
  let count = 0, errors = 0, slow = 0, denied = 0;
  let slowest;
  const samples=new Map();
  function threshold(key,limit,period,now,emit){
    const recent=(samples.get(key)||[]).filter(t=>now-t<period);
    recent.push(now);
    if(recent.length===limit) emit();
    samples.set(key,recent.slice(-limit));
  }
  return {
    get slowest() { return slowest; },
    add(status, duration, branchDenied, sample, emit=()=>{}, now=Date.now()) {
      if(sample?.route && sample.route!=='unmatched' && duration>3000)
        threshold('slow:'+sample.route,3,300000,now,()=>emit('slow_route'));
      if(sample?.route && [401,403].includes(status))
        threshold(status+':'+sample.route,30,3600000,now,()=>emit('refusal_spike'));
      if (sample && duration>3000 && (!slowest || duration>slowest.duration)) slowest={duration,...sample};
      count++;
      if (status >= 500) errors++;
      if (duration > 3000) slow++;
      if (status === 403 && branchDenied) denied++;
    },
    flush() {
      const alerts = [];
      if (errors > count * 0.02) alerts.push('error_rate');
      if (slow > count * 0.05) alerts.push('slow_api');
      if (denied >= 5) alerts.push('branch_denials');
      slowest=undefined;
      count = errors = slow = denied = 0;
      return alerts;
    }
  };
}
