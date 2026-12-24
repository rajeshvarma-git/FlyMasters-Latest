import pg from 'pg';
import {pathToFileURL} from 'node:url';

// Compatible with the pre-migration database. Identifiers only, no record bodies.
export async function preview(db) {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await db.query("SET LOCAL statement_timeout='30s'");
    const {rows}=await db.query(`WITH cases AS (
      SELECT id,data->>'user_id' uid,branch_id FROM app_records
      WHERE table_name='student_leads' AND coalesce(data->>'merged_into','')=''
      UNION ALL SELECT s.id::text,s.user_id::text,s.branch_id FROM student_leads s
      WHERE NOT EXISTS (SELECT 1 FROM app_records a WHERE a.id=s.id::text AND a.table_name='student_leads')
    ), owners AS (
      SELECT id ref,branch_id FROM cases UNION ALL SELECT uid,branch_id FROM cases WHERE uid<>'' AND uid<>id
    ), work AS (
      SELECT w.table_name kind,w.id,w.branch_id,
        coalesce(nullif(c.data->>'lead_id',''),nullif(c.data->>'student_id',''),nullif(c.data->>'user_id',''),
          nullif(w.data->>'lead_id',''),nullif(w.data->>'student_lead_id',''),
          nullif(w.data->>'student_id',''),nullif(w.data->>'user_id','')) ref
      FROM app_records w LEFT JOIN app_records c ON c.id=w.data->>'conversation_id'
        AND c.table_name=replace(w.table_name,'_messages','_conversations')
      WHERE w.table_name IN ('profiles','applications','application_events','documents','document_versions',
        'document_requests','student_country_document_approvals','student_document_upload_authorizations',
        'university_shortlists','user_favorites','notifications','document_notifications',
        'private_conversations','telecaller_conversations','whatsapp_conversations',
        'private_messages','telecaller_messages','whatsapp_messages')
      UNION ALL SELECT 'sql_documents',id::text,branch_id,user_id::text FROM documents
      UNION ALL SELECT 'sql_shortlists',id::text,branch_id,student_id::text FROM university_shortlists
      UNION ALL SELECT 'student_checklists',id::text,branch_id,student_id FROM student_checklists
      UNION ALL SELECT 'student_payments',id::text,branch_id,coalesce(lead_id,student_id) FROM student_payments
    )
    SELECT kind,w.id,w.branch_id,CASE WHEN count(*)=1 THEN min(o.branch_id::text) END suggested
    FROM work w JOIN owners o ON o.ref=w.ref GROUP BY kind,w.id,w.branch_id
    HAVING count(*)>1 OR bool_or(o.branch_id IS NULL OR w.branch_id IS DISTINCT FROM o.branch_id)
    UNION ALL SELECT 'leave',id::text,branch_id,NULL FROM counselor_leave_requests WHERE branch_id IS NULL
    UNION ALL SELECT 'staff_time',id::text,branch_id,NULL FROM counselor_attendance WHERE branch_id IS NULL
    UNION ALL SELECT 'missing_date',id,branch_id,NULL FROM app_records WHERE created_at IS NULL
    ORDER BY 1,2`);
    const counts={};
    for(const row of rows)counts[row.kind]=(counts[row.kind]||0)+1;
    return {total:rows.length,counts,rows};
  }finally{await db.query('ROLLBACK')}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.length!==2 || !process.env.DATABASE_URL)throw Error('Read-only preview requires DATABASE_URL and no arguments.');
  const client=new pg.Client({connectionString:process.env.DATABASE_URL});
  await client.connect();
  try{console.log(JSON.stringify(await preview(client),null,2))}
  finally{await client.end()}
}
