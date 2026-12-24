-- An approved handover may leave the case temporarily unassigned.
ALTER TABLE private_conversations ALTER COLUMN counselor_id DROP NOT NULL;

-- Resolve ownership in PostgreSQL so the staff and student writers use the same rule.
-- Existing rows are inspected separately. Never infer an owner from a name or email.
CREATE INDEX IF NOT EXISTS student_work_owner ON app_records ((data->>'user_id'))
 WHERE table_name='student_leads';

CREATE FUNCTION fm_work_reference(kind text, payload jsonb) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN kind IN ('profiles','applications','application_events','documents','document_versions',
   'document_requests','student_country_document_approvals','student_document_upload_authorizations',
   'university_shortlists','user_favorites','notifications','document_notifications',
   'private_conversations','telecaller_conversations','whatsapp_conversations',
   'private_messages','telecaller_messages','whatsapp_messages')
 THEN coalesce(nullif(payload->>'lead_id',''),nullif(payload->>'student_lead_id',''),
   nullif(payload->>'student_id',''),nullif(payload->>'user_id','')) END
$$;

CREATE FUNCTION fm_work_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
 ref text;
 owner_id uuid;
 candidate record;
 matched boolean := false;
 parent_kind text;
BEGIN
 IF TG_TABLE_NAME='app_records' THEN
   ref := fm_work_reference(NEW.table_name,NEW.data);
 ELSIF TG_TABLE_NAME='documents' THEN
   ref := NEW.user_id::text;
 ELSIF TG_TABLE_NAME='student_payments' THEN
   ref := coalesce(NEW.lead_id,NEW.student_id);
 ELSE
   ref := NEW.student_id::text;
 END IF;
 IF TG_TABLE_NAME='app_records' THEN
 IF NEW.table_name IN ('private_messages','telecaller_messages','whatsapp_messages') THEN
   parent_kind := replace(NEW.table_name,'_messages','_conversations');
   SELECT branch_id INTO owner_id FROM app_records
     WHERE id=NEW.data->>'conversation_id' AND table_name=parent_kind FOR KEY SHARE;
   IF FOUND AND owner_id IS NOT NULL THEN NEW.branch_id:=owner_id; RETURN NEW; END IF;
 END IF;
 END IF;
 IF ref IS NULL THEN RETURN NEW; END IF;
 -- A case identifier takes precedence over a shared account identifier.
 SELECT branch_id INTO owner_id FROM app_records
   WHERE table_name='student_leads' AND id=ref AND coalesce(data->>'merged_into','')='' FOR KEY SHARE;
 IF NOT FOUND THEN
   SELECT branch_id INTO owner_id FROM student_leads WHERE id::text=ref FOR KEY SHARE;
 END IF;
 IF NOT FOUND THEN
   -- Lock every matching case. A disagreeing set has no single owner.
   -- Keep the supplied value (including NULL) until staff resolve the records.
   FOR candidate IN
     WITH current_cases AS (
       SELECT branch_id FROM app_records WHERE table_name='student_leads'
         AND data->>'user_id'=ref AND coalesce(data->>'merged_into','')='' FOR KEY SHARE
     ), legacy_cases AS (
       SELECT s.branch_id FROM student_leads s WHERE s.user_id::text=ref
         AND NOT EXISTS (SELECT 1 FROM app_records a WHERE a.id=s.id::text AND a.table_name='student_leads')
         FOR KEY SHARE OF s
     )
     SELECT * FROM current_cases UNION ALL SELECT * FROM legacy_cases
   LOOP
     IF matched AND owner_id IS DISTINCT FROM candidate.branch_id THEN RETURN NEW; END IF;
     owner_id:=candidate.branch_id;
     matched:=true;
   END LOOP;
   IF NOT matched THEN RETURN NEW; END IF;
 END IF;
 -- Unplaced work stays unplaced until its case leaves To route.
 NEW.branch_id:=owner_id;
 IF TG_TABLE_NAME='app_records' THEN NEW.data:=NEW.data-'branch_id'; END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER fm_assign_work BEFORE INSERT OR UPDATE ON app_records
 FOR EACH ROW EXECUTE FUNCTION fm_work_owner();

CREATE TRIGGER fm_assign_work BEFORE INSERT OR UPDATE ON university_shortlists
 FOR EACH ROW EXECUTE FUNCTION fm_work_owner();
CREATE TRIGGER fm_assign_work BEFORE INSERT OR UPDATE ON documents
 FOR EACH ROW EXECUTE FUNCTION fm_work_owner();
CREATE TRIGGER fm_assign_work BEFORE INSERT OR UPDATE ON student_checklists
 FOR EACH ROW EXECUTE FUNCTION fm_work_owner();
CREATE TRIGGER fm_assign_work BEFORE INSERT OR UPDATE ON student_payments
 FOR EACH ROW EXECUTE FUNCTION fm_work_owner();

-- Work saves may run alongside same-branch edits. Serialize a change of
-- branch against the key-share lock without blocking ordinary reassignment.
CREATE FUNCTION fm_lock_branch_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM id FROM app_records WHERE id=OLD.id FOR UPDATE;
 RETURN NEW;
END $$;
CREATE TRIGGER fm_lock_branch_change BEFORE UPDATE OF branch_id ON app_records FOR EACH ROW
 WHEN (NEW.table_name='student_leads' AND OLD.branch_id IS DISTINCT FROM NEW.branch_id)
 EXECUTE FUNCTION fm_lock_branch_change();

-- Includes onboarding re-placement. Update parents before thread messages.
CREATE FUNCTION fm_move_work() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE refs text[] := array_remove(ARRAY[NEW.id,nullif(NEW.data->>'user_id','')],NULL);
BEGIN
 UPDATE app_records SET branch_id=NEW.branch_id
 WHERE fm_work_reference(table_name,data)=ANY(refs)
   AND branch_id IS DISTINCT FROM NEW.branch_id;
 UPDATE app_records m SET branch_id=NEW.branch_id FROM app_records c
 WHERE c.table_name IN ('private_conversations','telecaller_conversations','whatsapp_conversations')
   AND fm_work_reference(c.table_name,c.data)=ANY(refs)
   AND m.table_name=replace(c.table_name,'_conversations','_messages')
   AND m.data->>'conversation_id'=c.id AND m.branch_id IS DISTINCT FROM NEW.branch_id;
 UPDATE documents SET branch_id=NEW.branch_id WHERE user_id::text=ANY(refs);
 UPDATE university_shortlists SET branch_id=NEW.branch_id WHERE student_id::text=ANY(refs);
 UPDATE student_payments SET branch_id=NEW.branch_id WHERE student_id=ANY(refs) OR lead_id=NEW.id;
 UPDATE student_checklists SET branch_id=NEW.branch_id WHERE student_id=ANY(refs);
 RETURN NEW;
END $$;
CREATE TRIGGER fm_move_work_after AFTER UPDATE OF branch_id ON app_records FOR EACH ROW
 WHEN (NEW.table_name='student_leads' AND NEW.branch_id IS NOT NULL AND OLD.branch_id IS DISTINCT FROM NEW.branch_id)
 EXECUTE FUNCTION fm_move_work();
