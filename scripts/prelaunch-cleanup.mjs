// Preview anywhere. Apply only explicitly selected IDs after a verified backup.
import pg from 'pg';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';

export function options(args,env) {
  const url=new URL(env.DATABASE_URL);
  if (!['postgres:','postgresql:'].includes(url.protocol)) throw Error('Expected a PostgreSQL URL');
  const {values,tokens}=parseArgs({args,tokens:true,options:{
    apply:{type:'boolean'},'dry-run':{type:'boolean'},'confirm-production':{type:'boolean'},
    'backup-id':{type:'string'},ids:{type:'string',multiple:true}
  }});
  const apply=Boolean(values.apply);
  if (!apply) return {apply};
  const backup=values['backup-id'];
  if (values['dry-run'] || tokens.filter(t=>t.name==='backup-id').length!==1 ||
      !backup || !/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(backup))
    throw Error('Apply requires --backup-id ID after verifying the backup');
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname) &&
    !url.search && ![env.NODE_ENV,env.RAILWAY_ENVIRONMENT_NAME,env.APP_ENV].some(v=>/^prod/i.test(v||''));
  if (!local && !values['confirm-production']) throw Error('Non-local apply requires --confirm-production');
  const ids=[...new Set((values.ids||[]).flatMap(list=>list.split(',').map(id=>id.trim())))];
  if (!ids.length || ids.some(id=>!id || id.startsWith('-'))) throw Error('Specify --ids ID[,ID...] from the preview');
  return {apply,backup,ids};
}

const nepal="active AND lower(trim(country))='nepal'";
export const schoolInventorySql=countryFilter=>`
 WITH keys AS (
   SELECT id AS university,id AS ref FROM catalog_universities WHERE ${countryFilter}
   UNION SELECT canonical,public_id FROM catalog_school_keys
   UNION SELECT canonical,original FROM catalog_school_keys
   UNION SELECT current_id,old_id FROM catalog_legacy_ids
 ), refs AS (
   SELECT data->>'university_id' AS ref,
          coalesce(nullif(data->>'student_id',''),data->>'user_id') AS student
   FROM app_records WHERE table_name IN ('applications','university_shortlists','user_favorites')
   UNION ALL
   SELECT to_jsonb(s)->>'university_id',s.student_id::text FROM university_shortlists s
 ), students AS (
   SELECT DISTINCT k.university,coalesce(nullif(l.data->>'user_id',''),r.student) AS student
   FROM refs r JOIN keys k USING(ref)
   LEFT JOIN app_records l ON l.table_name='student_leads' AND l.id=r.student
   WHERE nullif(r.student,'') IS NOT NULL
 )
 SELECT u.id,u.name,u.created_at,count(s.student)::int AS student_count
 FROM catalog_universities u LEFT JOIN students s ON s.university=u.id
 WHERE ${countryFilter}
 GROUP BY u.id,u.name,u.created_at ORDER BY u.id`;

const groups=[
    ['nepalUniversities','catalog_universities',nepal,'active=false'],
    ['checklists','checklist_templates',"status<>'inactive' AND trim(name) ILIKE 'QA %'","status='inactive'"],
    ['qaStudents','user_roles',`role='student' AND is_active IS NOT FALSE AND EXISTS (
      SELECT FROM app_records p WHERE p.table_name='profiles' AND p.data->>'user_id'=user_roles.user_id
      AND trim(coalesce(nullif(p.data->>'full_name',''),p.data->>'first_name')) ILIKE 'QA%')`,"is_active=false"]
  ];
export async function inventory(db){
  const report={nepalUniversities:(await db.query(schoolInventorySql(nepal))).rows};
  for(const [key,table,where] of groups.slice(1)){
    const id=table==='user_roles'?'user_id':'id';
    report[key]=(await db.query(`SELECT ${id} AS id FROM ${table} WHERE ${where} ORDER BY 1`)).rows.map(r=>r.id);
  }
  report.adminSignupCode={configured:Boolean(process.env.ADMIN_SIGNUP_CODE),consumer:'POST /api/auth/signup',
    historicalUses:'No dedicated signup-code audit event. Count unknown.'};
  return report;
}

export async function runCleanup(db,{apply,backup,ids},print){
  await db.query(apply?'BEGIN ISOLATION LEVEL REPEATABLE READ':'BEGIN READ ONLY');
  try{
    const report=await inventory(db);
    const counts=Object.fromEntries(groups.map(([key])=>[key,report[key].length]));
    print({mode:'preview',counts,...report});
    const changed={};
    if(apply){
      const candidates=groups.flatMap(([key])=>report[key].map(row=>row.id??row));
      if(ids.some(id=>candidates.filter(value=>value===id).length!==1))
        throw Error('Each selected ID must match exactly one active preview row');
      for(const [key,table,where,patch] of groups){
        const id=table==='user_roles'?'user_id':'id';
        const selected=report[key].map(row=>row.id??row).filter(value=>ids.includes(value));
        if(!selected.length) continue;
        const result=await db.query(`UPDATE ${table} SET ${patch} WHERE (${where})
          AND ${id}::text=ANY($1::text[]) RETURNING ${id} AS id`,[selected]);
        if(result.rowCount!==selected.length) throw Error('Selection changed. Run preview again.');
        changed[key]=result.rows.map(row=>row.id);
      }
    }
    await db.query('COMMIT');
    if(apply) print({mode:'deactivate',backup,...changed});
    return report;
  }catch(e){await db.query('ROLLBACK');throw e;}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const flags=options(process.argv.slice(2),process.env);
  const db=new pg.Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try{await runCleanup(db,flags,row=>console.log(JSON.stringify(row,null,2)));}
  finally{await db.end();}
}
