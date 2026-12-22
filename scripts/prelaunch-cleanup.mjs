// Isolated QA databases only. No names, contact information or signup secrets in output.
import pg from 'pg';
import {pathToFileURL} from 'node:url';

export function options(args,env) {
  const url=new URL(env.DATABASE_URL);
  if (!['postgres:','postgresql:'].includes(url.protocol) || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)
      || url.search || [env.NODE_ENV,env.RAILWAY_ENVIRONMENT_NAME,env.APP_ENV].some(v=>/^prod/i.test(v||'')))
    throw Error('Local non-production database required');
  const apply=args.includes('--apply');
  const backup=args[2];
  if(args.length && !(args.length===1 && args[0]==='--dry-run') &&
     !(args.length===3 && args[0]==='--apply' && args[1]==='--backup-id' && /^[a-z0-9][a-z0-9._-]{0,99}$/i.test(backup)))
    throw Error('Use --apply --backup-id ID after verifying the backup');
  return {apply,backup};
}

export async function inventory(db,apply=false){
  const groups=[
    ['nepalUniversities','catalog_universities',"active AND lower(trim(country))='nepal' AND trim(name) ILIKE 'QA%'","active=false"],
    ['checklists','checklist_templates',"status<>'inactive' AND trim(name) ILIKE 'QA %'","status='inactive'"],
    ['qaStudents','user_roles',`role='student' AND is_active IS NOT FALSE AND EXISTS (
      SELECT FROM app_records p WHERE p.table_name='profiles' AND p.data->>'user_id'=user_roles.user_id
      AND trim(coalesce(nullif(p.data->>'full_name',''),p.data->>'first_name')) ILIKE 'QA%')`,"is_active=false"]
  ];
  const report={};
  for(const [key,table,where,patch] of groups){
    const id=table==='user_roles'?'user_id':'id';
    const sql=apply?`UPDATE ${table} SET ${patch} WHERE ${where} RETURNING ${id} AS id`:
      `SELECT ${id} AS id FROM ${table} WHERE ${where}`;
    report[key]=(await db.query(sql)).rows.map(r=>r.id);
  }
  report.adminSignupCode={configured:Boolean(process.env.ADMIN_SIGNUP_CODE),consumer:'POST /api/auth/signup',
    historicalUses:'No dedicated signup-code audit event. Count unknown.'};
  return report;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const {apply,backup}=options(process.argv.slice(2),process.env);
  const db=new pg.Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try{
    await db.query(apply?'BEGIN':'BEGIN READ ONLY');
    const report=await inventory(db,apply);
    await db.query('COMMIT');
    console.log(JSON.stringify({mode:apply?'deactivate':'preview',backup,...report},null,2));
  }catch(e){await db.query('ROLLBACK');throw e;}
  finally{await db.end();}
}
