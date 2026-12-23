export const cityKey = city => String(city ?? '').replace(/\s+/g,'').toLowerCase();

export function placement(branches, {branch_id,home_city,partner,staff}={}) {
  const active = branches.filter(b=>b.is_active);
  const find = id => active.find(b=>b.id===id);
  const route = (b,branch_source)=>({branch_id:b?.id ?? null,branch_source});
  const fallback = route(active.find(b=>b.is_head_office),'default');
  if (partner !== undefined) return find(partner) ? route(find(partner),'partner') : fallback;
  if (staff !== undefined) return find(staff) ? route(find(staff),'staff') : fallback;
  if (branch_id != null) return find(branch_id) ? route(find(branch_id),'chosen') : null;
  const city = cityKey(home_city);
  const matches = active.filter(b=>city && cityKey(b.city)===city);
  return matches.length===1 ? route(matches[0],'city_match') : fallback;
}
export async function activeBranches(db) {
  return (await db.query('SELECT id,name,city,is_active,is_head_office FROM branches WHERE is_active ORDER BY city,name,id')).rows;
}
export function canMove(role, scope, from, target) {
  if (role==='super_admin') return true;
  const covers = id=>Boolean(id && (scope?.allBranches || scope?.branchIds?.includes(id)));
  if(!covers(from)) return false;
  return role==='admin' ? covers(target.id) : role==='branch_head' && target.is_head_office;
}
export async function staffPlacement(db,req) {
  const branches=await activeBranches(db);
  const ids=req.scope?.allBranches ? req.user.branch_ids || (req.user.branch_id?[req.user.branch_id]:[]) : req.scope?.branchIds || [];
  const options=branches.filter(b=>ids.includes(b.id));
  const selected=req.body.branchId || req.body.branch_id;
  if(selected && !branches.some(b=>b.id===selected && (req.scope?.allBranches || ids.includes(b.id)))) return null;
  if(!selected && options.length>1) return null;
  return placement(branches,{staff:selected || options[0]?.id || req.scope?.branchId || null});
}
export async function overdueRoutes(db,user) {
  if(user.role!=='super_admin') return;
  await db.query(`INSERT INTO alert_queue(user_id,alert_type,title,link,entity_type,entity_id)
    SELECT $1,'routing_overdue','Branch review overdue','/branches','routing',id
    FROM app_records WHERE table_name='student_leads' AND data->>'branch_source'='default'
    AND data->>'branch_confirmed_at' IS NULL AND created_at<=now()-interval '24 hours'
    ON CONFLICT DO NOTHING`,[user.id]);
}
