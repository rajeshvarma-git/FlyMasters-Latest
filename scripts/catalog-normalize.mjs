import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {runReport} from './db-size-report.mjs';

// runReport owns the outer transaction. Keyset batches bound memory and avoid
// re-evaluating the cleanup expressions over rows already processed.
export async function normalizeCatalogue(db,apply=false){
  const result={applied:apply};
  if(apply){
    if(apply!==true) throw Error('Invalid mode');
    await db.query('SELECT revision FROM catalog_settings FOR UPDATE');
    result.run=randomUUID();
  }
  for(const table of ['catalog_universities','catalog_programs']){
    const school=table==='catalog_universities';
    const cols='name=fm_display(name)'+(school?',city=fm_display(city,true)':'');
    const changed='name IS DISTINCT FROM fm_display(name)'+(school?' OR city IS DISTINCT FROM fm_display(city,true)':'');
    if(!apply){
      result[table]=(await db.query('SELECT count(*)::int n FROM '+table+' WHERE '+changed)).rows[0].n;
      continue;
    }
    let cursor=null;
    result[table]=0;
    for(;;){
      const {rows}=await db.query(`WITH batch AS MATERIALIZED (
        SELECT id FROM ${table} WHERE ($1::text IS NULL OR id>$1) ORDER BY id LIMIT 2000 FOR UPDATE
      ), edited AS (
        UPDATE ${table} SET ${cols} WHERE id IN (SELECT id FROM batch) AND (${changed}) RETURNING id
      ) SELECT max(id) AS last,(SELECT count(*)::int FROM edited) AS n FROM batch`,[cursor]);
      if(rows[0].last===null)break;
      cursor=rows[0].last;
      result[table]+=rows[0].n;
    }
  }
  if(apply){
    if(result.catalog_universities+result.catalog_programs)await db.query('UPDATE catalog_settings SET revision=revision+1');
    await db.query(`INSERT INTO audit_log(actor_id,actor_role,action,entity,entity_id,detail)
      VALUES(current_user,'system','catalog.normalize','catalog',$1,$2)`,[result.run,result]);
  }
  return result;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args.length && (args.length!==1 || !['--apply','--dry-run'].includes(args[0])))throw Error('Expected --dry-run or --apply');
  const apply=args[0]==='--apply';
  await runReport(db=>normalizeCatalogue(db,apply),apply);
}
