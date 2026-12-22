// Read-only proposal. No names or contact data.
import pg from 'pg';
import {staffBranches} from '../server/lib/studentConversion.mjs';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
try {
  await db.query('BEGIN READ ONLY');
  const {rows}=await db.query(`SELECT a.id,s.branch_id,a.data->>'branch_id' AS saved,
    coalesce(a.data->>'converted_by_super_admin_id',a.data->>'converted_by_telecaller_id') AS actor
    FROM app_records a LEFT JOIN student_leads s ON s.id::text=a.id
    WHERE a.table_name='student_leads' AND a.branch_id IS NULL
      AND (a.data->>'entity_type'='student' OR a.data->>'lead_status'='converted')`);
  for(const row of rows){
    const branches=row.actor?await staffBranches(db,row.actor):[];
    const branch=row.branch_id || row.saved || (branches.length===1?branches[0]:null);
    console.log(JSON.stringify({id:row.id,branch_id:branch}));
  }
  await db.query('COMMIT');
} finally {await db.end();}
