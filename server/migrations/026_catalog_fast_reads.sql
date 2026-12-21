CREATE OR REPLACE VIEW catalog_records AS
SELECT k.public_id id,'universities'::text table_name,
 jsonb_strip_nulls(jsonb_build_object('name',u.name,'country',u.country,'country_code',u.country_code,
 'city',u.city,'website_url',u.website,'university_type',u.type,'is_active',true,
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
 jsonb_build_object('university_id',k.public_id,'university_name',u.name,'country',u.country,'location',u.city,'city',u.city,
 'degree',p.level,'program_name',p.name,'program_description',p.description,'deadline',p.deadline_text,
 'fee',p.fee_text,'is_active',p.active,'website_url',u.website),
 null::uuid,p.created_at,p.updated_at
FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE p.active AND u.active
UNION ALL
SELECT r.id,r.table_name,r.data,r.branch_id,r.created_at,r.updated_at FROM app_records r
WHERE r.table_name IN ('universities','university_programs')
AND NOT EXISTS (
 SELECT 1 FROM catalog_legacy_ids l
 LEFT JOIN catalog_universities u ON u.id=l.current_id
 LEFT JOIN catalog_programs p ON p.id=l.current_id
 LEFT JOIN catalog_imports i ON i.id=p.import_id
 WHERE l.old_id=r.id AND (u.active OR p.active OR i.status='applied')
);
CREATE OR REPLACE VIEW catalog_search AS
SELECT p.id,k.public_id university_id,u.name university_name,u.country,u.city location,
 p.level degree,p.course,p.specialization,p.name program_name,true is_active
FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE p.active AND u.active
UNION ALL
SELECT id,data->>'university_id',data->>'university_name',data->>'country',data->>'location',
 data->>'degree',data->>'course',data->>'specialization',data->>'program_name',coalesce(data->>'is_active','true')='true'
FROM catalog_old_programs;
CREATE OR REPLACE VIEW catalog_school_totals AS
SELECT u.country,u.name university_name,k.public_id university_id,u.city location,t.n
FROM catalog_program_counts t
JOIN catalog_school_keys k ON k.original=t.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE u.active AND t.n>0
UNION ALL
SELECT data->>'country',data->>'university_name',data->>'university_id',data->>'location',1::bigint
FROM catalog_old_programs;