
// Prefer the current portal record. Never match against stale SQL contact data.
const cases = `WITH records AS (
 SELECT id,branch_id,data FROM app_records WHERE table_name='student_leads'
 UNION ALL SELECT l.id::text,l.branch_id,to_jsonb(l) FROM student_leads l
 WHERE NOT EXISTS (SELECT 1 FROM app_records a WHERE a.table_name='student_leads'
 AND (a.id=l.id::text OR a.data->>'user_id'=l.user_id::text))
)
SELECT r.id,b.id AS source,b.name AS branch, left(data->>'first_name',1)||'***' AS masked,
 data->>'lead_status' AS status, data->>'field_of_interest' AS field,
 data->'preferred_countries' AS countries, data->>'lead_stage' AS stage
FROM records r JOIN branches b ON b.id=r.branch_id AND b.is_active
WHERE coalesce(data->>'merged_into','')=''`;

function lookup(input) {
  const q = String(input || "").trim();
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q) && q.length <= 254)
    return ["lower(trim(data->>'email'))=$1",q.toLowerCase()];
  if (/^\+?[0-9 ()-]+$/.test(q)) {
    const digits = q.replace(/\D/g,"");
    if (digits.length < 10 || digits.length > 15) return;
    const phone = "regexp_replace(data->>'phone','[^0-9]','','g')";
    return [`(CASE WHEN length(${phone})=10 THEN '91'||${phone} ELSE ${phone} END)=$1`,
      digits.length===10 ? "91"+digits : digits];
  }
  if (/^[\w-]{6,80}$/.test(q)) return ["(data->>'user_id'=$1 OR data->>'student_id'=$1)",q];
}

async function notify(db,row,state) {
  // One inbox record per distinct login, including managers covering both branches.
  await db.query(`INSERT INTO app_records(id,table_name,data)
    SELECT id::text,'notifications',jsonb_build_object('id',id,'user_id',uid,'is_read',false,
      'created_at',now(),'title','Cross-branch access','message',$3::text)
    FROM (SELECT DISTINCT u.user_id AS uid FROM user_roles u LEFT JOIN user_branches m ON m.user_id=u.user_id
      WHERE u.is_active IS DISTINCT FROM false AND (u.role='super_admin' OR
        (u.role IN ('admin','branch_head') AND (u.user_id=$1 OR m.branch_id=ANY($2::uuid[]) OR u.branch_id=ANY($2::uuid[]))))) audience
    CROSS JOIN LATERAL (SELECT gen_random_uuid() AS id WHERE uid IS NOT NULL) ids`,
    [row.requester,[row.home,row.source],"Case access "+state+" · "+row.id.slice(0,8)]);
}

export function registerCaseAccess(router, auth, { withTransaction, auditOn, safely, isUuid }) {
  router.post("/api/case-access", auth, safely(async (req,res) => {
    res.set("Cache-Control","no-store");
    const {action,id,query} = req.body || {};
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    const root = req.user.role === "super_admin";
    const uid = req.user.id;
    const deny = (status,error) => ({status,body:{error}});
    const ok = body => ({status:200,body});
    if (!root && (req.user.role !== "admin" || req.scope.allBranches))
      return res.status(403).json({error:"Use your existing branch access."});
    const result = await withTransaction(async db => {
      const log = (event,row,detail={}) => auditOn(db,req,"case."+event,"case_access",row.id,
        { requester:row.requester, source:row.source, home:row.home, lead:row.lead, ...detail });
      const expired = await db.query(`UPDATE case_access SET state='expired'
        WHERE state='approved' AND expires_at<=now() AND ($1 OR requester=$2) RETURNING *`,[root,uid]);
      for (const row of expired.rows) await log("expired",row,{expiresAt:row.expires_at});
      if (action==="list") {
        const {rows} = await db.query(`SELECT c.id,c.state,c.reason,c.expires_at,b.name AS branch,
          h.name AS origin,u.email AS requester,left(c.id::text,8) AS reference,c.lead
          FROM case_access c JOIN branches b ON b.id=c.source JOIN branches h ON h.id=c.home
          JOIN auth_users u ON u.id=c.requester
          WHERE (c.state IN ('pending','approved') OR (c.state!='lookup' AND c.created_at>now()-interval '30 days')) AND ($1 OR (requester=$2 AND home=ANY($3::uuid[])))
          ORDER BY (c.state='pending') DESC,(c.state='approved') DESC, c.created_at DESC`,
          [root,uid,req.scope.branchIds]);
        return ok({rows:root ? rows : rows.map(({lead,requester,...item})=>item)});
      }
      if (action==="search" && !root) {
        const match = lookup(query);
        if (!match) return deny(400,"Enter an exact phone, email or student ID.");
        await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",["case:"+uid]);
        const rate = await db.query("SELECT count(*) FROM case_access WHERE requester=$1 AND created_at>now()-interval '1 minute'",[uid]);
        if (+rate.rows[0].count>=10) return deny(429,"Search limit reached. Try again in one minute.");
        const found = await db.query(cases+" AND ("+match[0]+") AND NOT (b.id=ANY($2::uuid[])) AND NOT EXISTS (SELECT 1 FROM eligible_branch_coverage v WHERE v.cover_id=$3 AND v.branch_id=b.id AND v.status='approved' AND v.starts_at<=now() AND v.ends_at>now()) LIMIT 2",[match[1],req.scope.branchIds,uid]);
        const hit = found.rowCount===1 ? found.rows[0] : null;
        const {rows:[ticket]} = await db.query(`INSERT INTO case_access(requester,home,source,lead,state)
          VALUES($1,$2,$3,$4,'lookup') RETURNING *`,[uid,req.scope.branchIds[0],hit?.source,hit?.id]);
        await log("lookup",ticket,{matches:found.rowCount});
        if (!hit) return deny(found.rowCount ? 409 : 404,found.rowCount ? "Multiple matches. Ask Super Admin to review." : "No match outside your branches.");
        return ok({id:ticket.id,masked:hit.masked || "***",branch:hit.branch,status:hit.status});
      }
      if (!isUuid(id)) return deny(400,"Invalid request.");
      const {rows:[row]} = await db.query("SELECT *,expires_at>clock_timestamp() AS valid,created_at>clock_timestamp()-interval '10 minutes' AS fresh FROM case_access WHERE id=$1 FOR UPDATE",[id]);
      if (!row || (!root && (row.requester!==uid || !req.scope.branchIds.includes(row.home) || req.scope.branchIds.includes(row.source))))
        return deny(403,"Unavailable.");
      const transition = {request:["lookup","pending"], approve:["pending","approved"], deny:["pending","denied"], revoke:["approved","revoked"]};
      if (action==="read" && !root) {
        if (row.state!=="approved" || !row.valid) return deny(403,"Access unavailable.");
      } else {
        if (!Object.hasOwn(transition,action) || root===(action==="request") || (root && row.requester===uid)) return deny(403,"Unavailable.");
        if (row.state!==transition[action][0] || (action==="request" && !row.fresh)) return deny(409,"Request changed or lookup expired. Refresh.");
        if (!reason || reason.length>500) return deny(400,"A reason of up to 500 characters is required.");
      }
      if (["request","approve","read"].includes(action)) {
        const {rows:[live]} = await db.query(cases+" AND r.id=$1 AND b.id=$2",[row.lead,row.source]);
        if (!live) return deny(409,"Case changed. Search again.");
        if (action==="read") {
          await log("read",row);
          const {masked,status,field,countries,stage} = live;
          return ok({masked,status,field,countries,stage});
        }
      }
      const state = transition[action][1];
      if (action==="request") {
        await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",["case:"+uid]);
        if ((await db.query("SELECT 1 FROM case_access WHERE requester=$1 AND lead=$2 AND state IN ('pending','approved')",[uid,row.lead])).rowCount)
          return deny(409,"An open request already exists.");
      }
      const {rows:[saved]} = await db.query(`UPDATE case_access SET state=$2,
        reason=CASE WHEN $2='pending' THEN $3 ELSE reason END,
        expires_at=CASE WHEN $2='approved' THEN now()+interval '24 hours' ELSE expires_at END
        WHERE id=$1 RETURNING *`,[id,state,reason]);
      await log(state,saved,{reason,expiresAt:saved.expires_at});
      await notify(db,saved,state);
      return ok({state});
    });
    res.status(result.status).json(result.body);
  }));
}
