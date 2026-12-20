export function environment(env) {
  const name = (env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_ENVIRONMENT || env.APP_ENV || env.NODE_ENV || 'dev').toLowerCase();
  if (['production','staging'].includes(name)) return name;
  if (env.RAILWAY_ENVIRONMENT_NAME || env.RAILWAY_ENVIRONMENT || env.NODE_ENV === 'production') throw Error('Unknown environment');
  return 'dev';
}
export async function verifyDatabase(db, env) {
  const name = environment(env);
  if (name === 'dev') return;
  const result = await db.query("SELECT current_setting('flymasters.environment',true) AS marker");
  if (result.rows[0]?.marker !== name) throw Error('Database environment mismatch or missing marker');
}

export function windowStats() {
  let count = 0, errors = 0, slow = 0, denied = 0;
  return {
    add(status, duration, branchDenied) {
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
      count = errors = slow = denied = 0;
      return alerts;
    }
  };
}
