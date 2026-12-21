-- Complete the three-way program-side bitmap search. No data rewrites.
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_extension WHERE extname='pg_trgm' AND extnamespace='public'::regnamespace) THEN
   CREATE INDEX IF NOT EXISTS catalog_specialization_trgm ON catalog_programs
     USING gin(specialization public.gin_trgm_ops) WHERE active AND specialization IS NOT NULL;
 END IF;
END $$;
