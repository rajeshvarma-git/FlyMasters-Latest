ALTER TABLE auth_users ADD COLUMN IF NOT EXISTS normalized_phone text;
CREATE OR REPLACE FUNCTION fm_mobile(raw text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN n ~ '^0?[6-9][0-9]{9}$' THEN '+91'||right(n,10)
              WHEN n ~ '^91[6-9][0-9]{9}$' THEN '+'||n
              WHEN n ~ '^[1-9][0-9]{10,14}$' AND left(n,2)<>'91' THEN '+'||n END
  FROM (SELECT regexp_replace(trim(raw),'[ ()-]','','g') AS n0) a
  CROSS JOIN LATERAL (SELECT regexp_replace(n0,'^\+','') AS n) b
$$;
CREATE TABLE IF NOT EXISTS account_identity_conflicts (
 user_id text PRIMARY KEY, candidate text NOT NULL, detected_at timestamptz DEFAULT now()
);
WITH candidates AS (
 SELECT DISTINCT u.id,fm_mobile(coalesce(nullif(p.data->>'whatsapp_number',''),nullif(p.data->>'phone',''),a.phone,u.user_metadata->>'phone')) AS phone
 FROM auth_users u LEFT JOIN app_records p ON p.table_name='profiles' AND p.data->>'user_id'=u.id
 LEFT JOIN partners a ON a.user_id::text=u.id
), counted AS (
 SELECT *,count(*) OVER (PARTITION BY phone) AS owners,count(*) OVER (PARTITION BY id) AS numbers
 FROM candidates WHERE phone IS NOT NULL
), conflicts AS (
 INSERT INTO account_identity_conflicts(user_id,candidate)
 SELECT id,phone FROM counted WHERE owners>1 OR numbers>1 ON CONFLICT DO NOTHING
)
UPDATE auth_users u SET normalized_phone=c.phone FROM counted c
 WHERE u.id=c.id AND c.owners=1 AND c.numbers=1 AND u.normalized_phone IS NULL;
DO $$ BEGIN RAISE NOTICE 'Accounts requiring mobile reconciliation: %',(SELECT count(*) FROM account_identity_conflicts); END $$;
CREATE UNIQUE INDEX IF NOT EXISTS auth_mobile_unique ON auth_users(normalized_phone) WHERE normalized_phone IS NOT NULL;
CREATE OR REPLACE FUNCTION fm_identity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.email:=lower(trim(NEW.email));
 IF (TG_OP='INSERT' OR NEW.email IS DISTINCT FROM OLD.email) AND EXISTS (
   SELECT 1 FROM auth_users WHERE lower(trim(email))=NEW.email AND id<>NEW.id
 ) THEN
   RAISE EXCEPTION 'Email already registered' USING ERRCODE='23505', CONSTRAINT='auth_users_email_key';
 END IF;
 IF NEW.normalized_phone IS NOT NULL AND (NEW.normalized_phone !~ '^\+[1-9][0-9]{10,14}$' OR
    EXISTS (SELECT 1 FROM account_identity_conflicts WHERE candidate=NEW.normalized_phone)) THEN
   RAISE EXCEPTION 'Mobile unavailable' USING ERRCODE='23505', CONSTRAINT='auth_mobile_unique';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER fm_auth_identity BEFORE INSERT OR UPDATE OF email,normalized_phone ON auth_users
FOR EACH ROW EXECUTE FUNCTION fm_identity_guard();
