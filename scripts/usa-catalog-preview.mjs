import {pathToFileURL} from 'node:url';
import pg from 'pg';
import {schoolInventorySql} from './prelaunch-cleanup.mjs';

export function mergePlan(rows){
  const blanks=[], schools=new Map();
  for(const row of rows){
    const key=row.name?.replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/gu,'').replace(/\s+/g,' ').toLowerCase();
    if(!key){blanks.push(row);continue;}
    if(!schools.has(key)) schools.set(key,[]);
    schools.get(key).push(row);
  }
  const groups=[];
  for(const rows of schools.values()){
    if(rows.length<2) continue;
    rows.sort((a,b)=>b.student_count-a.student_count||a.id.localeCompare(b.id));
    groups.push({keep:rows[0].id,rows});
  }
  return {blanks,groups};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.slice(2).some(v=>v!=='--dry-run')) throw Error('Preview only. Applying merges is disabled.');
  if(!process.env.DATABASE_URL) throw Error('DATABASE_URL required');
  const db=new pg.Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try{
    await db.query('BEGIN READ ONLY');
    const result=await db.query(schoolInventorySql("active AND (upper(country_code) IN ('US','USA') OR lower(trim(country)) IN ('us','usa','united states','united states of america'))"));
    console.log(JSON.stringify(mergePlan(result.rows),null,2));
  }finally{await db.end();}
}
