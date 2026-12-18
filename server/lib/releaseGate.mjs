// Before any feature router, including aliases. Existing authorization still runs
// on every available route. No release switch can grant a role extra access.
export function releaseGate(req,res,next) {
  const path = req.path.toLowerCase().replace(/\/+$/, "");
  const body = req.body || {};
  const deferred = /^\/api\/(finance|partners|partner\/commissions|alerts\/availability|outreach|visa|salary)(\/|$)/.test(path);
  const status = /^\/api\/students\/[^/]+\/status$/.test(path) &&
    ("visa_status" in body || String(body.application_status).trim().toLowerCase()==="enrolled");
  const vocabulary = path.startsWith("/api/config/statuses") && req.method!=="GET" &&
    (["visa","commission_visibility"].includes(body.kind) || String(body.code || body.label).trim().toLowerCase()==="enrolled");
  if (deferred || status || vocabulary) return res.status(403).json({code:"COMING_SOON",error:"Planned for Phase 2."});
  return next();
}
