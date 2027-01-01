-- When a reminder was due, so the delay can be measured: created_at minus due_at.
ALTER TABLE alert_queue ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_alert_queue_due ON alert_queue(created_at DESC) WHERE due_at IS NOT NULL;
