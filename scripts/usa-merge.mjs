import pg from 'pg';
import {pathToFileURL} from 'node:url';
import {mergePlan} from './usa-catalog-preview.mjs';
import {schoolInventorySql} from './prelaunch-cleanup.mjs';

// Keep both physical rows. Catalogue readers resolve the old key via the alias view.
export async function mergeUSA(db,{apply=false,keep,duplicate,backup}={}){
 if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(db.connection.stream.remoteAddress))throw Error('Local database only');
 if(apply&&(!backup?.trim()||!keep||!duplicate||keep===duplicate))throw Error('Specify --backup-id, --keep and --duplicate');
 await db.query(apply?'BEGIN ISOLATION LEVEL SERIALIZABLE':'BEGIN READ ONLY');
 try{
  const filter="active AND upper(country_code) IN ('US','USA') AND id IN (SELECT original FROM catalog_school_keys WHERE original=canonical)";
  const plan=mergePlan((await db.query(schoolInventorySql(filter))).rows);
  if(apply){
   if(!plan.groups.some(g=>[keep,duplicate].every(id=>g.rows.some(r=>r.id===id))))throw Error('Not a matching pair');
   const refs=(await db.query("SELECT original,public_id FROM catalog_school_keys WHERE canonical=ANY($1)",[[keep,duplicate]])).rows;
   if(refs.length!==2)throw Error('Review existing aliases first');
   const target=refs.find(r=>r.original===keep).public_id;
   const old=[duplicate,refs.find(r=>r.original===duplicate).public_id];
   await db.query(`INSERT INTO catalog_university_aliases(country_code,normalized,name,university_id)
     SELECT country_code,normalized,name,$1 FROM catalog_universities WHERE id=$2`,[keep,duplicate]);
   await db.query(`UPDATE app_records SET data=jsonb_set(data,'{university_id}',to_jsonb($1::text)),updated_at=now()
     WHERE table_name IN ('applications','university_shortlists','user_favorites','university_programs')
     AND data->>'university_id'=ANY($2::text[])`,[target,old]);
   const check=await db.query('SELECT public_id FROM catalog_school_keys WHERE original=$1',[duplicate]);
   if(check.rows[0]?.public_id!==target)throw Error('Alias verification failed');
  }
  await db.query('COMMIT');
  return {...plan,applied:apply};
 }catch(e){await db.query('ROLLBACK');throw e}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);
 const value=key=>args.includes(key)?args[args.indexOf(key)+1]:undefined;
 const url=new URL(process.env.DATABASE_URL);
 if(url.hostname!=='127.0.0.1'||url.search)throw Error('Use a plain loopback URL');
 const db=new pg.Client({connectionString:url.href});
 await db.connect();
 try{console.log(JSON.stringify(await mergeUSA(db,{apply:args.includes('--apply'),keep:value('--keep'),duplicate:value('--duplicate'),backup:value('--backup-id')})))}
 finally{await db.end()}
}
