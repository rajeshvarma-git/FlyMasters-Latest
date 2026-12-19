import { createHash } from "node:crypto";
export async function allowedAttempt(db, scope, identity, max = 8) {
  const key = createHash("sha256").update(scope + ":" + identity).digest("hex");
  const {rows} = await db.query(`INSERT INTO auth_attempts AS a VALUES ($1,1,now()+interval '15 minutes')
    ON CONFLICT (bucket) DO UPDATE SET
      attempts=CASE WHEN a.expires_at<=now() THEN 1 ELSE a.attempts+1 END,
      expires_at=CASE WHEN a.expires_at<=now() THEN excluded.expires_at ELSE a.expires_at END
    RETURNING attempts`,[key]);
  if (Math.random()<0.01) await db.query("DELETE FROM auth_attempts WHERE expires_at<=now()");
  return rows[0].attempts <= max;
}
export function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export async function creditSuccess(db, scope, identity) {
  const key = createHash("sha256").update(scope + ":" + identity).digest("hex");
  await db.query("UPDATE auth_attempts SET attempts=greatest(0,attempts-1) WHERE bucket=$1",[key]);
}
