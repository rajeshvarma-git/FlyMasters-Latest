import {UserFacingError} from "./UserFacingError.mjs";
import { applicationField } from "../../src/shared/applicationFields.mjs";
import { replyLabel, validDueDate } from "../../src/shared/documentDue.mjs";
import { requirements } from "./studentRequirements.mjs";
import { sameCountry } from "./documentTargeting.mjs";
import { jsonUpsert, withTransaction } from "./db.mjs";
import {
  applyApplicationStatus, applicationIdFor, applicationNotificationId, buildApplicationEvent,
  findExistingOpenApplication, shortlistApplicationPatch,
} from "./applicationWorkflow.mjs";

function refuse(status, message) {
  throw Object.assign(new UserFacingError(message), { httpStatus: status });
}

// Serialize starts for the same student, including different shortlist rows.
// A calling assignment and a matching email are not counseling authority.
async function lockStudent(client, ref, aliases, scope) {
  if (!ref) refuse(409, "Link this student to a portal account first.");
  let { rows } = await client.query(`
    SELECT id, branch_id, data FROM app_records WHERE table_name='student_leads'
      AND (id=$1 OR data->>'user_id'=$1) ORDER BY id FOR UPDATE`, [String(ref)]);
  if (!rows.length) {
    ({rows} = await client.query(`
      SELECT id, branch_id, to_jsonb(s) AS data FROM student_leads s
      WHERE id::text=$1 OR user_id::text=$1 ORDER BY id FOR UPDATE`, [String(ref)]));
  }
  const row = rows[0];
  if (rows.length !== 1 || !scope || (!scope.allBranches && !scope.branchIds?.includes(String(row.branch_id)))
      || !row.data.assigned_counselor_id || !aliases.has(String(row.data.assigned_counselor_id))) {
    refuse(403, "A unique student assignment in your branch is required.");
  }
  if (row.data.entity_type !== "student" && row.data.lead_status !== "converted") {
    refuse(409, "Convert the lead before starting an application.");
  }
  if (!row.data.user_id) refuse(409, "Link this student to a portal account first.");
  const preference = String(row.data.preferences?.preferred_intake || "").trim();
  return {
    id: String(row.id), userId: String(row.data.user_id), branchId: row.branch_id,
    preferredIntake: /^(not decided|not sure|undecided|need guidance)$/i.test(preference) ? "" : preference.slice(0, 40),
  };
}

async function read(client, table, id, lock = false) {
  const {rows:[row]} = await client.query(
    "SELECT id,data FROM app_records WHERE table_name=$1 AND id=$2" + (lock ? " FOR UPDATE" : ""), [table,id]);
  if (!row) refuse(404, "Record not found.");
  return { ...row.data, id: row.id };
}

export function saveCounselorApplication({ id, actor, aliases, scope, status, comments, intake, course, replyBy }) {
  return withTransaction(async client => {
    const table = status ? "applications" : "university_shortlists";
    const field = status ? "user_id" : "student_id";
    const snapshot = await read(client, table, id);
    const student = await lockStudent(client, snapshot[field], aliases, scope);
    const row = await read(client, table, id, true);
    if (row[field] !== snapshot[field]) refuse(409, "Student changed. Please refresh.");
    const now = new Date().toISOString();
    const opts = {client, branchId:student.branchId};
    let application, event;
    if (status) {
      if (snapshot.status !== row.status && row.status !== status) refuse(409, "Application changed. Refresh and retry.");
      if (row.status === "withdrawn" && status !== "withdrawn") refuse(409, "The application was withdrawn.");
      if (replyBy !== undefined && (status !== "offer_received" || (replyBy !== null && !validDueDate(replyBy)))) {
        refuse(400, "Choose an offer reply date of today or later.");
      }
      if ((replyBy === undefined || replyBy === row.reply_by) && !course && row.status === status && (row.counselor_comments || "") === comments && (!intake || row.intake_term===intake)) {
        return { application: row, already: true };
      }
      const changed = applyApplicationStatus(row, status, { comments, actor, at: now });
      if (changed.error) refuse(409, changed.error);
      application = { ...changed.next, counselor_id: actor.id, intake_term: intake || row.intake_term };
      if (status === "submitted_to_university" && !applicationField(row.course_name)) application.course_name = applicationField(course);
      if (replyBy !== undefined) application.reply_by = replyBy;
      event = buildApplicationEvent({ application, fromStatus: row.status, status,
        deadline: application.reply_by, type: status === row.status ? "note" : "status", note: comments, actor, at: now });
    } else {
      if (row.student_consent !== true || row.student_decision === "declined" || row.status === "declined") {
        refuse(409, "The student must give consent before you start the application.");
      }
      const term = intake || student.preferredIntake;
      const courseName = applicationField(row.course_name) || applicationField(course);
      if (!courseName && !row.application_id) refuse(409, "Enter the course before starting an application.");
      const {rows} = await client.query(`
        SELECT id,data FROM app_records WHERE table_name='applications'
          AND data->>'user_id'=ANY($1::text[]) ORDER BY id FOR UPDATE`, [[student.userId,student.id]]);
      const apps = rows.map(r => ({ ...r.data, id:r.id }));
      const existing = apps.find(a => a.id === row.application_id || a.shortlist_id === row.id)
        || findExistingOpenApplication(apps, {userId:student.userId, shortlistId:row.id,
          universityId:row.university_id, universityName:row.university_name, courseName, intake:term});
      if (row.application_id && existing?.id !== row.application_id) refuse(409, "Check the existing application link.");
      if (existing) {
        await jsonUpsert(table, shortlistApplicationPatch(row, existing, now), opts);
        return { application:existing, already:true };
      }
      if (row.status === "applied") refuse(409, "Check the existing application link.");
      const parts = String(row.location || "").split(",").map(s=>s.trim()).filter(Boolean);
      application = {
        id: applicationIdFor({userId:student.userId,shortlistId:row.id}),
        user_id:student.userId, student_email:row.student_email || null, shortlist_id:row.id,
        university_id:row.university_id || null, university_name:row.university_name || "",
        course_name:courseName, country:row.country || parts.at(-1) || "", city:parts.length > 1 ? parts[0] : "",
        intake_term:term, priority_level:row.priority_level || "medium", status:"in_progress",
        notes:"", counselor_comments:comments, counselor_id:actor.id, started_by:"counselor",
        status_changed_at:now, created_at:now, updated_at:now,
      };
      event = buildApplicationEvent({application,status:"in_progress",type:"started",key:"started",note:comments,actor,at:now});
    }
    await persist(client, application, event, opts, [student.id, student.userId]);
    if (!status) {
      const university = [application.university_name, application.course_name].filter(Boolean).join(" — ") || "your university";
      await jsonUpsert("notifications", {
        id: applicationNotificationId(application.id, student.userId), user_id: student.userId,
        title: "Application started", message: "Your counselor has started your application to " + university + ".",
        type: "info", action_url: "/student/applications", is_read: false, created_at: now,
      }, opts);
    }
    // The application row is locked. A retry observes the saved date and cannot alert twice.
    if (status === "offer_received" && row.status === status && (row.reply_by ?? null) !== application.reply_by) {
      const university = application.university_name || "Your offer";
      const detail = application.reply_by ? replyLabel(application.reply_by) : "Reply date cleared";
      await jsonUpsert("notifications", {
        id: "offer-date:" + event.id, user_id: student.userId, title: "Offer reply date changed",
        message: university + " · " + detail, type: "info",
        action_url: "/student/applications", is_read: false, created_at: now,
      }, opts);
    }
    return {application, statusChanged: row.status !== status};
  });
}

// Admin changes are validated by the scoped route.
// Reject an obsolete snapshot instead of overwriting a concurrent submission.
export function commitApplicationChange(before, next, event) {
  return withTransaction(async client => {
    const current = await read(client, "applications", before.id, true);
    if (current.user_id !== before.user_id || current.status !== before.status ||
        current.updated_at !== before.updated_at || current.shortlist_id !== before.shortlist_id) return false;
    await persist(client, next, event, {client, preserveBranch:true}, [String(before.user_id)]);
    return true;
  });
}

async function persist(client, application, event, opts, studentKeys) {
  if (application.status === "enrolled") refuse(409, "Release 1 ends at offer accepted.");
  if (application.status === "submitted_to_university" && event.from_status !== application.status) {
    if (!applicationField(application.course_name)) refuse(409, "Enter the course before submission.");
    if (!applicationField(application.intake_term)) refuse(409, "Enter the intake before submission.");
    await requireApprovedDocuments(client, application);
    application.university_reference = String(event.notes || "").trim();
    if (!application.university_reference) refuse(409, "Enter the university reference or submission note.");
  }
  if (!event.updated_by_name && event.updated_by) {
    const { rows } = await client.query("SELECT user_metadata FROM auth_users WHERE id=$1", [event.updated_by]);
    const profile = rows[0]?.user_metadata || {};
    event.updated_by_name = profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(" ") || profile.name || event.updated_by;
  }
  if (event.event_type === "note") event.is_visible_to_student = false;
  await jsonUpsert("applications", application, opts);
  await jsonUpsert("application_status_updates", event, opts);
  // Only explicit links may change. Preserve consent and other student fields.
  await client.query(`
    UPDATE app_records SET data=data || $1::jsonb, updated_at=now()
    WHERE table_name='university_shortlists'
      AND (data->>'student_id'=ANY($2::text[]) OR data->>'application_id'=$4)
      AND ((id=$3 AND coalesce(data->>'application_id','')='') OR data->>'application_id'=$4)`,
    [JSON.stringify(shortlistApplicationPatch({}, application, application.updated_at)), studentKeys,
      application.shortlist_id || null, application.id]);
}

// Run inside the same transaction for both staff write paths. A missing
// checklist cannot prove eligibility. Never infer a country from another case.
async function requireApprovedDocuments(client, app) {
  const leads = await client.query(
    "SELECT id,data,branch_id FROM app_records WHERE table_name='student_leads' AND (id=$1 OR data->>'user_id'=$1)", [app.user_id]);
  if (leads.rowCount !== 1 || !app.country) refuse(409, "Confirm the student and application country before submission.");
  const lead = leads.rows[0];
  const { lists } = await requirements(client,{...lead.data,id:lead.id,branch_id:lead.branch_id},true);
  const applicable = lists.filter(l => sameCountry(l.country,app.country) || l.country.toLowerCase()==="all");
  if (!applicable.some(l=>l.version)) refuse(409, "Activate the " + app.country + " document checklist before submission.");
  const missing = applicable.flatMap(l=>l.items).filter(item=>item.requirement==="mandatory" &&
    !["accepted","not_required"].includes(item.status_code));
  if (missing.length) refuse(409, "Documents awaiting approval: " + [...new Set(missing.map(item => item.name))].sort().join(", "));
}
