export function databaseBusy(error) {
  return !!error && (error.code === '53300' ||
    /timeout exceeded when trying to connect|connection terminated due to connection timeout|too many clients already|remaining connection slots are reserved/i.test(error.message || ''));
}

export function busyResponse(res) {
  res.setHeader('Retry-After','5');
  res.statusCode=503;
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({error:'Database busy. Please retry in 5 seconds.'}));
}
