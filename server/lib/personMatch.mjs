// Serialize intersecting contact keys in stable order until both lead stores commit.
export async function personMatch(db, {email, phone}, except = "") {
  const keys = [email, phone].filter(Boolean).sort();
  if (!keys.length) return null;
  for (const key of keys) await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["person:"+key]);
  const { rows } = await db.query(
    `SELECT id, branch_id, data FROM app_records
       WHERE table_name='student_leads' AND id<>$3 AND coalesce(data->>'merged_into','')=''
         AND (lower(trim(data->>'email'))=$1 OR fm_mobile(data->>'phone')=$2 OR fm_mobile(data->>'whatsapp_number')=$2)
       ORDER BY id LIMIT 2`, [email || null, phone || null, except]);
  return rows.length>1 ? {...rows[0],ambiguous:true} : rows[0];
}

export function duplicateResponse(match, req) {
  const allowed = !match.ambiguous && (req.scope?.allBranches || req.scope?.branchIds?.includes(match.branch_id));
  const caller = allowed && match.data.assigned_telecaller_id === req.user.id && match.data.entity_type !== "student";
  const link = req.user.role === "telecaller" ? (caller ? "/telecaller/leads/" + encodeURIComponent(match.id) : null)
    : allowed ? "/admin/leads/" + encodeURIComponent(match.id) : null;
  return {status:409,error:"Possible duplicate. Check the existing lead or student before continuing.", ...(link ? {link} : {})};
}
