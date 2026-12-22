import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { requestTiming, timingLog, timePool } from "../server/lib/requestTiming.mjs";

test("timing opt-in counts pool callbacks and client promises without logging sensitive values", async () => {
  const pool = new EventEmitter();
  const env = process.env.PERF_LOG;
  const print = timingLog.info;
  try {
    delete process.env.PERF_LOG;
    timePool(pool);
    assert.equal(pool.listenerCount("connect"), 0);
    process.env.PERF_LOG = "1";
    timePool(pool);
    const client = {query: async (sql,cb) => cb?.()};
    pool.emit("connect",client);
    const res = new EventEmitter();
    let result;
    timingLog.info = record => {result=record;};
    await requestTiming({method:"GET"},res,async () => {
      for(let i=0;i<6;i++) await client.query("SELECT 'secret'");
      await client.query("SELECT 'secret'",()=>{});
      res.emit("finish");
    });
    assert.equal(result.queries,7);
    assert.equal(result.slowest.length,5);
    assert.ok(result.dbMs>=0 && !JSON.stringify(result).includes("secret"));
  } finally {
    timingLog.info = print;
    if(env===undefined) delete process.env.PERF_LOG;
    else process.env.PERF_LOG=env;
  }
});

test('test-mode pool wait is separate from query duration and never includes arguments',async()=>{
 const original={perf:process.env.PERF_LOG,env:process.env.NODE_ENV,log:timingLog.info};
 try {
   process.env.NODE_ENV='test';
   process.env.PERF_LOG='1';
   const pool=new EventEmitter();
   pool.connect=async()=>new Promise(resolve=>setTimeout(resolve,5));
   timePool(pool);
   let record;
   timingLog.info=r=>{record=r;};
   const res=new EventEmitter();
   await requestTiming({method:'GET'},res,async()=>{await pool.connect();res.emit('finish');});
   assert.ok(record.poolWaitMs>0);
   assert.equal(record.dbMs,0);
 } finally {
   timingLog.info=original.log;
   for(const [key,val] of [['PERF_LOG',original.perf],['NODE_ENV',original.env]])
     if(val===undefined)delete process.env[key];else process.env[key]=val;
 }
});
