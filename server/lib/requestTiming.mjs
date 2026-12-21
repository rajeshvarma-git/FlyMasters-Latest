import pino from "pino";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

export const timingLog = pino({base:null});
const requests = new AsyncLocalStorage();

// Instrument physical clients so transaction queries and pool.query are counted once.
// Log a stable statement ID, never parameters, literal SQL, paths with IDs or bodies.
export function timePool(pool) {
  if (process.env.PERF_LOG !== "1") return;
  pool.on("connect", client => {
    const query = client.query;
    client.query = function (...args) {
      const stats = requests.getStore();
      if (!stats) return query.apply(this, args);
      const sql = String(args[0]?.text || args[0]);
      const start = performance.now();
      const finish = () => {
        const ms = performance.now() - start;
        stats.queries++;
        stats.dbMs += ms;
        stats.slowest.push({ ms: +ms.toFixed(2), statement: createHash("sha256").update(sql).digest("hex").slice(0,12) });
        stats.slowest.sort((a,b) => b.ms-a.ms);
        stats.slowest.length = Math.min(5,stats.slowest.length);
      };
      const callback = args.at(-1);
      if (typeof callback === "function") {
        args[args.length-1] = function (...result) { finish(); return callback.apply(this,result); };
        return query.apply(this,args);
      }
      return query.apply(this,args).finally(finish);
    };
  });
}

export function requestTiming(req,res,next) {
  const stats = { queries:0, dbMs:0, slowest:[] };
  const start = performance.now();
  res.once("finish", () => timingLog.info({
    requestId:res.getHeader?.("X-Request-Id"),
    method:req.method, route:req.route?.path || "other", status:res.statusCode,
    ...stats, dbMs:+stats.dbMs.toFixed(2), elapsedMs:+(performance.now()-start).toFixed(2),
  }));
  return requests.run(stats,next);
}
