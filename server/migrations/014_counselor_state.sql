CREATE INDEX IF NOT EXISTS idx_records_table_branch ON app_records(table_name,branch_id);
CREATE INDEX IF NOT EXISTS idx_records_owner ON app_records(table_name,(data->>'user_id'));
CREATE INDEX IF NOT EXISTS idx_records_student ON app_records(table_name,(data->>'student_id'));
CREATE INDEX IF NOT EXISTS idx_records_conversation ON app_records((data->>'conversation_id')) WHERE table_name='private_messages';
