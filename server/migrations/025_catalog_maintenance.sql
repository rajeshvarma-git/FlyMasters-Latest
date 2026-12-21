ALTER TABLE catalog_imports ADD COLUMN IF NOT EXISTS purged_at timestamptz;

-- Read-time labels only. No edits to ids, import keys, provenance or historical rows.
CREATE OR REPLACE FUNCTION fm_display(value text, is_city boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE v text:=btrim(value); piece text; parts text[]:='{}';
BEGIN
  WHILE length(v)>1 AND ((left(v,1)=right(v,1) AND left(v,1) IN (chr(39),chr(34)))
    OR left(v,1)||right(v,1) IN ('“”','‘’')) LOOP
    v:=btrim(substr(v,2,length(v)-2));
  END LOOP;
  v:=regexp_replace(v,'[[:space:]]+,',',','g');
  IF is_city AND strpos(v,',')>0 THEN
    FOREACH piece IN ARRAY string_to_array(v,',') LOOP
      piece:=fm_display(btrim(piece));
      IF piece<>'' AND NOT EXISTS(SELECT 1 FROM unnest(parts) p WHERE lower(p)=lower(piece)) THEN
        parts:=array_append(parts,piece);
      END IF;
    END LOOP;
    v:=array_to_string(parts,', ');
  END IF;
  RETURN coalesce(nullif(v,''),value);
END $$;

CREATE OR REPLACE VIEW catalog_records AS
SELECT k.public_id id,'universities'::text table_name,
 jsonb_strip_nulls(jsonb_build_object('name',fm_display(u.name),'country',u.country,'country_code',u.country_code,
 'city',fm_display(u.city,true),'website_url',u.website,'university_type',u.type,'is_active',true,
 'global_ranking',qs.rank_world,'ranking_year',qs.year,'ranking_source',CASE WHEN qs.year IS NOT NULL THEN 'QS' END)) data,
 null::uuid branch_id,u.created_at,u.updated_at
FROM catalog_universities u JOIN catalog_school_keys k ON k.original=u.id AND k.canonical=u.id
LEFT JOIN LATERAL (
 SELECT r.rank_world,r.year FROM catalog_rankings r
 WHERE r.university_id=u.id AND r.source='QS' AND r.year>0 AND r.rank_world>0 AND r.active
 AND (SELECT show_qs FROM catalog_settings) ORDER BY r.year DESC LIMIT 1
) qs ON true
WHERE u.active
UNION ALL
SELECT p.id,'university_programs',
 (to_jsonb(p)-ARRAY['extra','priority','fingerprint','import_id','normalized','created_at','updated_at']) ||
 jsonb_build_object('university_id',k.public_id,'university_name',fm_display(u.name),'country',u.country,'location',fm_display(u.city,true),'city',fm_display(u.city,true),
 'degree',p.level,'name',fm_display(p.name),'program_name',fm_display(p.name),'program_description',p.description,'deadline',p.deadline_text,
 'fee',p.fee_text,'is_active',p.active,'website_url',u.website),
 null::uuid,p.created_at,p.updated_at
FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE p.active AND u.active
UNION ALL
SELECT r.id,r.table_name,r.data || jsonb_strip_nulls(jsonb_build_object(
 'name',fm_display(r.data->>'name'),'program_name',fm_display(r.data->>'program_name'),
 'university_name',fm_display(r.data->>'university_name'),'city',fm_display(r.data->>'city',true),
 'location',fm_display(r.data->>'location',true))),r.branch_id,r.created_at,r.updated_at FROM app_records r
WHERE r.table_name IN ('universities','university_programs')
AND NOT EXISTS (
 SELECT 1 FROM catalog_legacy_ids l
 LEFT JOIN catalog_universities u ON u.id=l.current_id
 LEFT JOIN catalog_programs p ON p.id=l.current_id
 LEFT JOIN catalog_imports i ON i.id=p.import_id
 WHERE l.old_id=r.id AND (u.active OR p.active OR i.status='applied')
);

CREATE OR REPLACE VIEW catalog_search AS
SELECT p.id,k.public_id university_id,fm_display(u.name) university_name,u.country,fm_display(u.city,true) location,
 p.level degree,p.course,p.specialization,fm_display(p.name) program_name,true is_active
FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE p.active AND u.active
UNION ALL
SELECT id,data->>'university_id',fm_display(data->>'university_name'),data->>'country',fm_display(data->>'location',true),
 data->>'degree',data->>'course',data->>'specialization',fm_display(data->>'program_name'),coalesce(data->>'is_active','true')='true'
FROM catalog_old_programs;

CREATE OR REPLACE VIEW catalog_school_totals AS
SELECT u.country,fm_display(u.name) university_name,k.public_id university_id,fm_display(u.city,true) location,t.n
FROM catalog_program_counts t
JOIN catalog_school_keys k ON k.original=t.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE u.active AND t.n>0
UNION ALL
SELECT data->>'country',fm_display(data->>'university_name'),data->>'university_id',fm_display(data->>'location',true),1::bigint
FROM catalog_old_programs;
