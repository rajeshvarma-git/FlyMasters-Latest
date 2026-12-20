-- Stable lead key across conversion. No cascading staff or case deletion.
CREATE TABLE lead_activity (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 lead_id text NOT NULL, branch_id uuid, kind text NOT NULL,
 actor_id text, actor_name text NOT NULL, actor_role text NOT NULL,
 occurred_at timestamptz NOT NULL, detail jsonb NOT NULL DEFAULT '{}',
 source_key text UNIQUE, calling boolean NOT NULL DEFAULT false
);
CREATE INDEX activity_timeline ON lead_activity(lead_id,occurred_at DESC,id DESC);
CREATE INDEX activity_credit ON lead_activity(actor_id,kind,lead_id);
CREATE INDEX activity_case_thread ON app_records((data->>'conversation_id')) WHERE table_name='case_messages';

CREATE FUNCTION activity_name(who text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce(
  (SELECT coalesce(nullif(trim(concat_ws(' ',user_metadata->>'first_name',user_metadata->>'last_name')),''),
    nullif(user_metadata->>'full_name',''),nullif(user_metadata->>'name',''))
   FROM auth_users WHERE id=who),
  (SELECT nullif(trim(concat_ws(' ',data->>'first_name',data->>'last_name')),'')
    FROM app_records WHERE table_name='profiles' AND data->>'user_id'=who LIMIT 1),
  (SELECT nullif(trim(concat_ws(' ',first_name,last_name)),'') FROM counselor_users WHERE id::text=who),
  (SELECT split_part(email,'@',1) FROM auth_users WHERE id=who))
$$;

CREATE FUNCTION activity_time(stamp text, fallback timestamptz) RETURNS timestamptz LANGUAGE plpgsql AS $$
BEGIN RETURN coalesce(stamp::timestamptz,fallback);
EXCEPTION WHEN data_exception THEN RETURN fallback; END $$;

CREATE FUNCTION activity_add(lid text, branch uuid, event text, who text, actor text, stamp timestamptz,
 info jsonb, source text DEFAULT NULL, caller boolean DEFAULT false, label text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql AS $$
DECLARE role_name text;
BEGIN
 IF lid IS NULL THEN RETURN; END IF;
 role_name:=coalesce(nullif(actor,''),(SELECT role FROM user_roles WHERE user_id=who),'unknown');
 INSERT INTO lead_activity(lead_id,branch_id,kind,actor_id,actor_name,actor_role,occurred_at,detail,source_key,calling)
 VALUES(lid,branch,event,who,coalesce(nullif(label,''),activity_name(who),
    CASE WHEN role_name='ai' THEN 'Advisor' WHEN role_name='system' THEN 'System'
         WHEN role_name='student' THEN 'Student' ELSE 'Unknown actor' END),
    role_name,stamp,jsonb_strip_nulls(info),source,coalesce(caller,false))
 ON CONFLICT(source_key) DO NOTHING;
END $$;

CREATE FUNCTION activity_call(r app_records) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d jsonb:=r.data; at_time timestamptz:=activity_time(d->>'at',r.created_at);
BEGIN
 IF d->>'kind'='Call' THEN
  PERFORM activity_add(d->>'leadId',r.branch_id,'call',d->>'login',d->>'actor_role',at_time,
    jsonb_build_object('outcome',d->>'outcome','note',d->>'note'),'call:'||r.id,true);
  IF nullif(d->>'outcome','') IS NOT NULL THEN
   PERFORM activity_add(d->>'leadId',r.branch_id,'outcome',d->>'login',d->>'actor_role',at_time,
    jsonb_build_object('value',d->>'outcome'),'outcome:'||r.id,true);
  END IF;
  IF nullif(d->>'note','') IS NOT NULL THEN
   PERFORM activity_add(d->>'leadId',r.branch_id,'note',d->>'login',d->>'actor_role',at_time,
    jsonb_build_object('text',d->>'note'),'call-note:'||r.id,true);
  END IF;
 END IF;
END $$;

-- Prefer audited conversions to a duplicate caller receipt. Never infer the author of an old note from the owner.
SELECT activity_call(r) FROM app_records r WHERE table_name='calling_history';
SELECT activity_add(entity_id,branch_id,CASE WHEN action IN ('lead.convert','lead.direct_conversion') THEN 'conversion'
 WHEN action='lead.counselor' AND detail->>'from' IS NULL THEN 'counselor assigned'
 WHEN action IN ('lead.initial_assignment','lead.telecaller') AND detail->>'from' IS NULL THEN 'caller assigned'
 ELSE 'transfer' END,actor_id,actor_role,created_at,
 jsonb_build_object('from',detail->>'from','to',coalesce(detail->>'to',detail->>'counselor')),
 CASE WHEN action IN ('lead.convert','lead.direct_conversion') THEN 'conversion:'||entity_id ELSE 'audit:'||id END,action='lead.convert')
FROM audit_log WHERE entity='student_leads' AND action IN
 ('lead.convert','lead.direct_conversion','lead.transfer','lead.counselor','lead.telecaller','lead.initial_assignment','lead.branch')
 ORDER BY id;
SELECT activity_add(data->>'leadId',branch_id,'conversion',data->>'login',NULL,activity_time(data->>'at',created_at),
 '{}','conversion:'||(data->>'leadId'),true) FROM app_records WHERE table_name='calling_history' AND data->>'kind'='Converted';
SELECT activity_add(id,branch_id,'conversion',coalesce(data->>'converted_by_super_admin_id',data->>'converted_by_telecaller_id'),
 NULL,activity_time(data->>'conversion_date',created_at),'{}','conversion:'||id,data->>'converted_by_super_admin_id' IS NULL)
 FROM app_records WHERE table_name='student_leads' AND (data->>'entity_type'='student' OR data->>'lead_status'='converted')
 AND coalesce(data->>'converted_by_super_admin_id',data->>'converted_by_telecaller_id') IS NOT NULL;
SELECT activity_add(l.id,l.branch_id,'note',NULL,NULL,activity_time(substring(line from '^\[([0-9-]+)\]'),l.created_at),
 jsonb_build_object('text',line),'legacy-note:'||l.id||':'||n)
 FROM app_records l CROSS JOIN LATERAL regexp_split_to_table(l.data->>'notes',E'\n') WITH ORDINALITY lines(line,n)
 WHERE l.table_name='student_leads' AND trim(line)<>'' AND NOT EXISTS(
 SELECT 1 FROM lead_activity a WHERE a.lead_id=l.id AND a.kind='call' AND
 line='['||to_char(a.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD')||'] '||replace(a.detail->>'outcome','_',' ')||
 coalesce(' — '||nullif(a.detail->>'note',''),''));

-- Preserve handoff receipts without claiming the outgoing caller performed the transfer.
SELECT activity_add(h.data->>'leadId',h.branch_id,'transfer',NULL,NULL,activity_time(h.data->>'at',h.created_at),
 jsonb_build_object('from',h.data->>'login','toName',h.data->>'receiver'),'receipt:'||h.id)
 FROM app_records h WHERE h.table_name='calling_history' AND h.data->>'kind'='Transferred'
 AND NOT EXISTS(SELECT 1 FROM lead_activity a WHERE a.lead_id=h.data->>'leadId' AND a.kind='transfer'
   AND a.detail->>'from'=h.data->>'login' AND abs(extract(epoch FROM a.occurred_at-h.created_at))<60);

SELECT activity_add(l.id::text,l.branch_id,'note',NULL,NULL,activity_time(substring(line from '^\[([0-9-]+)\]'),l.created_at),
 jsonb_build_object('text',line),'sql-note:'||l.id||':'||n)
 FROM student_leads l CROSS JOIN LATERAL regexp_split_to_table(l.notes,E'\n') WITH ORDINALITY lines(line,n)
 WHERE trim(line)<>'' AND NOT EXISTS(SELECT 1 FROM app_records r WHERE r.table_name='student_leads' AND r.id=l.id::text);

CREATE FUNCTION capture_lead_activity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d jsonb:=NEW.data; prev jsonb:='{}'; who text:=nullif(current_setting('fm.actor',true),'');
 role_name text:=nullif(current_setting('fm.role',true),''); stamp timestamptz:=clock_timestamp();
 field text; lid text; uid text; branch uuid; thread jsonb; caller boolean; event text; source text;
BEGIN
 IF TG_OP<>'INSERT' THEN prev:=OLD.data; END IF;
 IF TG_OP='DELETE' THEN d:=OLD.data; END IF;
 IF TG_TABLE_NAME='app_records' AND TG_OP<>'DELETE' AND NEW.table_name='calling_history' THEN
   PERFORM activity_call(NEW);
 ELSIF TG_OP<>'DELETE' AND NEW.table_name='student_leads' THEN
   caller:=who IS NOT NULL AND who=prev->>'assigned_telecaller_id' AND coalesce(prev->>'entity_type','lead')<>'student';
   IF TG_OP='UPDATE' AND (d->>'entity_type'='student' OR d->>'lead_status'='converted')
      AND coalesce(prev->>'entity_type','lead')<>'student' AND coalesce(prev->>'lead_status','')<>'converted' THEN
     PERFORM activity_add(NEW.id,NEW.branch_id,'conversion',coalesce(who,d->>'converted_by_super_admin_id',d->>'converted_by_telecaller_id'),
       role_name,stamp,'{}','conversion:'||NEW.id,caller);
   END IF;
   FOREACH field IN ARRAY ARRAY['assigned_counselor_id','assigned_telecaller_id','lead_status','status','next_follow_up_date','notes'] LOOP
     IF prev->>field IS NOT DISTINCT FROM d->>field THEN CONTINUE; END IF;
     IF field='notes' THEN
       IF nullif(trim(d->>field),'') IS NOT NULL AND current_setting('fm.call',true) IS DISTINCT FROM 'yes' THEN
         PERFORM activity_add(NEW.id,NEW.branch_id,'note',who,role_name,stamp,
          jsonb_build_object('text',CASE WHEN starts_with(d->>field,coalesce(prev->>field,'')) THEN
          btrim(substr(d->>field,length(coalesce(prev->>field,''))+1),E'\n ') ELSE d->>field END),NULL,caller);
       END IF;
       CONTINUE;
     END IF;
     IF TG_OP='INSERT' AND field IN ('lead_status','status') THEN CONTINUE; END IF;
     IF field='assigned_telecaller_id' AND d->>'entity_type'='student' THEN CONTINUE; END IF;
     event:=CASE WHEN field='next_follow_up_date' THEN 'follow-up'
       WHEN field IN ('lead_status','status') THEN 'status'
       WHEN prev->>field IS NOT NULL THEN 'transfer'
       WHEN field='assigned_counselor_id' THEN 'counselor assigned' ELSE 'caller assigned' END;
     PERFORM activity_add(NEW.id,NEW.branch_id,event,who,role_name,stamp,
       jsonb_build_object('field',field,'from',prev->>field,'to',d->>field,
        'fromName',CASE WHEN field LIKE 'assigned%' THEN activity_name(prev->>field) END,
        'toName',CASE WHEN field LIKE 'assigned%' THEN activity_name(d->>field) END),NULL,caller);
   END LOOP;
   IF TG_OP='UPDATE' AND NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
     PERFORM activity_add(NEW.id,NEW.branch_id,'transfer',who,role_name,stamp,
      jsonb_build_object('field','branch','from',OLD.branch_id,'to',NEW.branch_id));
   END IF;
 ELSIF TG_OP='INSERT' AND NEW.table_name IN ('case_messages','telecaller_messages','private_messages','whatsapp_messages') THEN
   SELECT data INTO thread FROM app_records WHERE id=d->>'conversation_id' AND table_name IN
     ('case_conversations','telecaller_conversations','private_conversations','whatsapp_conversations');
   lid:=thread->>'lead_id';
   uid:=coalesce(thread->>'student_user_id',thread->>'student_id',thread->>'user_id',CASE WHEN NEW.table_name='private_messages' AND d->>'sender_role'='counselor' THEN d->>'receiver_id' END);
   who:=coalesce(d->>'sender_id',d->>'staff_id');
   role_name:=coalesce((SELECT role FROM user_roles WHERE user_id=who),d->>'sender_role');
   source:=CASE WHEN d->>'source_id' ~ '^(private_messages|telecaller_messages|whatsapp_messages):' THEN d->>'source_id' ELSE NEW.table_name||':'||NEW.id END;
   event:='message';
 ELSIF TG_OP<>'DELETE' AND NEW.table_name IN ('student_document_upload_authorizations','student_country_document_approvals') THEN
   IF TG_OP='UPDATE' AND (prev->>'enabled',prev->'document_types',prev->'countries') IS NOT DISTINCT FROM
      (d->>'enabled',d->'document_types',d->'countries') THEN RETURN NULL; END IF;
   lid:=d->>'lead_id';
   uid:=d->>'student_id';
   who:=coalesce(d->>'authorized_by',d->>'approved_by');
   event:='document';
 ELSIF coalesce(NEW.table_name,OLD.table_name) IN ('documents','document_requests') THEN
   IF TG_OP='UPDATE' AND (d->>'status',d->>'file_path',d->>'archived',d->>'requested_at') IS NOT DISTINCT FROM
      (prev->>'status',prev->>'file_path',prev->>'archived',prev->>'requested_at') THEN RETURN NULL; END IF;
   uid:=coalesce(d->>'user_id',d->>'student_id');
   who:=coalesce(who,d->>'requested_by',CASE WHEN TG_OP='UPDATE' AND d->>'status' IN ('approved','rejected') THEN d->>'reviewed_by' END,uid);
   event:='document';
 END IF;
 IF event IN ('message','document') THEN
   IF lid IS NULL THEN
     SELECT min(id) INTO lid FROM app_records WHERE table_name='student_leads'
       AND (id=uid OR data->>'user_id'=uid) AND data->>'merged_into' IS NULL HAVING count(*)=1;
   END IF;
   SELECT branch_id INTO branch FROM app_records WHERE table_name='student_leads' AND id=lid;
   PERFORM activity_add(lid,branch,event,who,role_name,activity_time(d->>'sent_at',stamp),
    CASE WHEN event='message' THEN jsonb_build_object('channel',coalesce(d->>'channel','app'))
      ELSE jsonb_build_object('value',CASE WHEN TG_OP='DELETE' THEN 'removed' WHEN d->>'archived'='true' THEN 'archived'
        WHEN NEW.table_name='student_document_upload_authorizations' THEN CASE WHEN d->>'enabled'='true' THEN 'uploads enabled' ELSE 'uploads revoked' END
        WHEN NEW.table_name='student_country_document_approvals' THEN CASE WHEN d->>'enabled'='true' THEN 'country documents enabled' ELSE 'country documents revoked' END
        WHEN NEW.table_name='document_requests' THEN 'requested' ELSE coalesce(d->>'status','uploaded') END,'document',d->>'document_type') END,
    source,EXISTS(SELECT 1 FROM app_records WHERE table_name='student_leads' AND id=lid AND data->>'assigned_telecaller_id'=who AND coalesce(data->>'entity_type','lead')<>'student'),CASE WHEN who IS NULL THEN d->>'sender_name' ELSE NULL END);
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER record_lead_history AFTER INSERT OR UPDATE ON app_records FOR EACH ROW
 WHEN (NEW.table_name IN ('student_leads','calling_history','documents','document_requests','student_document_upload_authorizations','student_country_document_approvals','case_messages','private_messages','telecaller_messages','whatsapp_messages'))
 EXECUTE FUNCTION capture_lead_activity();
CREATE TRIGGER record_file_removal AFTER DELETE ON app_records FOR EACH ROW WHEN (OLD.table_name='documents')
 EXECUTE FUNCTION capture_lead_activity();

CREATE FUNCTION activity_checklist() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM activity_add(NEW.student_id,NEW.branch_id,'document',NEW.activated_by,NULL,NEW.activated_at,
    jsonb_build_object('value','checklist activated','document',NEW.country),'checklist:'||NEW.id);
 RETURN NULL;
END $$;
CREATE TRIGGER record_checklist_activation AFTER INSERT ON student_checklists
 FOR EACH ROW EXECUTE FUNCTION activity_checklist();

CREATE FUNCTION activity_waiver() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM activity_add(NEW.detail->>'student',NEW.branch_id,'document',NEW.actor_id,NEW.actor_role,NEW.created_at,
    jsonb_build_object('value','requirement waived'),'audit:'||NEW.id);
 RETURN NULL;
END $$;
CREATE TRIGGER record_document_waiver AFTER INSERT ON audit_log FOR EACH ROW
 WHEN (NEW.action='document.waive') EXECUTE FUNCTION activity_waiver();
