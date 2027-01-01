import { inboxNotification } from "../lib/inboxEvents.mjs";
import { activityActor, withTransaction, jsonUpsert } from "./db.mjs";
import { syncChecklistFile } from "./checklistFiles.mjs";
import { reasonProblem } from "../../src/shared/reasonRule.mjs";
import { staffOnlyForStudentRef } from "./staffOnlyDocuments.mjs";

/**
 * The student update for a review. Always a full sentence that names the document.
 * The reviewer's comment follows as a note or a reason. A blank comment adds nothing.
 */
export function reviewMessage(documentType, status, comments, via) {
  const comment = String(comments ?? "").trim();
  if (status === "approved") {
    const from = via === "admin" ? "Note from Fly Masters" : "Note from your counselor";
    return `${documentType} was approved.` + (comment ? ` ${from}: ${comment}` : "");
  }
  return `${documentType} was rejected. Please upload a corrected file.` + (comment ? ` Reason: ${comment}` : "");
}

export async function reviewDocument(req, res, document, via, status, comments) {
  const problem = status === "rejected" && reasonProblem(comments, "reason for the student");
  if (problem) return res.status(400).json({ error: problem });
  const quiet = await staffOnlyForStudentRef(document.user_id, document.document_type);
  const result = await withTransaction(async client => {
    await activityActor(client,req);
    const locked = await client.query("SELECT data,branch_id FROM app_records WHERE table_name='documents' AND id=$1 FOR UPDATE", [req.params.id]);
    const found = locked.rows[0]?.data;
    if (!found) {
      if (via === "admin") return {missing:true};
      const sql = await client.query("UPDATE documents SET status=$2 WHERE id::text=$1 AND status NOT IN ('approved','rejected') RETURNING id", [req.params.id, status]);
      if(sql.rowCount)await client.query(`SELECT activity_add(min(id),NULL,'document',$2,$3,now(),
        jsonb_build_object('value',$4::text),'sql-review:'||$5) FROM app_records
        WHERE table_name='student_leads' AND (id=$1 OR data->>'user_id'=$1) HAVING count(*)=1`,
        [document.user_id,req.user.id,req.user.role,status,req.params.id]);
      return sql.rowCount ? { ok: true } : null;
    }
    if (found.archived || found.user_id !== document.user_id || found.document_type !== document.document_type) return null;
    if (["approved", "rejected"].includes(found.status) || found.file_path !== (req.body.file_path ?? document.file_path)) return null;
    if (!found.file_path || !(await client.query("SELECT 1 FROM app_storage WHERE path=$1 AND length(data_url)>0 FOR SHARE", [found.file_path])).rowCount)
      return { missing: true };
    if (via === "admin" && status === "approved") {
      const linked = await client.query(`SELECT 1 FROM student_checklist_items i
        JOIN student_checklists c ON c.id=i.student_checklist_id AND c.is_active
        JOIN app_records l ON l.id=c.student_id AND l.table_name='student_leads'
        WHERE i.document_record_id=$1 OR ((l.data->>'user_id'=$2 OR l.id=$2)
          AND lower(trim(i.pinned->>'name'))=lower(trim($3))) LIMIT 1`, [req.params.id,found.user_id,found.document_type]);
      if (linked.rowCount) return { counselorOnly: true };
    }
    const now = new Date().toISOString();
    const next = {
      ...found,
      status,
      admin_comments: comments !== undefined ? comments : found.admin_comments,
      reviewed_by: req.user.id,
      reviewed_via: via,
      reviewed_at: now,
      updated_at: now,
    };
    await jsonUpsert("documents", next, { client, preserveBranch: true });
    await syncChecklistFile(client, next);
    if (quiet) return { ok: true, notified: false };
    await inboxNotification({
      id: crypto.randomUUID(),
      user_id: found.user_id,
      title: status === "approved" ? "Document approved" : "Document rejected",
      message: reviewMessage(found.document_type, status, comments, via),
      type: status === "approved" ? "success" : "error",
      action_url: "/student/documents",
      created_at: now,
      is_read: false,
    }, { client, branchId: locked.rows[0].branch_id });
    return { ok: true };
  });
  if (result?.counselorOnly) return res.status(409).json({error:"The assigned counselor must approve checklist files in Documents."});
  if (result?.missing) return res.status(409).json({ error: "Upload a file before review." });
  if (!result) return res.status(409).json({ error: "Document already reviewed. Refresh to see the latest file." });
  res.json(result);
}
