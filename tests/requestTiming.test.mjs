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
