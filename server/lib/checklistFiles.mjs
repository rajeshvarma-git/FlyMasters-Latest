// Use the student's pinned version, including after revision or retirement.
export async function syncChecklistFile(client, doc, { previous, remove = false, studentId } = {}) {
  const owner = doc.user_id;
  if (studentId && (previous?.status==='approved' || (remove && doc.status==='approved')))
    throw Object.assign(new Error("Approved documents cannot be changed or deleted."),{code:"APPROVED_DOCUMENT"});
  if (studentId && previous && (previous.user_id !== owner || previous.document_type !== doc.document_type))
    invalid("The document owner and type must match.");
  const { rows } = await client.query(
    `SELECT i.id, ARRAY(SELECT jsonb_array_elements_text(i.pinned->'accepted_formats')) AS accepted_formats,
            i.pinned->>'max_size_mb' AS max_size_mb, l.branch_id
       FROM student_checklist_items i
       JOIN student_checklists c ON c.id=i.student_checklist_id AND c.is_active
       JOIN document_master d ON d.id=i.document_master_id
       JOIN app_records l ON l.id=c.student_id AND l.table_name='student_leads'
      WHERE (l.data->>'user_id'=$1 OR l.id=$1) AND lower(trim(i.pinned->>'name'))=lower(trim($2))`,
    [owner, doc.document_type]);
  if (studentId && rows.length) {
    if (owner !== studentId)
      invalid("The document owner and type must match.");
    doc.branch_id = rows[0].branch_id;
    if (!remove) {
      if (doc.status !== "uploaded" || !doc.file_path?.startsWith(studentId + "/"))
        invalid("Upload a file from your own folder.");
      const file = await client.query("SELECT data_url FROM app_storage WHERE path=$1 FOR SHARE", [doc.file_path]);
      const data = file.rows[0]?.data_url || "";
      const bytes = Buffer.from(data.split(";base64,")[1] || "", "base64");
      const ext = normalize(doc.file_path.split(".").pop());
      const magic = { pdf: "255044462d", jpg: "ffd8ff", png: "89504e470d0a1a0a" }[ext];
      for (const item of rows) {
        if (!magic || !bytes.subarray(0,8).toString("hex").startsWith(magic) || !item.accepted_formats.map(normalize).includes(ext))
          invalid("Invalid file type. Allowed formats: " + item.accepted_formats.join(", "));
        if (bytes.length > Number(item.max_size_mb) * 1048576) invalid("Maximum file size is " + item.max_size_mb + " MB.");
      }
    }
  }
  if (previous?.file_path && previous.file_path !== doc.file_path) {
    const version = { ...previous, document_id: previous.id, id: crypto.randomUUID() };
    await client.query("INSERT INTO app_records(id,table_name,data,branch_id) VALUES($1,'document_versions',$2,$3)",
      [version.id, version, previous.branch_id || rows[0]?.branch_id || null]);
  }
  if (!rows.length) return;
  const status = remove ? "pending" : ({ approved: "accepted", rejected: "resubmit" }[doc.status] || "uploaded");
  await client.query(
    `UPDATE student_checklist_items SET status_code=$2, document_record_id=$3, rejection_reason=$4,
       waiver_reason=NULL, waived_by=NULL, satisfied_by_item_id=NULL, updated_at=now() WHERE id=ANY($1::uuid[])`,
    [rows.map(item => item.id), status, remove ? null : doc.id, status === "resubmit" ? doc.admin_comments : ""]);
}

const normalize = value => String(value).toLowerCase().replace(/^\./, "").replace(/^jpeg$/, "jpg");
function invalid(message) {
  throw Object.assign(new Error(message), { code: "INVALID_DOCUMENT" });
}
