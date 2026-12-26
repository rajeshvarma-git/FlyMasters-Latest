import {prepareCatalogue} from "../lib/catalog/publicSearch.mjs";
import {reportFailure, fail as failRequest} from "../lib/operations.mjs";
import { appLog } from "../lib/log.mjs";
import express from "express";
import busboy from "busboy";
import {pipeline} from "node:stream/promises";
import {once} from "node:events";
import {pool} from "../lib/db.mjs";
import {superAdminAuth} from "../lib/auth.mjs";
import {upload,stage,skip,confirm,preview,reject,transaction} from "../lib/catalog/pipeline.mjs";
import {purgeImport} from "../lib/catalog/purge.mjs";
import {apply,rollback,alias} from "../lib/catalog/apply.mjs";
import {fields} from "../lib/catalog/parser.mjs";

const router=express.Router();

const handle=fn=>async(req,res)=>{
  try {
    const value=await fn(req,res);
    if(!res.headersSent) res.json(value??{ok:true});
  } catch(error) {
    if(res.headersSent) return res.end();
    appLog.error("[catalog]",error.code||"request failed");
    failRequest(res,error.status||400,"request",error,"Catalogue operation failed. Check the file and retry.");
  }
};

let running=false;
export async function drainQueue(){
  if(running) return;
  running=true;
  try {
    for(;;) {
      const job=(await pool.query("SELECT id FROM catalog_imports WHERE status='queued' ORDER BY created_at LIMIT 1")).rows[0];
      if(!job) break;
      try {await stage(pool,job.id);}
      catch {
        await pool.query("UPDATE catalog_imports SET status='failed',error='Parse failed. Check the workbook and upload again.' WHERE id=$1 AND status='queued'",[job.id]);
      }
      // Another worker can hold a row lock during full workbook parsing.
      if((await pool.query("SELECT 1 FROM catalog_imports WHERE id=$1 AND status='queued'",[job.id])).rowCount) break;
    }
  }catch{ appLog.error("[catalog] queue unavailable"); }
  finally{running=false;}
}
router.post("/imports",superAdminAuth,handle(async req=>{
  const dataset=String(req.query.dataset||"").trim();
  if(!dataset) reject("Choose the source dataset.");
  const id=await transaction(pool,async db=>{
    const form=busboy({headers:req.headers,limits:{files:1},defParamCharset:"utf8"});
    let task,extra=false;
    form.on("filesLimit",()=>{extra=true;});
    form.on("file",(_,stream,info)=>{
      const file=String(req.query.path||info.filename||"");
      task=upload(db,stream,{file,dataset,actor:req.user.id,country:req.query.country,priority:req.query.priority});
      task.catch(error=>form.destroy(error));
    });
    await pipeline(req,form);
    if(!task||extra) reject("Upload one file per import.");
    return task;
  });
  void drainQueue();
  return {id};
}));
router.get("/imports",superAdminAuth,handle(async()=>{
  void drainQueue();
  const jobs=await pool.query("SELECT id,file_name,dataset,status,created_at,applied_at,purged_at,counts,priority FROM catalog_imports ORDER BY created_at DESC");
  return {jobs:jobs.rows,fields,showQS:(await pool.query("SELECT show_qs FROM catalog_settings")).rows[0].show_qs};
}));
router.get("/imports/:id",superAdminAuth,handle(async req=>{
  const job=(await pool.query("SELECT * FROM catalog_imports WHERE id=$1",[req.params.id])).rows[0];
  if(!job) reject("Unknown import.");
  return job;
}));
router.post("/imports/:id/confirm",superAdminAuth,handle(req=>confirm(pool,req.params.id,req.body.mapping,req.body)));
router.post("/imports/:id/skip",superAdminAuth,handle(req=>skip(pool,req.params.id)));
router.post("/imports/:id/preview",superAdminAuth,handle(req=>preview(pool,req.params.id,req.body.retire)));
// Only schedule after the write transaction has committed.
const refreshAfter = write => handle(async req => {
  const result = await write(req);
  void prepareCatalogue(pool, error => reportFailure("job_failed", {job:"catalogue_index"}, error), true);
  return result;
});
router.post("/imports/:id/apply",superAdminAuth,refreshAfter(req=>apply(pool,req.params.id,req.body)));
router.post("/imports/:id/purge",superAdminAuth,handle(req=>purgeImport(pool,req)));
router.post("/imports/:id/rollback",superAdminAuth,refreshAfter(req=>rollback(pool,req.params.id)));
router.post("/aliases",superAdminAuth,handle(req=>alias(pool,req.body.target,req.body.name)));
router.post("/ranking-visibility",superAdminAuth,handle(async req=>{
  if(typeof req.body.showQS!=="boolean") reject("Set QS visibility.");
  await pool.query("UPDATE catalog_settings SET show_qs=$1",[req.body.showQS]);
}));
router.get("/universities",superAdminAuth,handle(async req=>(await pool.query(`SELECT id,country,name FROM catalog_universities WHERE active AND name ILIKE $1 ORDER BY name LIMIT 100`,["%"+String(req.query.q||"")+"%"])).rows));
router.get("/programs/:id/sources",superAdminAuth,handle(async req=>(await pool.query(`SELECT file,sheet,row_no,s.status,reasons,raw,mapped,i.dataset,i.status AS batch_status
 FROM catalog_source_rows s JOIN catalog_imports i ON s.import_id=i.id WHERE program_id=$1 ORDER BY i.created_at DESC`,[req.params.id])).rows));
const quote=value=>{
  let s=String(value??"");
  if(/^[\s]*[=+@-]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
};
router.get("/imports/:id/rows",superAdminAuth,handle(async(req,res)=>{
  const csv=req.query.format==="csv";
  const filter=["conflict","rejected","new","updated","unchanged"].includes(req.query.status)?req.query.status:null;
  if(csv){
    res.attachment("catalog-report.csv").type("text/csv");
    res.write("File,Sheet,Row,Country,Status,Reasons,Program ID,Raw,Mapped\r\n");
  }
  let cursor=null;
  do {
    const {rows}=await pool.query(`SELECT file,sheet,row_no,country_code,status,reasons,program_id,raw,mapped
      FROM catalog_source_rows WHERE import_id=$1 AND ($2::text IS NULL OR status=$2)
        AND ($3::text IS NULL OR (sheet,row_no)>($3,$4))
      ORDER BY sheet,row_no LIMIT 500 OFFSET $5`,[req.params.id,filter,cursor?.sheet,cursor?.row_no,csv?0:Math.max(0,Number(req.query.offset)||0)]);
    if(!csv) return rows;
    for(const r of rows){
      const line=[r.file,r.sheet,r.row_no,r.country_code,r.status,r.reasons.join("; "),r.program_id,JSON.stringify(r.raw),JSON.stringify(r.mapped)].map(quote).join(",");
      if(!res.write(line+"\r\n")) await once(res,"drain",{signal:AbortSignal.timeout(30000)});
    }
    cursor=rows.length===500?rows.at(-1):null;
  }while(cursor&&!res.destroyed);
  res.end();
}));
export default router;
