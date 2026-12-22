ALTER TABLE branches ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS one_default_branch ON branches(is_default) WHERE is_default;
ALTER TABLE branches ADD CONSTRAINT default_branch_active CHECK (NOT is_default OR is_active IS TRUE);

ALTER TABLE student_leads ADD COLUMN IF NOT EXISTS branch_source text,
 ADD COLUMN IF NOT EXISTS branch_confirmed_by text, ADD COLUMN IF NOT EXISTS branch_confirmed_at timestamptz;
-- app_records is authoritative. Preserve provenance on generic JSON rewrites.
UPDATE app_records SET data=data || jsonb_build_object('branch_source',
 CASE WHEN branch_id IS NULL THEN 'default' WHEN referred_by_partner_id IS NOT NULL THEN 'partner'
 WHEN data->>'branch_choice'='chosen' THEN 'chosen' ELSE 'staff' END)
 WHERE table_name='student_leads' AND NOT data ? 'branch_source';
CREATE OR REPLACE FUNCTION fm_route_lead() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.table_name <> 'student_leads' THEN RETURN NEW; END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.branch_id IS NULL THEN
     SELECT id INTO NEW.branch_id FROM branches WHERE is_default AND is_active;
     NEW.data := NEW.data || '{"branch_source":"default"}'::jsonb;
   ELSIF NEW.data->>'branch_source' IS NULL THEN
     NEW.data := NEW.data || '{"branch_source":"staff"}'::jsonb;
   END IF;
 ELSIF NEW.branch_id IS NOT DISTINCT FROM OLD.branch_id AND NOT (NEW.data ? 'branch_source') THEN
   NEW.data := NEW.data || jsonb_build_object('branch_source',OLD.data->>'branch_source',
     'branch_confirmed_by',OLD.data->>'branch_confirmed_by','branch_confirmed_at',OLD.data->>'branch_confirmed_at');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER fm_route_lead_stamp BEFORE INSERT OR UPDATE ON app_records FOR EACH ROW EXECUTE FUNCTION fm_route_lead();
CREATE UNIQUE INDEX IF NOT EXISTS one_route_reminder ON alert_queue(user_id, entity_id) WHERE alert_type='routing_overdue';

CREATE OR REPLACE FUNCTION fm_route_mirror() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE student_leads SET branch_id=NEW.branch_id,branch_source=NEW.data->>'branch_source',
 branch_confirmed_by=NEW.data->>'branch_confirmed_by',branch_confirmed_at=(NEW.data->>'branch_confirmed_at')::timestamptz
 WHERE id=CASE WHEN NEW.id ~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' THEN NEW.id::uuid END;
 RETURN NEW;
END $$;
CREATE TRIGGER fm_route_mirror_insert AFTER INSERT ON app_records FOR EACH ROW
 WHEN (NEW.table_name='student_leads') EXECUTE FUNCTION fm_route_mirror();
CREATE TRIGGER fm_route_mirror_update AFTER UPDATE ON app_records FOR EACH ROW
 WHEN (NEW.table_name='student_leads' AND (NEW.branch_id IS DISTINCT FROM OLD.branch_id OR
 NEW.data->>'branch_confirmed_at' IS DISTINCT FROM OLD.data->>'branch_confirmed_at' OR
 NEW.data->>'branch_source' IS DISTINCT FROM OLD.data->>'branch_source')) EXECUTE FUNCTION fm_route_mirror();
