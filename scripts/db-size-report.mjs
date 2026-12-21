import pg from "pg";
import {pathToFileURL} from "node:url";

export async function sizeReport(db) {
  const {rows:tables}=await db.query(`SELECT schemaname,relname,pg_total_relation_size(relid)::bigint AS total_bytes
    FROM pg_stat_user_tables WHERE schemaname=current_schema()
    ORDER BY total_bytes DESC LIMIT 15`);
  const quote=s=>'"'+s.replaceAll('"','""')+'"';
  for(const table of tables) {
    table.rows=(await db.query("SELECT count(*) n FROM "+quote(table.schemaname)+"."+quote(table.relname))).rows[0].n;
  }
  const storage=await db.query(`SELECT CASE WHEN left(data_url,5)='data:' AND
    left(data_url,128) ~ '^data:[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+;' THEN split_part(substr(data_url,6,128),';',1)
    ELSE 'other' END AS kind,count(*) AS rows,sum(pg_column_size(data_url)) AS stored_bytes
    FROM app_storage GROUP BY 1 ORDER BY stored_bytes DESC`);
  return {tables,storage:storage.rows};
}

export async function runReport(work,apply=false){
  if(!process.env.DATABASE_URL) throw Error("Set DATABASE_URL explicitly.");
  const db=new pg.Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try {
    await db.query(apply?"BEGIN":"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const result=await work(db);
    await db.query("COMMIT");
    console.log(JSON.stringify(result,null,2));
  } finally {await db.end();}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await runReport(sizeReport);
