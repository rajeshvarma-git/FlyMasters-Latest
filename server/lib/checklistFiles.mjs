import JSZip from "jszip";
import { documentFormats, normalizeFormat as normalize } from "../../src/shared/documentFormats.mjs";
import { requirements } from "./studentRequirements.mjs";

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
  const ext = normalize(doc.file_path?.split(".").pop());
  const word = documentFormats[ext]?.word;
  if (studentId && (rows.length || word)) {
    if (owner !== studentId)
      invalid("The document owner and type must match.");
    if (rows.length) doc.branch_id = rows[0].branch_id;
    if (!remove) {
      if (doc.status !== "uploaded" || !doc.file_path?.startsWith(studentId + "/"))
        invalid("Upload a file from your own folder.");
      const file = await client.query("SELECT data_url FROM app_storage WHERE path=$1 FOR SHARE", [doc.file_path]);
      const data = file.rows[0]?.data_url || "";
      const bytes = Buffer.from(data.split(";base64,")[1] || "", "base64");
      const validType = await matchesDocumentType(ext,bytes);
      if (word && (!validType || !(await allowsWord(client,owner,doc.document_type,ext,bytes.length))))
        invalid("Word files are not allowed for this document.");
      for (const item of rows) {
        if (!validType || !item.accepted_formats.map(normalize).includes(ext))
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
  // A real file supersedes an Admin waiver for its own type (unchanged behaviour).
  if (!remove) await client.query(
    "UPDATE student_checklist_items SET waiver_reason=NULL, waived_by=NULL, updated_at=now() WHERE id=ANY($1::uuid[]) AND waived_by IS NOT NULL",
    [rows.map(item => item.id)]);
  await reconcileChecklistItems(client, owner, { names: [doc.document_type],
    pending: remove ? null : doc, removedId: remove ? doc.id : null });
}

const key = value => String(value ?? "").trim().toLowerCase();
const approvedFile = f => f.status === "approved" && f.reviewed_by && f.reviewed_at && f.stored;

/**
 * Documents v2 (docs/delivery/DOCUMENTS-V2.md): a checklist item's status is
 * derived from the student's files of that type, plus an Admin waiver.
 * Runs inside the caller's transaction. `pending` is a file row being written
 * in the same transaction; `removedId` a file being deleted.
 * Returns the changes it made (or would make with { dryRun: true }).
 */
export async function reconcileChecklistItems(client, owner, { names = null, pending = null, removedId = null,
  itemIds = null, dryRun = false, actor = "system:documents-v2" } = {}) {
  const lead = (await client.query(
    "SELECT id, data->>'user_id' AS user_id FROM app_records WHERE table_name='student_leads' AND (id=$1 OR data->>'user_id'=$1) ORDER BY id LIMIT 1",
    [String(owner)])).rows[0];
  const ids = [...new Set([String(owner), lead?.id, lead?.user_id].filter(Boolean))];
  const wanted = names ? names.map(key) : null;
  const items = (await client.query(
    `SELECT i.id, i.status_code, i.document_record_id, i.rejection_reason, i.waived_by, i.waiver_reason,
            i.satisfied_by_item_id, lower(trim(coalesce(i.pinned->>'name', d.name))) AS name
       FROM student_checklist_items i
       JOIN student_checklists c ON c.id=i.student_checklist_id AND c.is_active
       JOIN document_master d ON d.id=i.document_master_id
      WHERE c.student_id = ANY($1::text[])
        AND ($2::text[] IS NULL OR lower(trim(coalesce(i.pinned->>'name', d.name))) = ANY($2::text[]))
        AND ($3::uuid[] IS NULL OR i.id = ANY($3::uuid[]))
      ORDER BY i.id FOR UPDATE OF i`,
    [ids, wanted, itemIds])).rows;
  if (!items.length) return [];
  let files = (await client.query(
    `SELECT r.id, r.data, r.updated_at,
            EXISTS(SELECT 1 FROM app_storage a WHERE a.path=r.data->>'file_path' AND length(a.data_url)>0) AS stored
       FROM app_records r WHERE r.table_name='documents' AND r.data->>'user_id' = ANY($1::text[])`,
    [ids])).rows.map(r => ({ ...r.data, id: r.id, updated_at: r.data.updated_at || r.updated_at, stored: r.stored }));
  if (removedId) files = files.filter(f => f.id !== removedId);
  if (pending) {
    const stored = pending.file_path ? (await client.query(
      "SELECT 1 FROM app_storage WHERE path=$1 AND length(data_url)>0", [pending.file_path])).rowCount > 0 : false;
    files = files.filter(f => f.id !== pending.id).concat({ ...pending, stored, updated_at: pending.updated_at || new Date().toISOString() });
  }
  files = files.filter(f => !f.archived && f.file_path);
  const changes = [];
  for (const item of items) {
    if (item.status_code === "not_required" && item.waived_by && String(item.waiver_reason || "").trim()) continue;
    const mine = files.filter(f => key(f.document_type) === item.name)
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
    const approved = mine.find(approvedFile);
    const latest = mine[0];
    let next;
    if (approved) next = { status_code: "accepted", document_record_id: approved.id, rejection_reason: "" };
    else if (latest?.status === "rejected") next = { status_code: "resubmit", document_record_id: latest.id, rejection_reason: latest.admin_comments || "" };
    else if (latest) next = { status_code: "uploaded", document_record_id: latest.id, rejection_reason: "" };
    // No file: keep a counselor's own note or status (e.g. "resubmit" with a reason, reuse from another
    // list); only claims that need evidence fall back to pending.
    else if (!item.document_record_id && !["accepted", "uploaded"].includes(item.status_code)) continue;
    else next = { status_code: "pending", document_record_id: null, rejection_reason: "" };
    if (item.status_code === next.status_code && (item.document_record_id || null) === next.document_record_id
      && String(item.rejection_reason || "") === next.rejection_reason && !item.satisfied_by_item_id) continue;
    changes.push({ item: item.id, name: item.name, from: item.status_code, to: next.status_code, file: next.document_record_id });
    if (!dryRun) await client.query(
      `UPDATE student_checklist_items SET status_code=$2, document_record_id=$3, rejection_reason=$4,
         satisfied_by_item_id=NULL, updated_by=$5, updated_at=now() WHERE id=$1`,
      [item.id, next.status_code, next.document_record_id, next.rejection_reason, actor]);
  }
  return changes;
}

export async function matchesDocumentType(extension, bytes, mime) {
  const ext = normalize(extension);
  if (!Object.hasOwn(documentFormats, ext)) return false;
  const format = documentFormats[ext];
  if (mime === 'image/jpg' || mime === 'image/pjpeg') mime = 'image/jpeg';
  if (mime !== undefined && mime !== format.mime && mime !== 'application/octet-stream') return false;
  if (!bytes.subarray(0,8).toString('hex').startsWith(format.prefix)) return false;
  if (ext !== 'docx') return true;
  // Inspect the archive directory only. Never extract user uploads.
  try {
    const archive = await JSZip.loadAsync(bytes);
    const entry = archive.file('word/document.xml');
    return entry?.unsafeOriginalName === 'word/document.xml';
  } catch {
    return false;
  }
}

export async function allowsWord(db, owner, type, ext, size) {
  const {rows} = await db.query(`SELECT id,branch_id,data FROM app_records WHERE table_name='student_leads'
    AND data->>'user_id'=$1 AND coalesce(data->>'merged_into','')=''`,[owner]);
  for (const row of rows) {
    const {lists} = await requirements(db,{...row.data,id:row.id,branch_id:row.branch_id});
    const matches = lists.flatMap(list=>list.items).filter(item=>item.name.trim().toLowerCase()===type.trim().toLowerCase());
    if (matches.length && matches.every(item=>item.upload_allowed && item.accepted_formats?.map(normalize).includes(ext)
        && size <= Math.min(20,Number(item.max_size_mb || 20))*1048576)) return true;
  }
  return false;
}

function invalid(message) {
  throw Object.assign(new Error(message), { code: "INVALID_DOCUMENT" });
}
