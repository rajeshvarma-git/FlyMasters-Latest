-- Preserve each original setup record, including its audience and branch.
CREATE TABLE IF NOT EXISTS document_setup_map (
  setup_id text PRIMARY KEY, master_id uuid REFERENCES document_master(id),
  conflict text, CHECK ((master_id IS NULL) = (conflict IS NOT NULL))
);

CREATE OR REPLACE FUNCTION document_scope_key(countries text[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce(string_agg(DISTINCT country,',' ORDER BY country),'all') FROM (
    SELECT CASE lower(trim(v)) WHEN 'united kingdom' THEN 'uk' WHEN 'united states' THEN 'usa'
      ELSE lower(trim(v)) END country FROM unnest(countries) v WHERE trim(v)<>''
  ) scopes
$$;

CREATE OR REPLACE FUNCTION map_document_setup(key_id text, item jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  label text := trim(item->>'document_type');
  scope text[];
  master uuid;
  private_item boolean := coalesce((item->>'staff_only')::boolean,false);
  found_count integer;
BEGIN
  SELECT array_agg(v) INTO scope FROM jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(item->'countries')='array' THEN item->'countries' ELSE '[]' END) v;
  scope := coalesce(scope, ARRAY[coalesce(nullif(item->>'country',''),'All')]);
  PERFORM pg_advisory_xact_lock(hashtext(lower(label)||document_scope_key(scope)));
  SELECT count(*), (array_agg(id ORDER BY id))[1] INTO found_count, master
    FROM document_master WHERE lower(trim(name))=lower(label)
      AND document_scope_key(country_scope)=document_scope_key(scope);
  IF coalesce(label,'')='' OR found_count>1 OR EXISTS
    (SELECT 1 FROM document_master WHERE id=master AND restricted_visible<>private_item) THEN
    INSERT INTO document_setup_map VALUES(key_id,NULL,'Review name, scope or privacy')
      ON CONFLICT(setup_id) DO UPDATE SET master_id=NULL, conflict=excluded.conflict;
    RETURN;
  END IF;
  IF master IS NULL THEN
    INSERT INTO document_master(code,name,country_scope,description,accepted_formats,max_size_mb,restricted_visible,created_by)
      VALUES ('setup_'||md5(key_id),label,scope,coalesce(item->>'description',''),
        CASE WHEN jsonb_typeof(item->'allowed_file_types')='array'
          THEN ARRAY(SELECT jsonb_array_elements_text(item->'allowed_file_types')) ELSE ARRAY['pdf','jpg','png'] END,
        CASE WHEN item->>'max_file_size_mb' ~ '^[0-9]{1,3}(\.[0-9]+)?$' THEN (item->>'max_file_size_mb')::numeric ELSE 20 END,
        private_item,item->>'created_by') RETURNING id INTO master;
  END IF;
  INSERT INTO document_setup_map VALUES(key_id,master,NULL)
    ON CONFLICT(setup_id) DO UPDATE SET master_id=excluded.master_id, conflict=NULL;
END $$;

SELECT map_document_setup(id,data) FROM app_records WHERE table_name='document_checklists' ORDER BY created_at,id;
CREATE FUNCTION sync_setup_master() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM map_document_setup(NEW.id,NEW.data);
  RETURN NEW;
END $$;
CREATE TRIGGER setup_master AFTER INSERT OR UPDATE OF data ON app_records
  FOR EACH ROW WHEN (NEW.table_name='document_checklists') EXECUTE FUNCTION sync_setup_master();

-- Snapshot at activation, including all existing pinned checklists.
ALTER TABLE student_checklist_items ADD COLUMN pinned jsonb;
UPDATE student_checklist_items i SET pinned=to_jsonb(d) FROM document_master d WHERE d.id=i.document_master_id;
CREATE FUNCTION pin_document() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT to_jsonb(d) INTO NEW.pinned FROM document_master d WHERE d.id=NEW.document_master_id;
  RETURN NEW;
END $$;
CREATE TRIGGER pin_document_item BEFORE INSERT ON student_checklist_items FOR EACH ROW EXECUTE FUNCTION pin_document();
CREATE VIEW pinned_checklist_items AS
 SELECT v.*, i.pinned FROM verified_checklist_items v JOIN student_checklist_items i ON i.id=v.id;
