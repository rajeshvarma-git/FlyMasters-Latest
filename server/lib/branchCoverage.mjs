import {UserFacingError} from "./UserFacingError.mjs";
import {fail as failRequest} from "./operations.mjs";
import { randomUUID } from "node:crypto";
import { pool, withTransaction, jsonUpsert } from "./db.mjs";
import { auditOn, branchAdminAuth } from "./auth.mjs";
import { adminScopeEnforced } from "./accessScope.mjs";

function check(value, message, status=409) {
  if (!value) throw Object.assign(new UserFacingError(message),{status});
}
const clean = value => typeof value==="string" ? value.trim() : "";
const validId = value => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const system = {headers:{}};

async function record(db,req,row,reason) {
  const {rows:[branch]}=await db.query("SELECT name FROM branches WHERE id=$1",[row.branch_id]);
  const detail={branch:branch.name,absent:row.absent_id,cover:row.cover_id,role:row.role,
    starts:row.starts_at,ends:row.ends_at,reason};
  await auditOn(db,{user:{...req.user,branch_id:row.branch_id},headers:req.headers,ip:req.ip},"coverage."+row.status,"branch_coverage",row.id,detail);
  // One notification per login even for a manager who is also a participant.
  const {rows}=await db.query(`SELECT DISTINCT r.user_id FROM user_roles r
    LEFT JOIN user_branches m ON m.user_id=r.user_id
    WHERE r.is_active AND (r.role='super_admin' OR (r.role IN ('admin','branch_head') AND
      (r.user_id=ANY($1) OR ($2 AND m.branch_id=$3))))`,
    [[row.requester,row.absent_id,row.cover_id],row.status!=="pending",row.branch_id]);
  await db.query(`UPDATE app_records SET data=data || '{"is_read":true}'::jsonb
    WHERE table_name='notifications' AND data->>'coverage_id'=$1 AND data->>'is_read'='false'`,[row.id]);
  for(const {user_id} of rows) {
    await jsonUpsert("notifications",{id:randomUUID(),user_id,coverage_id:row.id,is_read:false,
      title:"Temporary branch coverage · "+row.status,
      message:branch.name+" · "+row.role.replace("_"," ")+" · "+row.id.slice(0,8),
      action_url:"/branch-coverage"},{client:db,branchId:row.branch_id});
  }
}

// A row can only leave an open state once, even when several server replicas run the sweep.
export async function sweepCoverage() {
  await withTransaction(async db=>{
    const {rows}=await db.query(`UPDATE branch_coverage c SET status=CASE WHEN ends_at<=now() THEN 'expired' ELSE 'revoked' END
      WHERE status IN ('pending','approved') AND (ends_at<=now() OR
        NOT EXISTS (SELECT 1 FROM eligible_branch_coverage v WHERE v.id=c.id)) RETURNING *`);
    for(const row of rows) await record(db,system,row,row.status==="expired"?"End time reached":"Eligibility changed");
  });
}

// Opt in only on CRM casework routes. Administrative and financial routes use permanent scope.
export async function coverScope(req,res,next) {
  if(req.scope.allBranches || !["admin","branch_head"].includes(req.user.role)) return next();
  try {
    const path=req.route?.path || req.path || "";
    const state=path==="/api/state";
    const active=await withTransaction(async db=>{
      const {rows}=await db.query(`SELECT v.id,v.branch_id,v.branch_name,v.ends_at
        FROM eligible_branch_coverage v JOIN branch_coverage c ON c.id=v.id
        WHERE v.cover_id=$1 AND v.role=$2 AND v.status='approved' AND c.status='approved'
        AND v.starts_at<=clock_timestamp() AND v.ends_at>clock_timestamp() FOR UPDATE OF c`,[req.user.id,req.user.role]);
      if(rows.length && !state) {
        const table=path.includes("/documents/")?"documents":
          path.includes("/applications/")?"applications":"student_leads";
        const {rows:matches}=await db.query(`SELECT branch_id FROM app_records WHERE table_name=$1
          AND (id=$2 OR ($3 AND data->>'user_id'=$2))
          UNION SELECT branch_id FROM student_leads WHERE $1='student_leads' AND id::text=$2
          UNION SELECT branch_id FROM documents WHERE $1='documents' AND id::text=$2`,
          [table,req.params.id,path.includes("/students/")]);
        if(!matches.some(m=>m.branch_id===rows[0].branch_id)) return [];
      }
      for(const row of rows) {
        // Group five-second dashboard polls into one activity entry per five minutes.
        if(state && !(await db.query(`UPDATE branch_coverage SET last_seen=now() WHERE id=$1
          AND (last_seen IS NULL OR last_seen<now()-interval '5 minutes')`,[row.id])).rowCount) continue;
        await auditOn(db,{headers:req.headers,ip:req.ip,user:{...req.user,branch_id:row.branch_id}},state?"coverage.view":"coverage.operation","branch_coverage",row.id,
          {branch:row.branch_name,route:req.method+" "+path,target:req.params.id || null});
      }
      return rows;
    });
    if(active.length) {
      req.permanentScope=req.scope;
      req.coverage=active;
      req.scope={...req.scope,branchIds:[...new Set([...req.scope.branchIds,...active.map(r=>r.branch_id)])]};
      res.set("Cache-Control","no-store");
    }
    next();
  } catch { res.status(503).json({error:"Could not verify coverage."}); }
}

export function registerCoverage(router) {
  router.post("/api/branch-coverage",branchAdminAuth,async(req,res)=>{
    res.set("Cache-Control","no-store");
    const {action,id,branchId,startsAt,endsAt}=req.body || {};
    const reason=clean(req.body?.reason);
    const root=req.user.role==="super_admin";
    const uid=req.user.id;
    try {
      await sweepCoverage();
      if(action==="list") {
        const {rows}=await pool.query(`SELECT c.*,b.name AS branch_name,a.email AS absent,g.email AS substitute,
            u.email AS requested_by FROM branch_coverage c JOIN branches b ON b.id=c.branch_id
            LEFT JOIN auth_users a ON a.id=c.absent_id LEFT JOIN auth_users g ON g.id=c.cover_id
            LEFT JOIN auth_users u ON u.id=c.requester
            WHERE ($1 OR $2 IN (c.requester,c.cover_id,c.absent_id))
            AND (c.status IN ('pending','approved') OR c.created_at>now()-interval '30 days')
            ORDER BY c.created_at DESC`,[root,uid]);
        return res.json({rows,adminEnforced:adminScopeEnforced()});
      }
      check(reason && reason.length<=500,"Enter a reason of up to 500 characters.",400);
      check(root || action==="request","Super Admin approval required.",403);
      const result=await withTransaction(async db=>{
        if(action==="request" || action==="grant") {
          check(root ? action==="grant" : action==="request","Invalid action.",403);
          check(validId(branchId) && (root || req.user.branch_ids.includes(branchId)),"Select your permanent branch.",403);
          const start=startsAt ? new Date(startsAt) : new Date();
          const end=new Date(endsAt);
          check(end>start && end>Date.now() && start.getTime()>=Date.now()-60000 && end-start<=30*86400000,
            "Choose a future end time within 30 days of the start.",400);
          const absent=clean(req.body.absent).toLowerCase(), substitute=clean(req.body.substitute).toLowerCase();
          check(absent && substitute && absent!==substitute,"Enter two different work emails.",400);
          const {rows}=await db.query(`SELECT r.user_id,lower(u.email) AS email,r.role FROM user_roles r
            JOIN auth_users u ON u.id=r.user_id WHERE lower(u.email)=ANY($1) AND r.is_active
            AND r.role IN ('admin','branch_head') ORDER BY r.user_id FOR SHARE OF r`,[[absent,substitute]]);
          const a=rows.find(r=>r.email===absent),g=rows.find(r=>r.email===substitute);
          check(rows.length===2 && a && g && a.role===g.role && (root || a.user_id===uid || req.user.role==="admin"),
            "Check the two managers, their roles and branch assignments.");
          check(g.role!=="admin" || adminScopeEnforced(),"Admin access is already global. Enable branch enforcement before granting Admin coverage.");
          for(const r of rows) await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",["cover:"+r.user_id]);
          const conflict=await db.query(`SELECT 1 FROM branch_coverage WHERE status IN ('pending','approved')
            AND (absent_id=ANY($1) OR cover_id=ANY($1)) AND starts_at<$3 AND ends_at>$2`,[[a.user_id,g.user_id],start,end]);
          check(!conflict.rowCount,"One manager already has an overlapping request or assignment.");
          const {rows:[row]}=await db.query(`INSERT INTO branch_coverage
            (branch_id,absent_id,cover_id,role,requester,reason,starts_at,ends_at,status)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
            [branchId,a.user_id,g.user_id,g.role,uid,reason,start,end,root?"approved":"pending"]);
          check((await db.query("SELECT 1 FROM eligible_branch_coverage WHERE id=$1",[row.id])).rowCount,
            "The absent manager must belong to this branch and the substitute must work outside it.");
          await record(db,req,row,reason);
          return row;
        }
        const transitions=new Map([["approve",["pending","approved"]],["deny",["pending","denied"]],["revoke",["approved","revoked"]]]);
        check(validId(id) && transitions.has(action),"Invalid decision.",400);
        const [before,after]=transitions.get(action);
        const {rows:[row]}=await db.query(`UPDATE branch_coverage SET status=$2
          WHERE id=$1 AND status=$3 AND ends_at>clock_timestamp() RETURNING *`,[id,after,before]);
        check(row,"Coverage changed or ended. Refresh the list.");
        if(action==="approve") {
          check(row.requester!==uid && row.cover_id!==uid,"Another Super Admin must approve.",403);
          check(row.role!=="admin" || adminScopeEnforced(),"Admin access is already global.");
          check((await db.query(`SELECT 1 FROM eligible_branch_coverage c JOIN user_roles r ON c.requester=r.user_id
            JOIN user_branches m ON m.user_id=r.user_id AND m.branch_id=c.branch_id
            WHERE c.id=$1 AND r.is_active AND (r.role='admin' OR (r.role='branch_head' AND c.absent_id=r.user_id))`,[id])).rowCount,
            "Role or branch assignments have changed.");
        }
        await record(db,req,row,reason);
        return row;
      });
      res.json({id:result.id,status:result.status});
    } catch(error) {
      failRequest(res,error.status || 500,"request",error,"Coverage could not be saved. Please refresh.");
    }
  });
}
