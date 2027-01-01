// What a telecaller sees about a lead: documents, what the person did since the last call, and how far they are.
// Read only. Nobody reviews a document here.
import { pool, jsonTable } from "./db.mjs";
import { requirements } from "./studentRequirements.mjs";
import { staffOnlyDocumentTypes, studentForTargeting } from "./documentTargeting.mjs";
import { readRankedChoices } from "./studentRanking.mjs";
import { mayOpen } from "../../src/shared/leadAdvice.mjs";

const key = (value) => String(value || "").trim().toLowerCase();
const iso = (value) => (value ? new Date(value).toISOString() : null);
const STATE = { approved: "good", accepted: "good", rejected: "problem", resubmit: "problem", uploaded: "waiting", under_review: "waiting", pending: "missing", requested: "missing" };
const hiddenTypes = (setup, lead) => staffOnlyDocumentTypes(setup, studentForTargeting(lead));

/** Every document this person sent, and the ones we still expect. Names and states, never the file. */
export async function leadDocuments(lead, db = pool) {
  const [{ lists, records }, setup] = await Promise.all([requirements(db, lead), jsonTable("document_checklists")]);
  const hidden = hiddenTypes(setup, lead);
  const out = new Map();
  const files = records.filter((row) => row.table_name === "documents" && !row.data.archived && row.data.file_path
    && !hidden.has(key(row.data.document_type)) && (!row.data.lead_id || String(row.data.lead_id) === String(lead.id)))
    .sort((a, b) => b.created_at - a.created_at);
  for (const row of files) {
    const name = key(row.data.document_type);
    if (!name || out.has(name)) continue;
    const state = STATE[row.data.status] || "waiting";
    out.set(name, { id: row.id, name: row.data.document_type, state, note: state === "problem" ? String(row.data.admin_comments || "").trim() : "",
      at: iso(row.data.uploaded_at || row.created_at), canOpen: mayOpen(row.data.document_type), fileName: row.data.file_name || "document" });
  }
  for (const item of lists.flatMap((list) => list.items)) {
    if (item.status_code !== "not_required" && !item.restricted_visible && !out.has(key(item.name)) && (item.requirement === "mandatory" || item.request_id))
      out.set(key(item.name), { id: null, name: item.name, state: "missing", note: "", at: null, canOpen: false, fileName: "" });
  }
  const order = { problem: 0, waiting: 1, good: 2, missing: 3 };
  return [...out.values()].sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
}

export async function leadProfile(lead, db = pool) {
  const [documents, choices, talk] = await Promise.all([
    leadDocuments(lead, db), readRankedChoices(db, lead.user_id),
    db.query(`SELECT count(*) FILTER (WHERE kind='message' AND actor_role='student')::int AS replies,
      count(*) FILTER (WHERE kind='call' AND detail->>'outcome'='connected')::int AS connected FROM lead_activity WHERE lead_id=$1`, [String(lead.id)]),
  ]);
  // One new note must not make an older one ("Father decides") disappear from the advice.
  const notes = (await db.query(`SELECT string_agg(text, '. ') AS notes FROM (SELECT coalesce(detail->>'text',detail->>'notes',detail->>'note') AS text
    FROM lead_activity WHERE lead_id=$1 AND kind IN ('call','note') ORDER BY occurred_at DESC LIMIT 5) n`, [String(lead.id)])).rows[0].notes;
  return { documents, choices, ...talk.rows[0], notes: [lead.last_note, notes].filter(Boolean).join(". ") };
}

/** For the list: what each person did last, unread messages and a document problem. One query for each kind, for all leads together. */
export async function leadSteps(leads, db = pool) {
  const steps = new Map();
  if (!leads.length) return steps;
  const owner = new Map();
  for (const lead of leads) {
    steps.set(String(lead.id), { step: "", step_at: null, unread: 0, document_problem: false });
    for (const id of [lead.user_id, lead.id]) if (id) owner.set(String(id), lead);
  }
  const ids = [...owner.keys()];
  const [docs, saved, chats, setup] = await Promise.all([
    db.query(`SELECT data->>'user_id' AS person, data->>'document_type' AS type, data->>'status' AS status, coalesce(nullif(data->>'uploaded_at','')::timestamptz,created_at) AS at
      FROM app_records WHERE table_name='documents' AND data->>'user_id'=ANY($1::text[]) AND data->>'archived' IS DISTINCT FROM 'true' AND length(data->>'file_path')>0`, [ids]),
    db.query(`SELECT data->>'user_id' AS person, count(*)::int AS n, max(created_at) AS at FROM app_records
      WHERE table_name='user_favorites' AND data->>'user_id'=ANY($1::text[]) GROUP BY 1`, [ids]),
    db.query(`SELECT c.data->>'lead_id' AS lead, c.data->>'student_user_id' AS person, count(*)::int AS n, max(activity_time(m.data->>'sent_at',m.created_at)) AS at
      FROM app_records c JOIN app_records m ON m.table_name='case_messages' AND m.data->>'conversation_id'=c.id AND m.data->>'sender_role'='student'
        AND coalesce(m.data->>'kind','text') NOT IN ('otp','internal','staff_note')
        AND activity_time(m.data->>'sent_at',m.created_at) > coalesce(nullif(c.data->>'staff_last_read_at','')::timestamptz,'-infinity')
      WHERE c.table_name='case_conversations' AND c.data->>'merged_into' IS NULL AND (c.data->>'lead_id'=ANY($1::text[]) OR c.data->>'student_user_id'=ANY($1::text[]))
      GROUP BY 1,2`, [ids]),
    jsonTable("document_checklists"),
  ]);
  const staffOnly = setup.some((row) => row?.staff_only);
  const hidden = new Map();
  const note = (lead, step, at) => {
    const now = steps.get(String(lead.id));
    if (!now.step_at || new Date(at) > new Date(now.step_at)) Object.assign(now, { step, step_at: iso(at) });
  };
  for (const row of docs.rows) {
    const lead = owner.get(row.person);
    if (staffOnly) {
      if (!hidden.has(lead)) hidden.set(lead, hiddenTypes(setup, lead));
      if (hidden.get(lead).has(key(row.type))) continue;
    }
    if (row.status === "rejected") steps.get(String(lead.id)).document_problem = true;
    note(lead, `Uploaded ${row.type || "a document"}`, row.at);
  }
  for (const row of saved.rows) note(owner.get(row.person), `Saved ${row.n} ${row.n === 1 ? "university" : "universities"}`, row.at);
  for (const row of chats.rows) {
    const lead = owner.get(row.lead) || owner.get(row.person);
    if (!lead) continue;
    steps.get(String(lead.id)).unread += row.n;
    note(lead, "New message", row.at);
  }
  return steps;
}
