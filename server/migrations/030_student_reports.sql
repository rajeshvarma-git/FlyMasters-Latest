-- A student can report a person or the company, and read the answer.
-- about_user_id is the person it is about: that person must never see the report.
ALTER TABLE chat_escalations ADD COLUMN IF NOT EXISTS about TEXT NOT NULL DEFAULT '';
ALTER TABLE chat_escalations ADD COLUMN IF NOT EXISTS about_user_id TEXT;
ALTER TABLE chat_escalations ADD COLUMN IF NOT EXISTS restricted BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE chat_escalations ADD COLUMN IF NOT EXISTS student_reply TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_escalations_student ON chat_escalations(student_id, created_at DESC);
