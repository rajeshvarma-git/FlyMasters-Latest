CREATE UNIQUE INDEX IF NOT EXISTS staff_reminder_once ON alert_queue(user_id,alert_type,entity_id)
WHERE entity_type='staff_reminder';
