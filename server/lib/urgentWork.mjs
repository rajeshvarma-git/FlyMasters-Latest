// The top of the Dashboard: what to do now, today, and this week. Only work of the reader's own branches.
import { pool } from "./db.mjs";
import { conversionDetails } from "../../src/shared/conversion.mjs";
import { reportReason } from "../../src/shared/reportReasons.mjs";
import { readableReports } from "./studentReports.mjs";
import { clockState } from "./reminderClock.mjs";

const SHOWN = 5;
const nameOf = (data) => [data?.first_name, data?.last_name].filter(Boolean).join(" ").trim() || data?.full_name || data?.name || "No name";
export const LEVELS = ["now", "today", "week"];

/** One line of the list. `people` are all who wait, oldest first; only the first few are sent. */
const line = (level, key, title, people, link, action) => {
  const rows = people.slice().sort((a, b) => String(a.since).localeCompare(String(b.since)));
  return rows.length ? { level, key, title, count: rows.length, since: rows[0].since, link, action, people: rows.slice(0, SHOWN) } : null;
};

const BASE = `WITH leads AS (
  SELECT id, branch_id, data, created_at,
    coalesce(data->>'entity_type','lead')='student' OR coalesce(data->>'lead_status','')='converted' AS student,
    data->>'closed_at' IS NOT NULL AND (coalesce(data->>'next_follow_up_date','')='' OR left(data->>'next_follow_up_date',10)>$3) AS closed,
    coalesce(nullif(data->>'assigned_telecaller_at','')::timestamptz,created_at) AS given_at,
    nullif(data->>'last_contact_date','')::timestamptz AS called_at
  FROM app_records WHERE table_name='student_leads' AND coalesce(data->>'merged_into','')='' AND ($1 OR branch_id=ANY($2::uuid[])))`;

export async function urgentWork(user, scope, { db = pool, now = new Date() } = {}) {
  const india = new Date(now.getTime() + 330 * 60000).toISOString();
  const args = [Boolean(scope.allBranches), scope.branchIds || [], india.slice(0, 10)];
  const ask = async (sql, extra = []) => (await db.query(BASE + sql, [...args, ...extra])).rows;
  const person = (row, link) => ({ id: row.id, name: nameOf(row.data), since: new Date(row.since).toISOString(), link: link || `/leads/${row.id}` });
  const studentLink = (row) => `/students/${row.id}`;
  const boss = user.role === "super_admin";

  const [uncalled, missed, waiting, offers, alone, docs, quiet, called] = await Promise.all([
    ask(` SELECT id, data, given_at AS since FROM leads WHERE NOT student AND NOT closed AND coalesce(data->>'assigned_telecaller_id','')<>''
      AND given_at<=now()-interval '2 hours' AND coalesce(called_at,'-infinity')<given_at`),
    ask(` , due AS (SELECT *, (left(data->>'next_follow_up_date',10)||' '||(data->>'next_follow_up_time'))::timestamp AT TIME ZONE 'Asia/Kolkata' AS since
        FROM leads WHERE NOT student AND coalesce(data->>'next_follow_up_time','')<>'' AND coalesce(data->>'next_follow_up_date','')<>'')
      SELECT id, data, since FROM due WHERE NOT closed AND since<=now()-interval '1 hour'`),
    // The last word in a chat is the student's. Answers of the chat helper count as answers.
    ask(` , last AS (SELECT DISTINCT ON (data->>'conversation_id') data->>'conversation_id' AS chat, data->>'sender_role' AS role,
          coalesce(nullif(data->>'sent_at','')::timestamptz,created_at) AS at
        FROM app_records WHERE table_name='case_messages' AND created_at>now()-interval '30 days' AND data->>'sender_role'<>'system'
        ORDER BY data->>'conversation_id', coalesce(nullif(data->>'sent_at','')::timestamptz,created_at) DESC)
      SELECT l.id, l.data, l.student, last.at AS since FROM last
        JOIN app_records c ON c.table_name='case_conversations' AND c.id=last.chat
        JOIN leads l ON l.id=c.data->>'lead_id' WHERE last.role='student' AND NOT l.closed AND last.at<=now()-interval '30 minutes'`),
    ask(` SELECT l.id, l.data||jsonb_build_object('reply_by',a.data->>'reply_by') AS data, (left(a.data->>'reply_by',10)||' 23:59')::timestamp AT TIME ZONE 'Asia/Kolkata' AS since
      FROM app_records a JOIN leads l ON l.student AND a.data->>'user_id' IN (l.id,l.data->>'user_id')
      WHERE a.table_name='applications' AND a.data->>'status'='offer_received' AND a.data->>'reply_by' ~ '^\\d{4}-\\d\\d-\\d\\d'
        AND left(a.data->>'reply_by',10)::date BETWEEN $3::date-7 AND $3::date+2`),
    ask(` SELECT id, data, student, CASE WHEN student THEN coalesce(nullif(data->>'conversion_date','')::timestamptz,created_at) ELSE created_at END AS since FROM leads
      WHERE NOT closed AND coalesce(data->>'assigned_counselor_id','')='' AND (student OR coalesce(data->>'assigned_telecaller_id','')='')`),
    // Also from leads: they upload before they join, and no counselor looks at it then.
    ask(` SELECT l.id, l.data, l.student, min(d.updated_at) AS since FROM app_records d JOIN leads l ON NOT l.closed AND d.data->>'user_id' IN (l.id,l.data->>'user_id')
      WHERE d.table_name='documents' AND d.data->>'status' IN ('uploaded','pending') AND length(d.data->>'file_path')>0
        AND d.data->>'archived' IS DISTINCT FROM 'true' AND d.updated_at<now()-interval '1 day' GROUP BY l.id, l.data, l.student`),
    ask(` , seen AS (SELECT l.id, l.data, greatest(nullif(l.data->>'conversion_date','')::timestamptz, nullif(l.data->>'last_activity_at','')::timestamptz, l.created_at,
          (SELECT max(r.created_at) FROM app_records r WHERE r.table_name IN ('documents','applications') AND r.data->>'user_id' IN (l.id,l.data->>'user_id')),
          (SELECT max(m.created_at) FROM app_records c JOIN app_records m ON m.table_name='case_messages' AND m.data->>'conversation_id'=c.id AND m.data->>'sender_role'='student'
            WHERE c.table_name='case_conversations' AND c.data->>'lead_id'=l.id)) AS since
        FROM leads l WHERE l.student AND coalesce(l.data->>'assigned_counselor_id','')<>''
          AND NOT EXISTS (SELECT FROM app_records a WHERE a.table_name='applications' AND a.data->>'status'='enrolled' AND a.data->>'user_id' IN (l.id,l.data->>'user_id')))
      SELECT id, data, since FROM seen WHERE since<now()-interval '7 days'`),
    ask(" SELECT id, data, called_at AS since FROM leads WHERE NOT student AND NOT closed AND data->>'last_call_outcome'='connected' AND called_at IS NOT NULL"),
  ]);

  const reportArgs = [];
  const reports = (await db.query(`SELECT id, category, created_at FROM chat_escalations WHERE status IN ('open','reviewing') AND about<>'' AND ${readableReports(user, scope, reportArgs)}`, reportArgs)).rows;
  // Trust problems come before everything; the other reports are for today.
  const grave = (row) => reportReason(row.category)?.level === "now";
  const report = (row) => ({ id: row.id, name: reportReason(row.category)?.label || "Report", since: new Date(row.created_at).toISOString(), link: "/escalations" });

  const transfers = (await db.query(`SELECT id, data, created_at AS since FROM app_records WHERE table_name='transfer_requests' AND data->>'status'='pending'
    AND coalesce(data->>'flow','')<>'person'
    AND ($1 OR (CASE WHEN data->>'stage'='review' THEN data->>'source' ELSE data->>'destination' END)=ANY($2::text[]))`, [args[0], args[1].map(String)])).rows;
  const old = (row) => now - new Date(row.since) > 86400000;
  const transferLink = boss ? "/controls?tab=approvals" : "/#approvals";
  const transfer = (row) => ({ id: row.id, name: `${row.data.source_name || "A branch"} to ${row.data.destination_name || "a branch"}`, since: new Date(row.since).toISOString(), link: transferLink });

  const away = (await db.query(`SELECT DISTINCT r.user_id AS id, u.user_metadata AS data, now() AS since FROM user_roles r JOIN auth_users u ON u.id::text=r.user_id::text
    WHERE r.is_active AND r.role IN ('telecaller','counselor') AND ($1 OR EXISTS (SELECT FROM user_branches b WHERE b.user_id::text=r.user_id::text AND b.branch_id=ANY($2::uuid[])))
      AND (EXISTS (SELECT FROM staff_availability s WHERE s.user_id=r.user_id::text AND s.status='on_leave')
        OR EXISTS (SELECT FROM counselor_leave_requests q WHERE q.counselor_id=r.user_id::text AND q.status='approved' AND $3::date BETWEEN q.start_date AND q.end_date))
      AND EXISTS (SELECT FROM app_records w WHERE w.table_name='student_leads' AND w.data->>'closed_at' IS NULL AND r.user_id::text IN (w.data->>'assigned_telecaller_id',w.data->>'assigned_counselor_id'))`, args)).rows;

  const four = (row) => now - new Date(row.since) > 4 * 3600000;
  const hotWait = waiting.filter((row) => !row.student && row.data.lead_status === "hot");
  const chat = (row) => person(row, `/student-chat?lead=${encodeURIComponent(row.id)}`);
  const items = [
    line("now", "reports_grave", "Serious report from a student", reports.filter(grave).map(report), "/escalations", "Read"),
    line("now", "callback_missed", "Promised callback not made", missed.map((row) => person(row)), "/leads?owner=all", "Open"),
    line("now", "hot_waiting", "Hot lead waits for an answer", hotWait.map(chat), "/student-chat", "Answer"),
    line("now", "uncalled", "New lead not called in 2 hours", uncalled.map((row) => person(row)), "/leads?owner=all", "Open"),
    line("now", "no_person", "Nobody is responsible", alone.map((row) => person(row, row.student ? studentLink(row) : "")), "/alerts", "Assign"),
    line("now", "offer_date", "Offer: last date in 2 days or passed", offers.map((row) => person(row, studentLink(row))), "/leads?view=applications", "Open"),
    line("now", "transfers_old", "Transfer waits more than a day", transfers.filter(old).map(transfer), transferLink, "Decide"),
    line("today", "transfers", "Transfer waits for a decision", transfers.filter((row) => !old(row)).map(transfer), transferLink, "Decide"),
    line("today", "reports", "Report from a student", reports.filter((row) => !grave(row)).map(report), "/escalations", "Read"),
    line("today", "unanswered", "Message not answered in 4 hours", waiting.filter((row) => four(row) && !hotWait.includes(row)).map(chat), "/student-chat", "Answer"),
    line("today", "documents", "Document waits for a review since yesterday", docs.map((row) => person(row, row.student ? studentLink(row) : "")), "/documents?status=uploaded", "Review"),
    line("today", "ready", "Ready to become a student", called.filter((row) => !conversionDetails(row.data).missing.length).map((row) => person(row)), "/leads?owner=all", "Open"),
    line("today", "away", "On leave, with open work", away.map((row) => ({ ...person(row, "/transfer-work") })), "/transfer-work", "Cover"),
    line("week", "quiet", "Student did nothing for 7 days", quiet.map((row) => person(row, studentLink(row))), "/students", "Open"),
  ];
  if (boss) {
    const failed = (await db.query(`SELECT count(*)::int AS n, min(created_at) AS since FROM app_records WHERE table_name='case_messages' AND created_at>now()-interval '1 day' AND data->>'wa_status'='failed'`)).rows[0];
    if (failed.n >= 3) items.unshift({ level: "now", key: "whatsapp", title: "WhatsApp messages did not go out today", count: failed.n, since: failed.since, link: "/whatsapp", action: "Check", people: [] });
    const clock = clockState(now);
    if (clock.stopped) items.unshift({ level: "now", key: "clock", title: "Reminders have stopped. Tell the developer", count: 1, since: clock.lastRun, link: "/alert-settings", action: "Check", people: [] });
  }
  return items.filter(Boolean);
}
