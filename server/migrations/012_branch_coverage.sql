CREATE TABLE branch_coverage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES branches(id),
  absent_id text NOT NULL,
  cover_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','branch_head')),
  requester text NOT NULL,
  reason text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('pending','approved','denied','revoked','expired')),
  last_seen timestamptz,
  CHECK (cover_id<>absent_id AND ends_at>starts_at AND ends_at<=starts_at+interval '30 days')
);
CREATE INDEX coverage_by_login ON branch_coverage(cover_id,status,ends_at);
CREATE INDEX coverage_open ON branch_coverage(ends_at) WHERE status IN ('approved','pending');

-- A change in role, branch membership or account status must never turn a grant into another role.
CREATE VIEW eligible_branch_coverage AS
 SELECT c.*,b.name AS branch_name FROM branch_coverage c
 JOIN branches b ON b.id=c.branch_id AND b.is_active
 JOIN user_roles a ON a.user_id=c.absent_id AND a.role=c.role AND a.is_active
 JOIN user_roles g ON g.user_id=c.cover_id AND g.role=c.role AND g.is_active
 WHERE EXISTS (SELECT 1 FROM user_branches WHERE user_id=a.user_id AND branch_id=b.id)
 AND EXISTS (SELECT 1 FROM user_branches m JOIN branches h ON h.id=m.branch_id AND h.is_active WHERE m.user_id=g.user_id)
 AND NOT EXISTS (SELECT 1 FROM user_branches WHERE user_id=g.user_id AND branch_id=b.id)
 AND NOT EXISTS (SELECT 1 FROM app_records p WHERE p.table_name='profiles'
   AND p.data->>'user_id' IN (c.cover_id,c.absent_id) AND p.data->>'is_active'='false');
