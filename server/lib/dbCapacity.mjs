export function databaseBusy(error) {
  const seen = new Set();
  for (let cause=error; cause && !seen.has(cause); cause=cause.cause) {
    seen.add(cause);
    if (['53300','57P03'].includes(cause.code) ||
    /timeout exceeded when trying to connect|connection terminated due to connection timeout|too many clients already|remaining connection slots are reserved/i.test(cause.message || '')) return true;
  }
  return false;
}

export function busyResponse(res) {
  res.setHeader('Retry-After','5');
  res.statusCode=503;
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({error:'Database busy. Please retry in 5 seconds.'}));
}

// Hold distinct connections until the whole batch is ready. A burst of parallel
// connects on a cold host can exhaust the driver's acquisition timeout.
export async function warmPools(staff,student) {
  const clients=[];
  try {
    for (const [db,limit] of [[staff,10],[student,5]]) {
      const count=Math.min(limit,db.options.max);
      for(let i=0;i<count;i+=2){
        const batch=await Promise.allSettled(Array.from({length:Math.min(2,count-i)}, async()=>{
          const client=await db.connect();
          clients.push(client);
          await client.query('SELECT 1');
        }));
        const failed=batch.find(r=>r.status==='rejected');
        if(failed)throw failed.reason;
      }
    }
  }finally{
    for(const client of clients)client.release();
  }
}

/**
 * Warm-up makes the first requests fast. It is never a reason to keep the site down: after three tries the server
 * starts anyway, connections open on demand, and /ready still checks the database itself.
 */
export async function prepareConnections(staff,student,{warn=()=>{},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),tries=3}={}) {
  for(let attempt=1;attempt<=tries;attempt++){
    try{
      await warmPools(staff,student);
      return true;
    }catch(error){
      warn('Connection warm-up '+attempt+' of '+tries+' failed: '+(error.message||error));
      if(attempt<tries)await wait(1000*attempt);
    }
  }
  return false;
}
