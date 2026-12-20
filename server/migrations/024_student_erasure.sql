-- Keep the pending identity only until the approval transaction commits.
CREATE TABLE student_erasure (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text UNIQUE,
 requested_at timestamptz NOT NULL DEFAULT now(),
 due_at timestamptz NOT NULL DEFAULT now()+interval '30 days',
 approved_at timestamptz, approved_by text,
 CHECK ((user_id IS NULL) = (approved_at IS NOT NULL))
);
CREATE TABLE erasure_codes (
 id uuid PRIMARY KEY, user_id text NOT NULL UNIQUE,
 phone text NOT NULL, digest text NOT NULL, tries integer NOT NULL DEFAULT 0,
 issued_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE retained_applications (
 university text, intake text, status text NOT NULL, application_date date
);
-- Preserve the original deadline for requests filed before this queue existed.
INSERT INTO student_erasure(user_id,requested_at,due_at)
 SELECT r.user_id,min(a.created_at),min(a.created_at)+interval '30 days'
 FROM audit_log a JOIN user_roles r ON r.user_id=a.entity_id AND r.role='student'
 JOIN auth_users u ON u.id=r.user_id
 WHERE a.action='student.erasure_requested' AND a.actor_id=r.user_id
 GROUP BY r.user_id;
UPDATE user_roles SET is_active=false WHERE user_id IN (SELECT user_id FROM student_erasure);
DELETE FROM auth_sessions WHERE user_id IN (SELECT user_id FROM student_erasure);
DELETE FROM auth_refresh_tokens WHERE user_id IN (SELECT user_id FROM student_erasure);

CREATE FUNCTION suppress_pending_student_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='app_records' THEN
   IF NEW.table_name IN ('notifications','document_notifications','device_tokens','push_subscriptions')
      AND EXISTS(SELECT 1 FROM student_erasure WHERE user_id=NEW.data->>'user_id') THEN RETURN NULL; END IF;
 ELSIF EXISTS(SELECT 1 FROM student_erasure WHERE user_id=NEW.user_id::text) THEN RETURN NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER suppress_case_notice BEFORE INSERT ON app_records FOR EACH ROW EXECUTE FUNCTION suppress_pending_student_notice();
CREATE TRIGGER suppress_student_notice BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION suppress_pending_student_notice();
CREATE TRIGGER suppress_student_alert BEFORE INSERT ON alert_queue FOR EACH ROW EXECUTE FUNCTION suppress_pending_student_notice();

-- Pending accounts cannot be re-enabled or promoted by a concurrent staff edit.
CREATE FUNCTION protect_pending_student() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.is_active OR NEW.role<>'student') AND EXISTS (SELECT FROM student_erasure WHERE user_id=NEW.user_id)
 THEN RAISE EXCEPTION 'Account pending student deletion'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_pending_role BEFORE INSERT OR UPDATE ON user_roles
 FOR EACH ROW EXECUTE FUNCTION protect_pending_student();
