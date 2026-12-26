// One aggregate per rule. No record leaves the database.
export const rules={
  ambiguous_branch: `SELECT count(*) FROM (
    SELECT uid FROM (
      SELECT data->>'user_id' uid,branch_id FROM app_records WHERE table_name='student_leads'
        AND coalesce(data->>'merged_into','')=''
      UNION ALL SELECT s.user_id::text,s.branch_id FROM student_leads s
        WHERE NOT EXISTS (SELECT 1 FROM app_records a WHERE a.id=s.id::text AND a.table_name='student_leads')
    ) cases WHERE nullif(uid,'') IS NOT NULL GROUP BY uid
    HAVING count(DISTINCT coalesce(branch_id::text,''))>1
  ) conflicts`,
  work_branch: `SELECT count(*) FROM app_records w JOIN (
      SELECT id identity_key,branch_id,table_name FROM app_records WHERE table_name='student_leads'
      UNION SELECT data->>'user_id',branch_id,table_name FROM app_records WHERE table_name='student_leads'
    ) s
    ON s.table_name='student_leads' AND coalesce(nullif(w.data->>'lead_id',''),w.data->>'student_lead_id',
      w.data->>'student_id',w.data->>'user_id')=s.identity_key
    WHERE w.table_name IN ('applications','university_shortlists','notifications','whatsapp_conversations','document_requests','documents')
    AND (w.branch_id IS NULL OR w.branch_id IS DISTINCT FROM s.branch_id)`,
  missing_date: `SELECT count(*) FROM app_records WHERE table_name IN
    ('applications','notifications','university_shortlists','document_requests','whatsapp_messages')
    AND created_at IS NULL`,
  leave_branch: 'SELECT count(*) FROM counselor_leave_requests WHERE branch_id IS NULL',
  lead_contact: `SELECT count(*) FROM app_records WHERE table_name='student_leads'
    AND coalesce(data->>'entity_type','lead')='lead'
    AND lower(coalesce(data->>'status','')) NOT IN ('converted','closed','lost')
    AND (trim(concat_ws(' ',data->>'name',data->>'full_name',data->>'first_name',data->>'last_name'))=''
      OR length(regexp_replace(coalesce(data->>'phone',''),'[^0-9]','','g')) NOT BETWEEN 10 AND 15)`,
  application_details: `SELECT count(*) FROM app_records WHERE table_name='applications'
    AND (data->>'status'='submitted_to_university' OR data->>'submitted_at' IS NOT NULL)
    AND (trim(concat_ws(' ',data->>'course',data->>'course_name',data->>'program_name'))=''
      OR trim(concat_ws(' ',data->>'intake',data->>'intake_term'))='')`,
  country_checklist: `SELECT count(*) FROM (SELECT DISTINCT lower(trim(country)) country FROM catalog_universities WHERE active) c
    WHERE NOT EXISTS (SELECT 1 FROM checklist_templates t JOIN checklist_template_items i ON i.template_id=t.id
      WHERE t.status='active' AND lower(trim(t.country)) IN ('all',c.country) AND i.requirement='mandatory')`,
  university_name: `SELECT count(*) FROM catalog_universities WHERE active
    AND (trim(name)='' OR left(trim(name),1) IN (chr(34),chr(39)))`,
  course_level: `SELECT count(*) FROM catalog_programs WHERE active AND lower(trim(level)) IN ('','unknown','other','n/a','not provided')`,
  automation_template: `SELECT count(*) FROM communication_rules r WHERE r.is_active AND NOT EXISTS
    (SELECT 1 FROM message_templates t WHERE t.id=r.template_id AND t.status='active')`,
  closed_branch: `SELECT count(*) FROM user_roles u JOIN branches b ON b.id=u.branch_id WHERE u.is_active AND NOT b.is_active`
};

export function integrityCheck(pool,notify){

  let running=false;
  return async ()=>{
    if(running)return;
    running=true;
    let db;
    try{
      db=await pool.connect();
      await db.query("BEGIN");
      await db.query("SET LOCAL statement_timeout='4s'");
      for(const [rule,sql] of Object.entries(rules)){
        await db.query('SAVEPOINT check_rule');
        try{
          const count=Number((await db.query(sql)).rows[0].count);
          // Persist only the aggregate. Lock the baseline across overlapping deploys.
          const key='integrity:'+rule;
          await db.query("INSERT INTO app_records(id,table_name,data) VALUES ($1,'integrity_counts','{}') ON CONFLICT DO NOTHING",[key]);
          const previous=await db.query("SELECT data->>'count' AS count FROM app_records WHERE id=$1 AND table_name='integrity_counts' FOR UPDATE",[key]);
          const prior=Number(previous.rows[0]?.count||0);
          if(count!==prior) {
            await db.query("UPDATE app_records SET data=jsonb_build_object('count',$2::int),updated_at=now() WHERE id=$1 AND table_name='integrity_counts'",[key,count]);
            if(count>prior) notify('data_integrity',{rule,count:String(count)});
          }
        }catch(error){
          notify('job_failed',{job:'integrity',rule},error);
          await db.query('ROLLBACK TO check_rule');
        }
        await db.query('RELEASE check_rule');
      }
      await db.query('COMMIT');
    }catch(error){
      if(db) await db.query('ROLLBACK').catch(()=>{});
      notify('job_failed',{job:'integrity'},error);
    }finally{db?.release();running=false;}
  };
}
