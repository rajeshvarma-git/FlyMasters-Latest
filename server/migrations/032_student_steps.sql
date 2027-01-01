-- The timeline of a lead also shows universities saved, details changed by staff and the first sign-up.
CREATE OR REPLACE FUNCTION capture_student_step() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE lid text; branch uuid; person text:=NEW.data->>'user_id';
BEGIN
  SELECT min(id) INTO lid FROM app_records WHERE table_name='student_leads'
    AND (id=person OR data->>'user_id'=person) AND data->>'merged_into' IS NULL HAVING count(*)=1;
  IF lid IS NULL THEN RETURN NULL; END IF;
  SELECT branch_id INTO branch FROM app_records WHERE table_name='student_leads' AND id=lid;
  PERFORM activity_add(lid,branch,'university',person,'student',clock_timestamp(),
    jsonb_build_object('text',coalesce((SELECT 'Saved '||(data->>'name') FROM catalog_records WHERE table_name='universities' AND id=NEW.data->>'university_id'),'Saved a university')),'saved:'||NEW.id);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS record_student_step ON app_records;
CREATE TRIGGER record_student_step AFTER INSERT ON app_records FOR EACH ROW
  WHEN (NEW.table_name='user_favorites') EXECUTE FUNCTION capture_student_step();
