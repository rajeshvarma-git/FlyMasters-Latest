import pg from 'pg';
import {pathToFileURL} from 'node:url';
import {activeBranches,placement} from '../server/lib/branchRouting.mjs';

export async function preview(db,args,print=console.log){
  const apply=args.includes('--apply'), index=args.indexOf('--backup-id');
  const backup=args[index+1]?.trim();
  if(apply && (!args.includes('--confirm-production') || index<0 || !backup || backup.startsWith('-')))
    throw Error('Apply requires --backup-id ID and --confirm-production');
  await db.query(apply?'BEGIN ISOLATION LEVEL SERIALIZABLE':'BEGIN READ ONLY');
  try{
    const branches=await activeBranches(db);
    const {rows}=await db.query(`SELECT coalesce(a.id,s.id::text) id,
      coalesce(a.data->>'home_city',to_jsonb(s)->>'home_city') home_city
      FROM (SELECT id,branch_id,data FROM app_records WHERE table_name='student_leads') a
      FULL JOIN student_leads s ON s.id::text=a.id
      WHERE a.branch_id IS NULL AND s.branch_id IS NULL ORDER BY 1`);
    const plan=rows.map(row=>({id:row.id,...placement(branches,row)}));
    print(JSON.stringify({total:plan.length,city_match:plan.filter(r=>r.branch_source==='city_match').length,
      default:plan.filter(r=>r.branch_source==='default').length,unplaced:plan.filter(r=>!r.branch_id).length}));
    for(const row of plan) print(JSON.stringify(row));
    if(apply){
      if(!branches.some(b=>b.is_head_office)) throw Error('Mark a Head Office first');
      for(const row of plan){
        const args=[row.id,row.branch_id,row.branch_source];
        await db.query(`UPDATE app_records SET branch_id=$2,data=data||jsonb_build_object('branch_id',$2::uuid,'branch_source',$3::text)
          WHERE id=$1 AND table_name='student_leads' AND branch_id IS NULL`,args);
        await db.query('UPDATE student_leads SET branch_id=$2,branch_source=$3 WHERE id::text=$1 AND branch_id IS NULL',args);
      }
    }
    await db.query('COMMIT');
    return plan;
  }catch(error){await db.query('ROLLBACK');throw error}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const db=new pg.Client({connectionString:process.env.DATABASE_URL});
  await db.connect();
  try{await preview(db,process.argv.slice(2))}finally{await db.end()}
}
