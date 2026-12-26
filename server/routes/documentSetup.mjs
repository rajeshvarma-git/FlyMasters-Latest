import { inboxNotification } from "../lib/inboxEvents.mjs";
import {UserFacingError} from "../lib/UserFacingError.mjs";
import { defaultFormats, normalizeFormat, supportedFormats } from "../../src/shared/documentFormats.mjs";
import { isServerFault, fail as failRequest, readOr } from "../lib/operations.mjs";
import { checkDocumentName } from "../lib/documentName.mjs";
/**
 * One place to set up the documents students must upload — shared by the
 * admin portal and the counsellor portal (it replaces the admin "Document
 * master" + "Document lists (legacy)" pair and the counsellor "Set up
 * documents" screen, which wrote to the same rows with different forms).
 *
 * The store is `document_checklists`, the rows the student Documents page and
 * every per-student checklist are built from. The CRM 2.6 `document_master`
 * table (used by the versioned Country checklists builder) is kept in step:
 * a document added here is added there, and any master-only document shows
 * up here as "not asked automatically" so there is a single list.
 *
 * Targeting (see lib/documentTargeting.mjs):
 *   Country   — a counsellor picks from their own countries (one country is
 *               chosen for them; several give a choice plus "All my
 *               countries"). Admin picks any country or All.
 *   Students  — one or more named students (the default and the normal case),
 *               or — only when the request says `all_students: true` — every
 *               student (a counsellor's are only their own). A named-student
 *               document goes to them only, whatever the country, and they
 *               are told about it straight away. A request that names no
 *               student and does not ask for "all students" is refused; the
 *               server never infers "everyone in the country".
 *   Staff only — kept for staff; never shown to or asked of a student.
 */
import express from "express";
import crypto from "crypto";
import { pool, jsonTable, jsonUpsert, withTransaction } from "../lib/db.mjs";
import { ROLES, ADMIN_ROLES, session, requireRole, branchScope, audit, auditOn } from "../lib/auth.mjs";
import { unaskedLibraryItem, documentCountries, normalizeCountry, isStudentAudience } from "../lib/documentTargeting.mjs";
import { countryDocumentApproval, setCountryDocumentsEnabled } from "../lib/countryDocumentApproval.mjs";
import { documentUploadAuthorization, setDocumentUploadAuthorization } from "../lib/documentUploadAuthorization.mjs";
import { myAssignedLeads, resolveCounselorAliases } from "./counselor.mjs";

const router = express.Router();

const DOC_ROLES = [...ADMIN_ROLES, ROLES.BRANCH_HEAD, ROLES.COUNSELOR];
const docAuth = [session, requireRole(DOC_ROLES, "Staff"), branchScope];

const DEFAULT_COUNTRIES = ["USA", "UK", "Canada", "Australia", "Germany", "Ireland", "New Zealand", "France", "Netherlands", "UAE"];

const isAdmin = (req) => ADMIN_ROLES.includes(req.user?.role);
const audienceBranches = req => req.user.role === ROLES.SUPER_ADMIN || req.scope?.allBranches
  ? null : req.scope?.branchIds || [];
const isCounselor = (req) => req.user?.role === ROLES.COUNSELOR;

const asList = (value) => (Array.isArray(value) ? value : String(value || "").split(","))
  .map((item) => String(item).trim())
  .filter(Boolean);

function fail(res, error, status = 400) {
  const requested = error?.status || status;
  return failRequest(res, isServerFault(error) || requested >= 500 ? 500 : requested, "request", error);
}

/** Every country the platform knows about (document_countries + the defaults). */
async function knownCountries() {
  const rows = await jsonTable("document_countries").catch(readOr("document_countries"));
  const names = rows
    .filter((row) => row.is_active !== false && String(row.name || "").toLowerCase() !== "all")
    .map((row) => normalizeCountry(row.name));
  return [...new Set([...DEFAULT_COUNTRIES, ...names].filter(Boolean))].sort();
}

/** The countries this counsellor works on, from their profile's specializations. */
async function counselorCountries(userId) {
  const known = await knownCountries();
  const knownLower = new Set(known.map((c) => c.toLowerCase()));
  const [sql, json] = await Promise.all([
    pool.query(
      `SELECT specializations FROM counselor_users
        WHERE id::text = $1 OR lower(email) = (SELECT lower(email) FROM auth_users WHERE id::text = $1 LIMIT 1)`,
      [String(userId)],
    ).catch(readOr("auth_users")),
    jsonTable("counselors").catch(readOr("counselors")),
  ]);
  const raw = [
    ...sql.rows.flatMap((row) => asList(row.specializations)),
    ...json
      .filter((row) => String(row.user_id) === String(userId) || String(row.auth_user_id || "") === String(userId))
      .flatMap((row) => asList(row.specializations)),
  ];
  const mine = [...new Set(raw.map(normalizeCountry).filter((c) => knownLower.has(c.toLowerCase())))];
  return { countries: mine.length ? mine.sort() : known, fromProfile: mine.length > 0 };
}

function personName(row) {
  return [row.first_name, row.last_name].filter(Boolean).join(" ").trim() || row.email || "Student";
}

/** The students this person may aim a document at. */
async function studentsFor(req) {
  const calling = isCounselor(req);
  const leads = calling ? (await myAssignedLeads(req.user.id, req.scope)).leads
    : await jsonTable("student_leads", { scope: req.scope });
  return pickerStudents(leads.filter(lead => !lead.merged_into && (calling || lead.user_id ||
    lead.entity_type === "student" || lead.lead_status === "converted" || lead.lead_stage === "converted")));
}

// Merge only scoped rows with a shared identity. Names and family emails can repeat.
export function pickerStudents(leads) {
  const people = new Map();
  const converted = row => row.entity_type === "student" || row.lead_status === "converted" || row.lead_stage === "converted";
  for (const lead of [...leads].sort((a,b)=>Number(converted(b))-Number(converted(a)))) {
    const id = String(lead.user_id || lead.id);
    const person = people.get(id) || {
      id, lead_id:String(lead.id), lead_ids:[], name:personName(lead), email:lead.email || "", countries:[],
    };
    person.lead_ids.push(String(lead.id));
    person.countries = [...new Set([...person.countries, ...asList(lead.preferred_countries).map(normalizeCountry)])];
    people.set(id,person);
  }
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

const indexStudents = students => new Map(students.flatMap(s=>[s.id,...s.lead_ids].map(id=>[id,s])));

/**
 * Bring any document defined only in the CRM 2.6 document master into the
 * one list. It arrives switched off ("not asked automatically") so nothing
 * changes for any student until someone turns it on.
 */
async function absorbMasterOnlyDocuments(rows) {
  const { rows: master } = await pool.query("SELECT * FROM document_master").catch(readOr("document_master"));
  const known = new Set(rows.map((row) => String(row.document_type || "").trim().toLowerCase()));
  const added = [];
  for (const doc of master) {
    const name = String(doc.name || "").trim();
    if (!name || known.has(name.toLowerCase())) continue;
    const row = {
      id: `dm-${doc.id}`,
      document_type: name,
      description: doc.description || "",
      is_required: true,
      is_active: false,
      staff_only: Boolean(doc.restricted_visible),
      max_file_size_mb: Number(doc.max_size_mb || 20),
      allowed_file_types: Array.isArray(doc.accepted_formats) && doc.accepted_formats.length ? doc.accepted_formats : ["pdf"],
      country: (doc.country_scope || ["All"])[0] || "All",
      countries: Array.isArray(doc.country_scope) && doc.country_scope.length ? doc.country_scope : ["All"],
      degree_type: "All",
      degree_types: ["All"],
      student_ids: [],
      counselor_scope_ids: [],
      source: "document_master",
      document_master_id: doc.id,
      display_order: 99,
      created_by_role: "admin",
      created_at: doc.created_at ? new Date(doc.created_at).toISOString() : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await jsonUpsert("document_checklists", row);
    known.add(name.toLowerCase());
    added.push(row);
  }
  return added;
}

// Older documents may predate branch stamping. Only infer a single
// unambiguous home branch for their creator, never a global default.
async function branchCreatorMap(req) {
  if (req.user.role !== ROLES.BRANCH_HEAD) return new Map();
  const { rows } = await pool.query(`SELECT user_id, branch_id FROM user_roles
    WHERE branch_id IS NOT NULL AND role IN ('admin','super_admin','branch_head','counselor','telecaller')`);
  return new Map(rows.map(row => [String(row.user_id), String(row.branch_id)]));
}

/** Whether this person may change this row. Admin: anything. Counsellor: their own rows. */
function canEdit(req, row, aliases, creators) {
  if (isAdmin(req)) return true;
  if (req.user?.role === ROLES.BRANCH_HEAD) {
    const branch = row.branch_id || creators.get(String(row.created_by));
    return Boolean(row.created_by && branch && req.scope?.branchIds?.includes(String(branch)));
  }
  return Boolean(row.created_by && aliases.has(String(row.created_by)));
}

/** Rows a counsellor should see: everything global, their own, and anything aimed at their students. */
function visibleTo(req, row, aliases, studentIds) {
  if (!isCounselor(req)) return true;
  if (row.created_by && aliases.has(String(row.created_by))) return true;
  const targets = asList(row.student_ids);
  if (targets.length) return targets.some((id) => studentIds.has(id));
  const scope = asList(row.counselor_scope_ids);
  if (scope.length) return scope.some((id) => aliases.has(id));
  return true;
}

/** Unique students (a student can be reached by their user id or lead id). */
function studentGroup(list) {
  const seen = new Map();
  for (const student of list) if (student && !seen.has(student.id)) seen.set(student.id, student);
  return [...seen.values()];
}

/** The ids stored on a row for these students: portal user id and lead id. */
const studentIdPairs = (list) => [...new Set(list.flatMap((s) => [s.id, ...s.lead_ids]).filter(Boolean))];

/** The students a row is aimed at, one entry per student (a student is stored under a user id and a lead id). */
function targetStudents(row, studentsById) {
  const seen = new Set();
  const named = [];
  let others = false;
  for (const id of asList(row.student_ids)) {
    const student = studentsById.get(id);
    if (!student) { others = true; continue; }
    if (seen.has(student.id)) continue;
    seen.add(student.id);
    named.push({ id: student.id, lead_id: student.lead_id, name: student.name, email: student.email });
  }
  return { named, others };
}

function describe(row, studentsById) {
  const targets = asList(row.student_ids);
  const countries = documentCountries(row);
  const legacyDegrees = asList(row.degree_types).filter((d) => d.toLowerCase() !== "all");
  const { named, others } = targetStudents(row, studentsById);
  const studentsLabel = targets.length
    ? [...named.map((s) => s.name), ...(others ? ["other students"] : [])].join(", ")
    : isStudentAudience(row) ? "No students selected"
      : asList(row.counselor_scope_ids).length ? "All students of the counsellor who added it" : Array.isArray(row.audience_branch_ids) ? "All students in selected branches" : "All students";
  return {
    ...row,
    library: unaskedLibraryItem(row),
    is_active: unaskedLibraryItem(row) ? false : row.is_active,
    countries_label: countries.length ? countries.join(", ") : "All countries",
    students_label: studentsLabel,
    // "students" = aimed at the named students only; "all" = every student the
    // country/scope rules allow (older rows without a stored audience too).
    audience: targets.length || isStudentAudience(row) ? "students" : "all",
    target_students: named,
    has_other_target_students: others,
    legacy_degrees: legacyDegrees,
  };
}

async function approvalStudent(req, ref) {
  const student = (await studentsFor(req)).find((item) => String(item.id) === String(ref) || String(item.lead_id) === String(ref));
  if (!student) {
    const error = new UserFacingError("This student is not available to you.");
    error.status = 403;
    throw error;
  }
  return student;
}

router.get(["/api/document-setup/students/:id/country-documents-approval", "/api/counselor/document-setup/students/:id/country-documents-approval"], docAuth, async (req, res) => {
  try {
    const student = await approvalStudent(req, req.params.id);
    const approval = await countryDocumentApproval(student);
    res.json({ student_id: student.id, enabled: approval?.enabled === true, approval: approval || null });
  } catch (error) { fail(res, error, 403); }
});

router.put(["/api/document-setup/students/:id/country-documents-approval", "/api/counselor/document-setup/students/:id/country-documents-approval"], docAuth, async (req, res) => {
  try {
    const student = await approvalStudent(req, req.params.id);
    const approval = await setCountryDocumentsEnabled(student, req.body?.enabled === true, req.user.id);
    await audit(req, "document_setup.country_documents_approval", "student_country_document_approvals", approval.id, { student_id: student.id, enabled: approval.enabled }).catch(() => null);
    res.json({ student_id: student.id, enabled: approval.enabled, approval });
  } catch (error) { fail(res, error, 403); }
});

/**
 * Document-upload authorisation. Until the counsellor has reviewed the
 * student's profile and enabled this, the student cannot upload anything
 * (enforced in the student data policy, not just on the page). Optional
 * `document_types` limits it to chosen documents; leaving it out authorises
 * every applicable one. Separate from the country-wise approval above.
 */
router.get(["/api/document-setup/students/:id/document-upload-authorization", "/api/counselor/document-setup/students/:id/document-upload-authorization"], docAuth, async (req, res) => {
  try {
    const student = await approvalStudent(req, req.params.id);
    const authorization = await documentUploadAuthorization(student);
    res.json({
      student_id: student.id,
      enabled: authorization?.enabled === true,
      scope: authorization?.enabled === true ? authorization.scope || "all" : null,
      document_types: authorization?.enabled === true ? authorization.document_types || [] : [],
      authorization: authorization || null,
    });
  } catch (error) { fail(res, error, 403); }
});

router.put(["/api/document-setup/students/:id/document-upload-authorization", "/api/counselor/document-setup/students/:id/document-upload-authorization"], docAuth, async (req, res) => {
  try {
    const student = await approvalStudent(req, req.params.id);
    const enabled = req.body?.enabled === true;
    const documentTypes = Array.isArray(req.body?.document_types) ? req.body.document_types : null;
    const authorization = await setDocumentUploadAuthorization(student, { enabled, documentTypes }, req.user.id);
    await audit(req, "document_setup.document_upload_authorization", "student_document_upload_authorizations", authorization.id, {
      student_id: student.id,
      enabled: authorization.enabled,
      scope: authorization.scope,
      document_types: authorization.document_types,
    }).catch(() => null);
    res.json({
      student_id: student.id,
      enabled: authorization.enabled,
      scope: authorization.enabled ? authorization.scope : null,
      document_types: authorization.enabled ? authorization.document_types : [],
      authorization,
    });
  } catch (error) { fail(res, error, 403); }
});

/** Tell named students a document is needed: bell + their chat (which reaches WhatsApp). */
export async function notifyTargeted(row, students) {
  if (row.staff_only || row.is_active === false) return;
  const now = new Date().toISOString();
  const portalUrl = String(process.env.PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  // A student who already sent this document, or has it approved, is not asked again.
  const { rows: sent } = await pool.query(`SELECT DISTINCT data->>'user_id' AS id FROM app_records WHERE table_name='documents'
    AND data->>'user_id'=ANY($1::text[]) AND lower(trim(data->>'document_type'))=lower(trim($2))
    AND coalesce(data->>'archived','false')<>'true' AND lower(coalesce(data->>'status','')) IN ('approved','accepted','verified','pending','uploaded','under_review')`,
    [students.map(student => String(student.id)), String(row.document_type || "")]);
  const done = new Set(sent.map(item => item.id));
  for (const student of students) {
    if (done.has(String(student.id))) continue;
    await inboxNotification({
      id: crypto.randomUUID(),
      user_id: student.id,
      title: "New document needed",
      message: `Please upload ${row.document_type}${row.description ? ` — ${row.description}` : ""}.`,
      type: "warning",
      action_url: "/student/documents",
      created_at: now,
      is_read: false,
    });
    await import("./cases.mjs")
      .then(({ notifyStudentChat }) => notifyStudentChat(
        student.id,
        `📄 Document needed: ${row.document_type}. Please upload it in the Documents section of your Fly Masters student portal${portalUrl ? ` (${portalUrl}/student/documents)` : ""}.`,
        `doc-setup:${row.id}:${student.id}`,
      ))
      .catch(() => null);
  }
}

router.get(["/api/document-setup", "/api/counselor/document-setup"], docAuth, async (req, res) => {
  try {
    let rows = await jsonTable("document_checklists");
    rows = [...rows, ...(await absorbMasterOnlyDocuments(rows))];
    const aliases = isCounselor(req) ? await resolveCounselorAliases(req.user.id) : new Set([String(req.user.id)]);
    const students = await studentsFor(req);
    const studentIds = new Set(studentIdPairs(students));
    const studentsById = indexStudents(students);
    const countryInfo = isAdmin(req)
      ? { countries: await knownCountries(), fromProfile: false }
      : await counselorCountries(req.user.id);
    const creators = await branchCreatorMap(req);
    const documents = rows
      .filter((row) => visibleTo(req, row, aliases, studentIds))
      .sort((a, b) => Number(a.display_order || 99) - Number(b.display_order || 99)
        || String(a.document_type || "").localeCompare(String(b.document_type || "")))
      .map((row) => ({ ...describe(row, studentsById), can_edit: canEdit(req, row, aliases, creators) }));
    res.json({
      documents,
      countries: countryInfo.countries,
      countries_from_profile: countryInfo.fromProfile,
      students,
      role: req.user.role,
      limitedAudience: audienceBranches(req) !== null,
    });
  } catch (error) { fail(res, error, 500); }
});

router.post(["/api/document-setup", "/api/counselor/document-setup"], docAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const documentType = String(body.document_type || "").trim().slice(0, 120);
    if (!documentType) throw new UserFacingError("Give the document a name.");

    const aliases = isCounselor(req) ? await resolveCounselorAliases(req.user.id) : new Set([String(req.user.id)]);
    const allowedCountries = isAdmin(req) ? await knownCountries() : (await counselorCountries(req.user.id)).countries;
    const allowedLower = new Set(allowedCountries.map((c) => c.toLowerCase()));

    // Countries
    let countries;
    if (body.all_countries || !asList(body.countries).length) {
      // Admin "All" really means every country. A counsellor's "All my
      // countries" means the ones on their profile. "All my students" in all countries has no country
      // limit: it stays with that counsellor's students, and must not wait for country documents.
      countries = isAdmin(req) || req.user.role === ROLES.BRANCH_HEAD || body.all_students === true ? ["All"] : allowedCountries;
    } else {
      countries = [...new Set(asList(body.countries).map(normalizeCountry))];
      const outside = countries.filter((c) => !allowedLower.has(c.toLowerCase()));
      if (outside.length && !isAdmin(req)) throw new UserFacingError(`You can only choose your own countries (not ${outside.join(", ")}).`);
    }

    // Students. The server decides who gets the document — never the country,
    // and never the form's default. Either name the students, or say
    // explicitly that it is for all students.
    const students = await studentsFor(req);
    const byId = indexStudents(students);
    const requested = [...new Set(asList(body.student_ids))];
    const allStudents = body.all_students === true;
    if (allStudents && requested.length) throw new UserFacingError("Choose either particular students or all students, not both.");
    if (!allStudents && !requested.length) throw new UserFacingError("Choose at least one student for this document (or choose all students).");
    const unknown = requested.filter((id) => !byId.has(id));
    if (unknown.length) throw new UserFacingError("Choose students from your own list.");
    const targeted = studentGroup(requested.map((id) => byId.get(id)));

    const now = new Date().toISOString();
    const formats = [...new Set(asList(body.allowed_file_types).map(normalizeFormat))];
    if (formats.some(ext => !supportedFormats.includes(ext))) {
      throw new UserFacingError("Choose file types from " + supportedFormats.join(", ") + ".");
    }
    const row = {
      id: `dc-${crypto.randomUUID()}`,
      document_type: documentType,
      description: String(body.description || "").slice(0, 2000),
      is_required: body.is_required !== false,
      is_active: true,
      staff_only: Boolean(body.staff_only),
      max_file_size_mb: Math.min(Math.max(Number(body.max_file_size_mb || 20), 1), 100),
      allowed_file_types: formats.length ? formats : defaultFormats,
      country: countries[0] || "All",
      countries,
      degree_type: "All",
      degree_types: ["All"],
      // A named student is stored by their portal user id (and lead id), so
      // the student portal's own id finds it.
      student_ids: studentIdPairs(targeted),
      ...(allStudents && {audience_branch_ids: audienceBranches(req)}),
      audience: allStudents ? "all" : "students",
      // "All my students" from a counsellor stays with that counsellor's students.
      counselor_scope_ids: isCounselor(req) && allStudents ? [...aliases] : [],
      display_order: Number(body.display_order || 99),
      created_by: String(req.user.id),
      branch_id: req.user.branch_id || req.scope?.branchId || null,
      created_by_role: isAdmin(req) ? "admin" : req.user.role,
      created_at: now,
      updated_at: now,
    };
    await withTransaction(async client => {
      await checkDocumentName(client, documentType, countries, {setup:true});
      await jsonUpsert("document_checklists", row, {client});
      const mapping = await client.query("SELECT master_id FROM document_setup_map WHERE setup_id=$1",[row.id]);
      if (!mapping.rows[0]?.master_id) throw new UserFacingError("Review document name, country scope and privacy before saving.");
      row.document_master_id = mapping.rows[0].master_id;
    });
    await audit(req, "document_setup.create", "document_checklists", row.id, { name: documentType, countries, students: targeted.length }).catch(() => null);

    // Named students hear about it straight away (bell + their chat, which
    // reaches WhatsApp). Broad "all students" documents just appear on the
    // Documents page — no blast.
    if (targeted.length) await notifyTargeted(row, targeted);
    res.json({ ok: true, document: describe(row, byId) });
  } catch (error) { fail(res, error); }
});

router.patch(["/api/document-setup/:id", "/api/counselor/document-setup/:id"], docAuth, async (req, res) => {
  try {
    const rows = await jsonTable("document_checklists");
    const found = rows.find((row) => String(row.id) === String(req.params.id));
    if (!found) throw Object.assign(new UserFacingError("Document not found."), { status: 404 });
    const aliases = isCounselor(req) ? await resolveCounselorAliases(req.user.id) : new Set([String(req.user.id)]);
    if (!canEdit(req, found, aliases, await branchCreatorMap(req))) {
      throw Object.assign(new UserFacingError("You cannot change this document outside your branch or permissions."), { status: 403 });
    }
    const patch = {};
    for (const field of ["is_active", "staff_only", "is_required"]) {
      if (field in (req.body || {})) patch[field] = Boolean(req.body[field]);
    }
    if ("description" in (req.body || {})) patch.description = String(req.body.description || "").slice(0, 2000);

    // Change who a student-specific document is for. Same rules as creating
    // it: only students this person manages; at least one must remain.
    // Students outside this person's list who are already on the row are kept
    // (an editor can't see or remove them). A document that was created for
    // everyone is not turned into a student-specific one here — add a new one.
    let added = [];
    const body = req.body || {};
    const hasStudentEdit = "student_ids" in body;
    const students = await studentsFor(req);
    const byId = indexStudents(students);
    if (hasStudentEdit) {
      if (!(asList(found.student_ids).length || isStudentAudience(found))) {
        throw new UserFacingError("This document is for all students. Add a new document to aim it at particular students.");
      }
      const requested = [...new Set(asList(body.student_ids))];
      if (!requested.length) throw new UserFacingError("Choose at least one student for this document.");
      const unknown = requested.filter((id) => !byId.has(id));
      if (unknown.length) throw new UserFacingError("Choose students from your own list.");
      const chosen = studentGroup(requested.map((id) => byId.get(id)));
      const previous = asList(found.student_ids);
      const kept = previous.filter((id) => !byId.has(id)); // not manageable by this person: untouched
      patch.student_ids = [...new Set([...kept, ...studentIdPairs(chosen)])];
      patch.audience = "students";
      const before = new Set(previous);
      added = chosen.filter((s) => !studentIdPairs([s]).some(id => before.has(id)));
    }
    if (unaskedLibraryItem(found) && patch.is_active === true) {
      patch.audience = "all";
    }
    if (patch.is_active === true && (found.is_active === false || unaskedLibraryItem(found))
        && !asList(found.student_ids).length && !isStudentAudience(found)) {
      patch.audience_branch_ids = audienceBranches(req);
    }
    const next = { ...found, ...patch, id: found.id, updated_at: new Date().toISOString() };
    await withTransaction(async client => {
      await jsonUpsert("document_checklists", next, { client, preserveBranch: true });
      if (req.user.role === ROLES.BRANCH_HEAD) {
        await auditOn(client, req, "document_setup.edit", "document_checklists", next.id, {
          creator: found.created_by, fields: Object.keys(patch), active_before: found.is_active, active_after: next.is_active,
        });
      }
    });
    if (hasStudentEdit) {
      await audit(req, "document_setup.students", "document_checklists", next.id, { name: next.document_type, added: added.length }).catch(() => null);
      if (added.length) await notifyTargeted(next, added);
    }
    res.json({ ok: true, document: describe(next, byId) });
  } catch (error) { fail(res, error); }
});

export default router;
