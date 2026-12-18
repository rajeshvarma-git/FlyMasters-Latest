ALTER TABLE student_checklist_items ADD COLUMN waiver_reason text, ADD COLUMN waived_by text;

-- Legacy manual labels alone cannot establish completion.
CREATE VIEW verified_checklist_items AS
SELECT i.*, CASE
  WHEN i.status_code='not_required' AND i.waived_by IS NOT NULL AND length(trim(i.waiver_reason))>0 THEN 'not_required'
  WHEN i.status_code IN ('accepted','not_required') THEN
    CASE WHEN EXISTS (
      SELECT 1 FROM student_checklist_items source
      JOIN student_checklists sc ON sc.id=source.student_checklist_id
      JOIN app_records f ON f.table_name='documents' AND f.id=source.document_record_id
      JOIN app_storage a ON a.path=f.data->>'file_path'
      JOIN app_records l ON l.table_name='student_leads' AND l.id=sc.student_id
      JOIN document_master d ON d.id=source.document_master_id
      WHERE source.id=coalesce(i.satisfied_by_item_id,i.id) AND source.status_code='accepted'
        AND sc.student_id=c.student_id AND source.document_master_id=i.document_master_id
        AND f.data->>'user_id' IN (l.id,l.data->>'user_id')
        AND lower(trim(f.data->>'document_type'))=lower(trim(coalesce(to_jsonb(source)->'pinned'->>'name',d.name)))
        AND f.data->>'status'='approved' AND f.data->>'reviewed_by' IS NOT NULL
        AND f.data->>'reviewed_at' IS NOT NULL AND length(a.data_url)>0
    ) THEN i.status_code ELSE 'pending' END
  ELSE i.status_code END AS verified_status
FROM student_checklist_items i JOIN student_checklists c ON c.id=i.student_checklist_id;
