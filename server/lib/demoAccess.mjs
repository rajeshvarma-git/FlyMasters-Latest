// A demo for reviews: the real screens with made-up people, opened by one secret link and no password.
// Everything lives in its own "QA Demo" branch. A demo person can never reach a real person, a setting or an account.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { pool, withTransaction } from "./db.mjs";
import { UserFacingError } from "./UserFacingError.mjs";
import { AsyncLocalStorage } from "node:async_hooks";
import { createAccount } from "./accountWrites.mjs";
import { hashPassword } from "./password.mjs";

export const DEMO_CODE = "QADEMO";
export const STUDENT_PREFIX = "demo_";
const PHONE = "+999";          // No country uses +999, so a message to it cannot reach anybody.
const STATE = "demo:access";
/** Who can be opened. `colleague` and the second counselor exist so that transfers can be shown. */
export const PEOPLE = [
  { key: "lead", role: "student", first: "Nila", last: "Demo", says: "New person, not joined yet" },
  { key: "student", role: "student", first: "Asha", last: "Demo", says: "Student with a counselor" },
  { key: "telecaller", role: "telecaller", first: "Tara", last: "Demo", says: "Telecaller" },
  { key: "counselor", role: "counselor", first: "Kiran", last: "Demo", says: "Counselor" },
  { key: "branch_head", role: "branch_head", first: "Hari", last: "Demo", says: "Branch Head" },
  { key: "telecaller2", role: "telecaller", first: "Ravi", last: "Demo", says: "Second telecaller, to show a transfer" },
  { key: "counselor2", role: "counselor", first: "Meena", last: "Demo", says: "Second counselor, to show a transfer" },
];
const hash = (value) => createHash("sha256").update(String(value)).digest("hex");

let cached = { at: 0, state: null };
export async function demoState(fresh = false) {
  if (!fresh && Date.now() - cached.at < 5000) return cached.state;
  const row = (await pool.query("SELECT data FROM app_records WHERE table_name='demo_access' AND id=$1", [STATE])).rows[0]?.data;
  cached = { at: Date.now(), state: row || null };
  return cached.state;
}
export const demoOpen = (state, now = Date.now()) => Boolean(state?.on && new Date(state.expires_at).getTime() > now);
export function keyFits(state, key) {
  const a = Buffer.from(hash(key)), b = Buffer.from(String(state?.hash || ""));
  return demoOpen(state) && a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- what a demo person may do
const demo = new AsyncLocalStorage();
export const inDemo = () => demo.getStore() === true;
export const isDemoContact = (to) => String(to || "").replace(/^\+/, "").startsWith("999") || /@demo\.example\.test$/i.test(String(to || ""));

/** Saving is allowed only on these addresses. Everything else answers "switched off in the demo". */
const MAY_SAVE = [
  /^\/__(local_db|storage|session)$/,
  /^\/api\/auth\/(refresh|signout)$/,
  /^\/api\/case\/me\/(applications|call-time|messages|notifications|preferences|profile|shortlists|something-else)(\/|$)/,
  /^\/api\/case\/lead\/[^/]+\/(academics|messages)(\/|$)/,
  /^\/api\/telecaller\/(conversations|leads|messages|next-call|notifications|me)(\/|$)/,
  /^\/api\/counselor\/(applications|attendance|conversations|documents|leads|leave|messages|notifications|shortlists|students)(\/|$)/,
  /^\/api\/alerts\/([^/]+\/(read|snooze)|read-all)$/,
  /^\/api\/notifications\/read$/,
  /^\/api\/transfers(\/|$)/,
  /^\/api\/leads(\/import|\/bulk-assign|\/bulk-assign-telecaller|\/[^/]+|\/[^/]+\/(contact|convert|reopen))?$/,
  /^\/api\/(documents|applications|student-checklist-items)\/[^/]+$/,
  /^\/api\/students\/[^/]+\/checklists$/,
  /^\/api\/document-setup\/students\/[^/]+\//,
];
export const maySave = (path, body) => MAY_SAVE.some((rule) => rule.test(path)) || (path === "/__auth" && body?.action === "signout");

const fakePhone = (value) => PHONE + String(parseInt(hash(value).slice(0, 12), 16) % 1e9).padStart(9, "0");
/** Any phone or email typed in the demo is replaced, so a real contact is never stored and never written to. */
export function cleanContacts(value, key = "") {
  if (Array.isArray(value)) return value.map((item) => cleanContacts(item, key));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, cleanContacts(item, name)]));
  if (typeof value !== "string" || !value.trim() || isDemoContact(value)) return value;
  if (/phone|mobile|whatsapp_number|whatsappnumber/i.test(key) && /\d{6}/.test(value.replace(/[ ()+-]/g, ""))) return fakePhone(value);
  if (/email/i.test(key) && value.includes("@")) return `${hash(value).slice(0, 10)}@demo.example.test`;
  return value;
}

/** Before every route. Real people pass untouched. */
export async function demoGate(req, res, next) {
  const token = String(req.headers.authorization || "").trim().split(/\s+/).pop();
  if (!token) return next();
  try {
    const student = token.startsWith(STUDENT_PREFIX);
    const id = student ? "" : jwt.decode(token)?.id;
    if (!student && !id) return next();
    const state = await demoState();
    if (!student && !Object.values(state?.people || {}).includes(String(id))) return next();
    const path = req.path.replace(/\/+$/, "") || "/";
    if (!demoOpen(state)) return res.status(401).json({ error: "This demo is over. Ask for a new link.", code: "DEMO_OVER" });
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (!maySave(path, req.body)) return res.status(403).json({ error: "This is switched off in the demo.", code: "DEMO" });
      if (req.body && typeof req.body === "object") req.body = cleanContacts(req.body);
    }
    return demo.run(true, next);
  } catch (error) { return next(error); }
}

// ---------------------------------------------------------------- the made-up people and their work
const ago = (days, hours = 0) => new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();
const day = (plus) => new Date(Date.now() + 330 * 60000 + plus * 86400000).toISOString().slice(0, 10);

/** Empties the demo branch. It only ever holds made-up records. */
async function clear(db, branch, people) {
  const ids = (await db.query("SELECT id, data->>'user_id' AS user_id FROM app_records WHERE table_name='student_leads' AND branch_id=$1", [branch])).rows;
  const keys = [...new Set([...ids.flatMap((row) => [row.id, row.user_id]), ...people].filter(Boolean).map(String))];
  await db.query("DELETE FROM app_storage WHERE path IN (SELECT data->>'file_path' FROM app_records WHERE table_name='documents' AND data->>'user_id'=ANY($1))", [keys]);
  await db.query(`DELETE FROM app_records WHERE table_name='case_messages' AND data->>'conversation_id' IN
    (SELECT id FROM app_records WHERE table_name='case_conversations' AND (data->>'lead_id'=ANY($1) OR data->>'student_user_id'=ANY($1)))`, [keys]);
  await db.query(`DELETE FROM app_records WHERE table_name NOT IN ('student_leads','demo_access','profiles') AND (branch_id=$2 OR data->>'user_id'=ANY($1) OR data->>'lead_id'=ANY($1) OR data->>'student_id'=ANY($1) OR data->>'student_user_id'=ANY($1))`, [keys, branch]);
  await db.query("DELETE FROM student_checklists WHERE student_id=ANY($1)", [keys]);
  await db.query("DELETE FROM alert_queue WHERE user_id::text=ANY($1)", [people]);
  await db.query("DELETE FROM app_records WHERE table_name IN ('profiles') AND data->>'user_id'=ANY($1)", [people]);
  await db.query("DELETE FROM app_records WHERE table_name='student_leads' AND branch_id=$1", [branch]);
}

async function seed(db, branch, who) {
  const add = (table, data, created = ago(0)) => db.query("INSERT INTO app_records(id,table_name,data,branch_id,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$5)",
    [data.id, table, { created_at: created, updated_at: created, ...data }, branch, created]);
  const id = (name) => `demo-${name}-${randomUUID().slice(0, 8)}`;
  const contact = (name) => ({ phone: fakePhone(name), whatsapp_number: fakePhone(name), email: `${name}@demo.example.test` });
  for (const person of PEOPLE) await add("profiles", { id: id("profile"), user_id: who[person.key], first_name: person.first, last_name: person.last, ...contact(person.key),
    ...(person.role === "student" && { whatsapp_verified: true, whatsapp_verified_number: fakePhone(person.key), whatsapp_verified_at: ago(20), student_self_signup: true,
      target_degree: "Masters", degree_level: "Masters", highest_qualification: "Bachelors", bachelors_score: "7.8 CGPA", preferred_intake: "September 2027", study_budget: "25 lakh rupees",
      course_preferences: "Computer Science", ...(person.key === "student" ? { interested_countries: ["Canada", "UK"], english_test: "IELTS 7" } : { interested_countries: ["Germany"] }) }) }, ago(20));

  const lead = async (first, extra, created) => {
    const row = { id: id("lead"), first_name: first, last_name: "Demo", ...contact(first.toLowerCase()), entity_type: "lead", lead_status: "warm", lead_source: "website", status: "assigned",
      assigned_telecaller_id: who.telecaller, branch_source: "staff", branch_confirmed_at: ago(3), ...extra };
    await add("student_leads", row, created);
    return row;
  };
  const wants = (country, subject, qualification = "Bachelors", score = "72%") => ({ preferred_countries: [country], field_of_interest: subject, current_qualification: qualification, academic_score: score });
  // Calls to make: one of every kind the telecaller meets in a day.
  await lead("Arjun", { ...wants("USA", "Data Science"), lead_status: "hot" }, ago(0, 3));
  await lead("Divya", { ...wants("UK", "Nursing"), last_call_outcome: "call_back", last_contact_date: ago(1), last_note: "Please call after college, at four", next_follow_up_date: day(0), next_follow_up_time: "16:00" }, ago(4));
  await lead("Farhan", { ...wants("Ireland", "Business"), last_call_outcome: "no_answer", last_contact_date: ago(2), next_follow_up_date: day(-1) }, ago(5));
  await lead("Grace", { ...wants("Canada", "Public Health", "Bachelors", "81%"), lead_status: "hot", last_call_outcome: "connected", last_contact_date: ago(1), last_note: "Father wants to know the fees", next_follow_up_date: day(2) }, ago(6));
  await lead("Imran", { first_name: "Imran", email: "", lead_source: "whatsapp", lead_status: "cold" }, ago(1));
  await lead("Jaya", { ...wants("Australia", "Accounting"), last_call_outcome: "not_interested", closed_reason: "not_interested", closed_at: ago(3), last_contact_date: ago(3) }, ago(9));
  await lead("Lokesh", { ...wants("Germany", "Mechanical Engineering"), assigned_telecaller_id: who.telecaller2, last_call_outcome: "connected", last_contact_date: ago(1), next_follow_up_date: day(1) }, ago(7));
  await lead("Nobody", { first_name: "Priti", ...wants("France", "Fashion"), assigned_telecaller_id: null, status: "new" }, ago(0, 5));
  const nila = await lead("Nila", { ...contact("lead"), ...wants("Germany", "Computer Science", "Bachelors", "7.8 CGPA"), user_id: who.lead, lead_source: "student_site", whatsapp_verified: true, lead_status: "hot",
    last_call_outcome: "connected", last_contact_date: ago(2), last_note: "Wants a low fee, parents agree", next_follow_up_date: day(1), next_follow_up_time: "11:00" }, ago(5));

  const student = (first, extra, created) => lead(first, { entity_type: "student", lead_status: "converted", lead_stage: "converted", conversion_date: ago(10), assigned_telecaller_id: null,
    assigned_counselor_id: who.counselor, converted_by_telecaller_id: who.telecaller, ...extra }, created);
  const asha = await student("Asha", { ...contact("student"), ...wants("Canada", "Computer Science", "Bachelors", "7.8 CGPA"), preferred_countries: ["Canada", "UK"], user_id: who.student, lead_source: "student_site", whatsapp_verified: true }, ago(20));
  await student("Omkar", { ...wants("UK", "Finance"), user_id: randomUUID() }, ago(25));
  await student("Sneha", { ...wants("USA", "Biology"), user_id: randomUUID(), assigned_counselor_id: who.counselor2 }, ago(30));

  const talk = async (person, user, rows) => {
    const chat = `case-${user}`;
    await add("case_conversations", { id: chat, student_user_id: user, lead_id: person.id, intake_complete: true, intake_confirmed_signature: "demo", intake_shown_signature: "demo", last_message_at: ago(0, rows.at(-1)[2]) }, ago(6));
    for (const [role, text, hours] of rows) await add("case_messages", { id: id("message"), conversation_id: chat, sender_role: role, sender_id: role === "student" ? user : role === "counselor" ? who.counselor : who.telecaller, sender_name: role === "student" ? person.first_name : role === "counselor" ? "Kiran Demo" : "Tara Demo", body: text, kind: "text", channel: "app", sent_at: ago(0, hours) }, ago(0, hours));
  };
  await talk(nila, who.lead, [["telecaller", "Hello Nila, I am Tara. Which city in Germany do you like?", 30], ["student", "Munich or Berlin. Is there a low fee university?", 20]]);
  await talk(asha, who.student, [["counselor", "Hi Asha, I am Kiran. Please send your 12th mark sheet again, the photo is not clear.", 28], ["student", "Okay, I will send it today.", 26], ["counselor", "Thank you. I also added two courses to your list.", 25]]);

  const page = "data:application/pdf;base64," + Buffer.from(samplePdf()).toString("base64");
  const file = async (user, type, status, note = "") => {
    const row = { id: id("doc"), user_id: user, document_type: type, status, file_name: `${type}.pdf`, file_path: `${user}/${type.replace(/\W+/g, "_")}.pdf`, admin_comments: note,
      ...(status === "approved" && { reviewed_by: who.counselor, reviewed_at: ago(3), reviewed_via: "counselor" }) };
    await db.query("INSERT INTO app_storage(path,data_url) VALUES($1,$2) ON CONFLICT (path) DO UPDATE SET data_url=excluded.data_url", [row.file_path, page]);
    await add("documents", row, ago(4));
  };
  for (const [name, needed] of [["10th mark sheet", true], ["12th mark sheet", true], ["Statement of purpose", true], ["Passport", true], ["Recommendation letter", false]])
    await add("document_requests", { id: id("ask"), status: "pending", countries: [], student_id: who.student, lead_id: asha.id, is_mandatory: needed, document_type: name, requested_by: who.counselor, max_file_size_mb: 20, allowed_file_types: ["pdf", "jpg", "png"], description: "A clear photo or PDF." }, ago(8));
  await file(who.student, "10th mark sheet", "approved");
  await file(who.student, "12th mark sheet", "rejected", "The photo is blurred, please send it again");
  await file(who.student, "Statement of purpose", "pending");
  await file(who.lead, "12th mark sheet", "pending");

  const courses = (await db.query(`SELECT DISTINCT ON (u.id) u.id, u.name, u.city, u.country, p.name AS course FROM catalog_universities u JOIN catalog_programs p ON p.university_id=u.id AND p.active
    WHERE u.active AND u.country ILIKE 'canada' AND p.name ILIKE '%comput%' ORDER BY u.id, p.name LIMIT 3`)).rows;
  for (const [index, course] of courses.entries()) await add("university_shortlists", { id: randomUUID(), status: "recommended", student_id: who.student, lead_id: asha.id, counselor_id: who.counselor, source_counselor_id: who.counselor,
    university_id: course.id, university_name: course.name, course_name: course.course, location: [course.city, course.country].filter(Boolean).join(", "), priority_level: "medium", student_consent: index === 0, student_consent_date: index === 0 ? ago(1) : null, counselor_notes: index ? "Low fee, good for jobs" : "" }, ago(2));
}
/** One small page that says it is a sample. */
function samplePdf() {
  const text = "BT /F1 20 Tf 60 760 Td (DEMO DOCUMENT. Not a real person.) Tj ET";
  const parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${text.length}>>stream\n${text}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let out = "%PDF-1.4\n"; const at = [];
  parts.forEach((part, index) => { at.push(out.length); out += `${index + 1} 0 obj${part}endobj\n`; });
  const start = out.length;
  return `${out}xref\n0 6\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
}

const endSessions = async (db, ids) => {
  await db.query("DELETE FROM auth_sessions WHERE user_id::text=ANY($1)", [ids]);
  await db.query("UPDATE auth_refresh_tokens SET revoked_at=now(), revoked_reason='demo closed' WHERE user_id::text=ANY($1) AND revoked_at IS NULL", [ids]);
};

/** A new link. The old one stops, and the made-up data starts from the beginning. */
export async function openDemo(by, days) {
  const length = Number(days);
  if (![1, 3, 7, 14, 30].includes(length)) throw new UserFacingError("Choose 1, 3, 7, 14 or 30 days.");
  const key = randomBytes(24).toString("base64url"), expires_at = new Date(Date.now() + length * 86400000).toISOString();
  const old = (await demoState(true))?.people || {};
  const branch = (await pool.query("SELECT id FROM branches WHERE code=$1", [DEMO_CODE])).rows[0]?.id
    || (await pool.query("INSERT INTO branches(name,code,is_active) VALUES('QA Demo',$1,true) RETURNING id", [DEMO_CODE])).rows[0].id;
  const people = {};
  for (const person of PEOPLE) {
    if (old[person.key]) { people[person.key] = old[person.key]; continue; }
    const email = `${person.key}@demo.example.test`;
    const found = (await pool.query("SELECT id::text AS id FROM auth_users WHERE lower(email)=$1", [email])).rows[0]?.id;
    people[person.key] = found || (await createAccount(pool, { id: randomUUID(), email, passwordHash: hashPassword(randomBytes(32).toString("hex")), role: person.role,
      branchIds: person.role === "student" ? [] : [branch], metadata: { first_name: person.first, last_name: person.last } })).id;
  }
  const ids = Object.values(people);
  await withTransaction(async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('demo-access'))");
    await endSessions(db, ids);
    await db.query("UPDATE user_roles SET is_active=true WHERE user_id::text=ANY($1)", [ids]);
    await clear(db, branch, ids);
    await seed(db, branch, people);
    await db.query(`INSERT INTO app_records(id,table_name,data) VALUES($1,'demo_access',$2) ON CONFLICT (id) DO UPDATE SET data=excluded.data, updated_at=now()`,
      [STATE, { on: true, hash: hash(key), expires_at, people, branch, opened_by: String(by), opened_at: new Date().toISOString() }]);
  });
  cached.at = 0;
  return { key, expires_at };
}
/** Ends the demo at once, for everybody who has it open, and takes its people out of the lists and totals. */
export async function closeDemo() {
  const state = await demoState(true);
  if (!state) return;
  const ids = Object.values(state.people || {});
  await withTransaction(async (db) => {
    await endSessions(db, ids);
    await db.query("UPDATE user_roles SET is_active=false WHERE user_id::text=ANY($1)", [ids]);
    await clear(db, state.branch, ids);
    await db.query("UPDATE app_records SET data=data||'{\"on\":false,\"hash\":\"\"}', updated_at=now() WHERE id=$1 AND table_name='demo_access'", [STATE]);
  });
  cached.at = 0;
}
