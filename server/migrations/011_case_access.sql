CREATE TABLE case_access (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 requester text NOT NULL,
 home uuid NOT NULL,
 source uuid,
 lead text,
 state text NOT NULL CHECK(state IN ('lookup','pending','approved','denied','revoked','expired')),
 created_at timestamptz NOT NULL DEFAULT now(),
 reason text,
 expires_at timestamptz
);
CREATE INDEX case_lookup_rate ON case_access(requester, created_at);
CREATE UNIQUE INDEX case_one_open ON case_access(requester,lead) WHERE state IN ('pending','approved');
