-- Preserve message IDs, retry keys, names, timestamps and the original account role.
-- Only reclassify a counselor when the case has evidence of calling work.
WITH candidates AS (
 SELECT m.id, m.data->>'sender_id' AS sender, l.id AS lead,
        activity_time(m.data->>'sent_at',m.created_at) AS sent, l.data AS record
 FROM app_records m JOIN app_records c ON c.table_name='case_conversations'
   AND c.id=m.data->>'conversation_id' AND c.data->>'merged_into' IS NULL
 JOIN app_records l ON l.table_name='student_leads' AND l.data->>'merged_into' IS NULL
   AND (l.id=c.data->>'lead_id' OR (nullif(c.data->>'lead_id','') IS NULL
     AND l.data->>'user_id'=c.data->>'student_user_id'
     AND NOT EXISTS (SELECT 1 FROM app_records x WHERE x.table_name='student_leads'
       AND x.id<>l.id AND x.data->>'user_id'=l.data->>'user_id' AND x.data->>'merged_into' IS NULL)))
 WHERE m.table_name='case_messages' AND m.data->>'sender_role'='counselor'
), proven AS (
 SELECT m.id FROM candidates m WHERE
   EXISTS (SELECT 1 FROM lead_activity a WHERE a.lead_id=m.lead AND a.actor_id=m.sender
     AND a.kind='message' AND a.calling AND a.source_key='case_messages:'||m.id)
   OR (m.sent < coalesce(activity_time(m.record->>'conversion_date',null),
       (SELECT min(occurred_at) FROM lead_activity WHERE lead_id=m.lead AND kind='conversion'),
       CASE WHEN m.record->>'entity_type' IS DISTINCT FROM 'student'
             AND m.record->>'lead_status' IS DISTINCT FROM 'converted' THEN 'infinity'::timestamptz END)
     AND (EXISTS (SELECT 1 FROM lead_activity a WHERE a.lead_id=m.lead AND a.actor_id=m.sender
         AND a.kind IN ('call','conversion') AND a.calling)
       OR (m.record->>'assigned_telecaller_id'=m.sender
         AND activity_time(m.record->>'assigned_telecaller_at',null)<=m.sent)))
)
UPDATE app_records r SET data=r.data||'{"sender_role":"telecaller","original_sender_role":"counselor"}'::jsonb
FROM proven WHERE r.table_name='case_messages' AND r.id=proven.id;

UPDATE lead_activity a SET actor_role='telecaller',calling=true
FROM app_records m WHERE m.table_name='case_messages' AND m.data->>'sender_role'='telecaller'
 AND a.kind='message' AND a.actor_id=m.data->>'sender_id' AND a.actor_role='counselor'
 AND a.source_key='case_messages:'||m.id;

-- The general activity writer looks up the login role. Use the case snapshot for a dual-role sender.
CREATE FUNCTION case_activity_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM app_records m WHERE m.table_name='case_messages'
    AND m.id=substr(NEW.source_key,15) AND m.data->>'sender_id'=NEW.actor_id
    AND m.data->>'sender_role'='telecaller') THEN
   NEW.actor_role:='telecaller';
   NEW.calling:=true;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER case_activity_role BEFORE INSERT ON lead_activity FOR EACH ROW
 WHEN (NEW.kind='message' AND NEW.actor_role='counselor' AND starts_with(NEW.source_key,'case_messages:'))
 EXECUTE FUNCTION case_activity_role();
