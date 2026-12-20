CREATE INDEX catalog_country_code ON catalog_universities(country_code);
CREATE INDEX catalog_school_level ON catalog_programs(university_id,level) WHERE active;
CREATE INDEX catalog_program_order ON catalog_programs(lower(course),lower(specialization),lower(name),id) WHERE active;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_extension WHERE extname='pg_trgm' AND extnamespace='public'::regnamespace) THEN
  CREATE INDEX catalog_course_trgm ON catalog_programs USING gin(course public.gin_trgm_ops) WHERE active;
 END IF;
END $$;

CREATE VIEW catalog_old_programs AS
SELECT r.id,r.table_name,r.data,r.branch_id,r.created_at,r.updated_at FROM app_records r
WHERE r.table_name='university_programs'
AND NOT EXISTS (
 SELECT 1 FROM catalog_legacy_ids l
 LEFT JOIN catalog_universities u ON u.id=l.current_id
 LEFT JOIN catalog_programs p ON p.id=l.current_id
 LEFT JOIN catalog_imports i ON i.id=p.import_id
 WHERE l.old_id=r.id AND (u.active OR p.active OR i.status='applied')
);


-- Filter narrow columns before looking up full descriptions and other JSON.
CREATE VIEW catalog_search AS
SELECT p.id,k.public_id university_id,u.name university_name,u.country,u.city location,
 p.level degree,p.course,p.specialization,p.name program_name,true is_active
FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE p.active AND u.active
UNION ALL
SELECT id,data->>'university_id',data->>'university_name',data->>'country',data->>'location',
 data->>'degree',data->>'course',data->>'specialization',data->>'program_name',coalesce(data->>'is_active','true')='true'
FROM catalog_old_programs;

-- Count deltas once per bulk statement. Rollbacks restore the counters transactionally.
CREATE TABLE catalog_program_counts(university_id text PRIMARY KEY,n bigint NOT NULL);
INSERT INTO catalog_program_counts SELECT university_id,count(*) FROM catalog_programs WHERE active GROUP BY university_id;
CREATE FUNCTION catalog_count_delta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO catalog_program_counts
    SELECT university_id,count(*)*TG_ARGV[0]::int FROM changed WHERE active GROUP BY university_id
    ON CONFLICT(university_id) DO UPDATE SET n=catalog_program_counts.n+excluded.n;
  RETURN NULL;
END $$;
CREATE TRIGGER catalog_add AFTER INSERT ON catalog_programs REFERENCING NEW TABLE AS changed
 FOR EACH STATEMENT EXECUTE FUNCTION catalog_count_delta('1');
CREATE TRIGGER catalog_update_old AFTER UPDATE ON catalog_programs REFERENCING OLD TABLE AS changed
 FOR EACH STATEMENT EXECUTE FUNCTION catalog_count_delta('-1');
CREATE TRIGGER catalog_update_new AFTER UPDATE ON catalog_programs REFERENCING NEW TABLE AS changed
 FOR EACH STATEMENT EXECUTE FUNCTION catalog_count_delta('1');
CREATE TRIGGER catalog_remove AFTER DELETE ON catalog_programs REFERENCING OLD TABLE AS changed
 FOR EACH STATEMENT EXECUTE FUNCTION catalog_count_delta('-1');

CREATE VIEW catalog_school_totals AS
SELECT u.country,u.name university_name,k.public_id university_id,u.city location,t.n
FROM catalog_program_counts t
JOIN catalog_school_keys k ON k.original=t.university_id
JOIN catalog_universities u ON u.id=k.canonical WHERE u.active AND t.n>0
UNION ALL
SELECT data->>'country',data->>'university_name',data->>'university_id',data->>'location',1::bigint
FROM catalog_old_programs;
