import {pathToFileURL} from "node:url";
import {runReport} from "./db-size-report.mjs";
import {createHash} from "node:crypto";

export async function normalizeCatalogue(db,approval){
  const result={}, updates=[];
  if(approval) await db.query("SELECT revision FROM catalog_settings FOR UPDATE");
  const digest=createHash("sha256");
  for(const table of ["catalog_universities","catalog_programs"]){
    const columns="name=fm_display(name)"+(table==="catalog_universities"?",city=fm_display(city,true)":"");
    const changed="name IS DISTINCT FROM fm_display(name)"+(table==="catalog_universities"?" OR city IS DISTINCT FROM fm_display(city,true)":"");
    const {rows}=await db.query("SELECT count(*)::int n,md5(string_agg(md5(id||name||coalesce("+
      (table==="catalog_universities"?"city":"null::text")+",'')),'' ORDER BY id)) signature FROM "+table+" WHERE "+changed);
    result[table]=rows[0].n;
    digest.update(JSON.stringify(rows[0]));
    if(approval && rows[0].n) updates.push("UPDATE "+table+" SET "+columns+" WHERE "+changed);
  }
  const preview=digest.digest("hex");
  if(approval && approval!==preview) throw Error("Preview changed. Run dry run again.");
  for(const statement of updates) await db.query(statement);
  if(approval) await db.query("UPDATE catalog_settings SET revision=revision+1");
  return {...result,preview,applied:Boolean(approval)};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const approval=process.argv[2]==="--apply" ? process.argv[3] : undefined;
  if(approval && !/^[a-f0-9]{64}$/.test(approval)) throw Error("Use the dry-run preview hash.");
  await runReport(db=>normalizeCatalogue(db,approval),Boolean(approval));
}
