import { documentSummary } from "../../src/shared/documentSummary.mjs";
import { uploadDecision } from "./documentUploadAuthorization.mjs";
import { documentAppliesToStudent, documentCountries, normalizeCountry, staffOnlyDocumentTypes, studentForTargeting } from "./documentTargeting.mjs";

const key = value => String(value || "").trim().toLowerCase();
const done = item => ["accepted","not_required"].includes(item.status_code);

// A single projection for both staff surfaces, the student and the submission transaction.
// Keep all source links, but count a matching requirement just once per destination.
export async function requirements(db, lead, lock = false) {
  const target = studentForTargeting(lead);
  const ids = target.ids.map(String);
  if (lock) await db.query(`SELECT i.id FROM student_checklists c JOIN student_checklist_items i
    ON i.student_checklist_id=c.id WHERE c.student_id=$1 AND c.is_active ORDER BY i.id FOR SHARE OF i`,[lead.id]);
  const [pinned, setup, records] = await Promise.all([
    db.query(`SELECT c.id AS list_id,c.country,c.family_id,c.activated_at,t.name AS title,t.version,
       t.status AS template_status,t.course_level,t.intake,i.*
      FROM student_checklists c JOIN checklist_templates t ON t.id=c.template_id
      JOIN pinned_checklist_items i ON i.student_checklist_id=c.id
      WHERE c.student_id=$1 AND c.is_active ORDER BY c.activated_at,i.id` +
      (lock ? " FOR SHARE OF c" : ""), [lead.id]),
    db.query(`SELECT r.id,r.data,r.branch_id,m.master_id,m.conflict FROM app_records r
      LEFT JOIN document_setup_map m ON m.setup_id=r.id WHERE r.table_name='document_checklists'`),
    db.query(`SELECT r.id,r.table_name,r.data,r.created_at,
      EXISTS(SELECT 1 FROM app_storage a WHERE a.path=r.data->>'file_path' AND length(a.data_url)>0) AS stored
      FROM app_records r WHERE (r.table_name='documents' AND r.data->>'user_id'=ANY($1))
        OR (r.table_name IN ('student_country_document_approvals','document_requests','student_document_upload_authorizations') AND
          (r.data->>'student_id'=ANY($1) OR r.data->>'lead_id'=ANY($1)))
      ORDER BY r.updated_at DESC`, [ids]),
  ]);
  const types = setup.rows.map(r=>({...r.data,branch_id:r.branch_id,id:r.id,master:r.master_id,conflict:r.conflict}));
  const hidden = staffOnlyDocumentTypes(types,target);
  const enabled = records.rows.some(r=>r.table_name==="student_country_document_approvals" && r.data.enabled);
  const authorization = records.rows.find(r=>r.table_name==="student_document_upload_authorizations")?.data;
  const requests = records.rows.filter(r=>r.table_name==="document_requests").map(r=>r.data);
  const groups = new Map();
  const group = country => {
    const label = normalizeCountry(country || "All");
    if (!groups.has(key(label))) groups.set(key(label),{id:"extras-"+label,country:label,name:label+" documents",version:null,items:[]});
    return groups.get(key(label));
  };
  function add(list,item) {
    item.upload_allowed = uploadDecision({authorization,ids,requests,checklistItems:types,documentType:item.name,student:target}).allowed;
    if (hidden.has(key(item.name)) || item.restricted_visible || !key(item.name)) return;
    const existing = list.items.find(x => key(x.name)===key(item.name));
    if (!existing) { list.items.push(item); return; }
    if (item.requirement==="mandatory") existing.requirement="mandatory";
    if (item.request_id) {
      existing.request_id=item.request_id;
      existing.due_date=item.due_date;
      if (!done(existing) && item.status_code==='accepted' && item.counselor_evidence) {
        existing.document_record_id=item.document_record_id;
        existing.status_code='accepted';
        existing.rejection_reason='';
      }
    }
    if (item.named) existing.named=true;
    existing.sources.push(...item.sources);
  }
  for (const row of pinned.rows) {
    const list = group(row.country);
    if (!list.version) Object.assign(list,{id:row.list_id, family_id:row.family_id, activated_at:row.activated_at,
      name:row.title, version:row.version, template_status:row.template_status,course_level:row.course_level,intake:row.intake});
    const {id,document_master_id,requirement,next_step_note,rejection_reason,document_record_id,expires_on,satisfied_by_item_id} = row;
    const {name,description,accepted_formats,max_size_mb,sample_instructions,requires_expiry,restricted_visible,code}=row.pinned;
    add(list,{name,description,accepted_formats,max_size_mb,sample_instructions,requires_expiry,restricted_visible,code,id,document_master_id,requirement,next_step_note,rejection_reason,document_record_id,expires_on,
      satisfied_by_item_id:done({status_code:row.verified_status}) ? satisfied_by_item_id : null,
      status_code:row.verified_status,sources:[id]});
  }
  const destinations = [...new Set([...target.countries.map(normalizeCountry), ...Array.from(groups.values(),g=>g.country)])];
  const extra = (row,request) => {
    const countries = documentCountries(row);
    const named = Boolean(row.student_ids?.length);
    if (!request && !named && countries.length && !enabled) return;
    const scopes = countries.length ? countries.map(normalizeCountry).filter(c=>named || destinations.some(d=>key(c)===key(d))) : destinations;
    if (countries.length && !scopes.length) return;
    for (const country of scopes.length ? scopes : ["All"]) {
      const list = group(country);
      const files = records.rows.filter(r=>r.table_name==="documents" && !r.data.archived &&
        key(r.data.document_type)===key(row.document_type) && (!r.data.lead_id || String(r.data.lead_id)===String(lead.id)));
      const file = (request && files.find(r=>r.data.request_id===row.id)) || files[0];
      const approved = file?.stored && file.data.status==="approved" && file.data.reviewed_by && file.data.reviewed_at && ["counselor","admin"].includes(file.data.reviewed_via);
      const mandatory = request && Array.isArray(row.mandatory_countries)
        ? row.mandatory_countries.some(c=>key(c)==="all" || key(normalizeCountry(c))===key(country))
        : (request ? row.is_mandatory : row.is_required)!==false;
      add(list,{id:"extra-"+row.id, extra:true, counselor_evidence:!!approved && file.data.reviewed_via==="counselor", sources:[row.id], name:row.document_type,document_master_id:row.master,
        description:row.description || "",accepted_formats:row.allowed_file_types || ["pdf","jpg","png"],
        max_size_mb:row.max_file_size_mb || 20, named, request_id:request ? row.id : null, due_date:request ? row.due_date ?? null : null,
        requirement:mandatory ? "mandatory" : "optional",
        document_record_id:file?.id, status_code:approved ? "accepted" : file?.data.status==="rejected" ? "resubmit" : file ? "uploaded" : "pending",
        rejection_reason:file?.data.status==="rejected" ? file.data.admin_comments : ""});
    }
  };
  // Built-in catalogue examples have no audience. They are choices in the
  // builder, not twelve unsolicited requirements on every activated list.
  for (const row of types) {
    if (!row.conflict && documentAppliesToStudent(row,target)) extra(row,false);
  }
  for (const row of records.rows) if (row.table_name==="document_requests" && !row.data.staff_only &&
    !["cancelled","canceled","closed"].includes(key(row.data.status))) extra({...row.data,id:row.id},true);
  const lists = [...groups.values()].filter(g=>g.version || g.items.length);
  for (const list of lists) {
    list.items.sort((a,b)=>a.name.localeCompare(b.name));
    const required = list.items.filter(i=>i.requirement==="mandatory");
    list.required = required.length;
    list.done = required.filter(done).length;
    list.progress = list.required ? Math.round(100*list.done/list.required) : 0;
  }
  return { lists,enabled,records:records.rows };
}

export async function staffRequirements(db,student) {
  const {lists,enabled,records} = await requirements(db,student);
  const items = documentSummary(lists.flatMap(list=>list.items.map(item=>{
    const file = records.find(r=>r.id===item.document_record_id);
    const request = records.find(r=>r.id===item.request_id);
    return {country:list.country,document_type:item.name,description:item.description,is_required:item.requirement==="mandatory",
      allowed_file_types:item.accepted_formats,max_file_size_mb:item.max_size_mb,
      status:done(item)?"approved":item.status_code==="resubmit"?"rejected":item.document_record_id?"uploaded":"requested",
      waived:item.status_code==="not_required" && !item.satisfied_by_item_id,
      document_id:item.document_record_id,file_name:file?.data.file_name,admin_comments:file?.data.admin_comments,
      uploaded_at:file?.created_at,request_id:item.request_id,request_sent:Boolean(request),due_date:item.due_date,request_sent_at:request?.created_at};
  })));
  const required = items.filter(i=>i.is_required);
  const required_total=required.length, required_approved=required.filter(i=>i.status==="approved").length;
  return {student_id:student.user_id||student.id,country_documents_enabled:enabled,items,required_total,required_approved,
    countries:lists.map(l=>l.country),degree:studentForTargeting(student).degree,
    country_progress:lists.map(l=>l.country+" "+l.progress+"%").join(" · "),
    complete:required_total>0 && required_total===required_approved,
    awaiting_review:items.filter(i=>i.status==="uploaded").length,not_uploaded:items.filter(i=>i.status==="requested").length};
}
