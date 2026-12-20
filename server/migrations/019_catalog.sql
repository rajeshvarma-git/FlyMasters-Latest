CREATE TABLE catalog_imports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), file_name text NOT NULL, sha256 text, dataset text NOT NULL,
 uploaded_by text NOT NULL, status text NOT NULL DEFAULT 'uploading', counts jsonb NOT NULL DEFAULT '{}',
 mapping jsonb NOT NULL DEFAULT '{}', sheets jsonb NOT NULL DEFAULT '[]', priority int NOT NULL,
 options jsonb NOT NULL DEFAULT '{}', revision bigint, error text,
 created_at timestamptz DEFAULT now(), applied_at timestamptz, rolled_back_at timestamptz
);
CREATE TABLE catalog_files (import_id uuid REFERENCES catalog_imports, part int, content bytea NOT NULL, PRIMARY KEY(import_id,part));
CREATE TABLE catalog_templates (signature text PRIMARY KEY, mapping jsonb NOT NULL);
CREATE TABLE catalog_settings (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), revision bigint DEFAULT 0, show_qs boolean DEFAULT true);
INSERT INTO catalog_settings DEFAULT VALUES;
CREATE TABLE catalog_universities (
 id text PRIMARY KEY, country_code text NOT NULL, country text NOT NULL, name text NOT NULL, normalized text NOT NULL,
 slug text NOT NULL, city text, website text, type text, active boolean NOT NULL DEFAULT true,
 priority int NOT NULL, import_id uuid REFERENCES catalog_imports, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
 UNIQUE(country_code,normalized)
);
CREATE TABLE catalog_university_aliases (
 country_code text, normalized text, name text NOT NULL, university_id text REFERENCES catalog_universities,
 PRIMARY KEY(country_code,normalized)
);
CREATE TABLE catalog_programs (
 id text PRIMARY KEY, university_id text NOT NULL REFERENCES catalog_universities, name text NOT NULL, normalized text NOT NULL,
 level text NOT NULL DEFAULT '', course text, specialization text, duration text, language text,
 fee_amount numeric, fee_currency text, fee_text text, application_fee text, deadline_text text, intakes text[], intake_year text,
 eligibility text, ielts text, ielts_min_band text, toefl text, toefl_min_band text, pte text, pte_min_band text,
 det text, english_waiver text, scholarship text, scholarship_detail text, backlog_range text, remarks text,
 application_mode text, description text, career text, active boolean NOT NULL DEFAULT true,
 source_file text NOT NULL, source_sheet text NOT NULL, source_row int NOT NULL, import_id uuid NOT NULL REFERENCES catalog_imports,
 priority int NOT NULL, fingerprint text NOT NULL, extra jsonb, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
 UNIQUE(university_id,normalized,level)
);
CREATE TABLE catalog_rankings (
 university_id text REFERENCES catalog_universities, source text, year integer CHECK(year BETWEEN 0 AND 2200),
 rank_world int, rank_national int, raw_text text, import_id uuid REFERENCES catalog_imports, priority int NOT NULL,
 active boolean DEFAULT true, PRIMARY KEY(university_id,source,year)
);
CREATE TABLE catalog_source_rows (
 import_id uuid REFERENCES catalog_imports, file text NOT NULL, sheet text NOT NULL, row_no int NOT NULL,
 raw jsonb NOT NULL, mapped jsonb, status text NOT NULL, reasons text[] DEFAULT '{}', program_id text,
 country_code text, fingerprint text, PRIMARY KEY(import_id,sheet,row_no)
);
CREATE INDEX catalog_stage_keys ON catalog_source_rows(import_id,program_id);
CREATE INDEX catalog_stage_status ON catalog_source_rows(import_id,status);
CREATE TABLE catalog_changes (import_id uuid REFERENCES catalog_imports, kind text, key text, prior jsonb, PRIMARY KEY(import_id,kind,key));
CREATE TABLE catalog_legacy_ids (old_id text PRIMARY KEY, current_id text NOT NULL, import_id uuid REFERENCES catalog_imports);
CREATE INDEX catalog_legacy_target ON catalog_legacy_ids(current_id);
CREATE INDEX catalog_program_filter ON catalog_programs(level,university_id) WHERE active;
-- Keep extension objects outside disposable test schemas.
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_available_extensions WHERE name='pg_trgm') THEN
   PERFORM pg_advisory_xact_lock(872018);
   CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
   CREATE INDEX catalog_uni_trgm ON catalog_universities USING gin(name public.gin_trgm_ops);
   CREATE INDEX catalog_program_trgm ON catalog_programs USING gin(name public.gin_trgm_ops);
 ELSE
   RAISE NOTICE 'pg_trgm unavailable, catalogue search uses ordinary indexes';
 END IF;
END $$;
