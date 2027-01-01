/**
 * CRM section 2.6.1 — configurable sound and visual alerts.
 *
 * How the settings resolve, most specific wins:
 *      user  ->  role  ->  branch  ->  global
 * A missing level falls through. If no level has a row for the alert type the
 * alert is dropped rather than guessed at, so an unknown type cannot spam.
 *
 * Every alert also passes three gates before it lands in a person's queue:
 *   - the setting is enabled at the winning level
 *   - the person is not muted or snoozed
 *   - it is not quiet hours, and the person is on shift (2.6.1, last bullet)
 * A blocked alert is still queued when its priority is 'urgent', because the
 * document treats overdue follow-ups and hot leads as things that must not be
 * missed; it just arrives without sound.
 */
import { indiaClock } from "./indiaClock.mjs";
import { pool } from "./db.mjs";

export const inboxDefaults = {
  id:"default-inbox",scope_type:"global",scope_id:"*",alert_type:"inbox",enabled:true,sound_enabled:true,
  channels:["bell","toast","sound"],tone:"chime",respect_hours:true,priority:"normal",
  color:"sky",display_ms:6000,repeat_count:1,quiet_start:null,quiet_end:null,
};

export const ALERT_TYPES = [
  "inbox",
  "lead_assigned",
  "lead_transferred",
  "branch_lead_arrived",
  "followup_due",
  "followup_overdue",
  "hot_lead_update",
  "missed_response",
  "document_rejected",
  "application_status_changed",
  "escalation_raised",
];

function minutesOf(time) {
  if (!time) return null;
  const [h, m] = String(time).split(":");
  return Number(h) * 60 + Number(m || 0);
}

function inWindow(nowMinutes, start, end) {
  const a = minutesOf(start);
  const b = minutesOf(end);
  if (a === null || b === null) return false;
  return a <= b ? nowMinutes >= a && nowMinutes < b : nowMinutes >= a || nowMinutes < b;
}

/** Resolves the effective settings for one person and one alert type. */
export async function resolveAlertSetting(alertType, { userId = null, role = null, branchId = null } = {}, db=pool) {
  const { rows } = await db.query(
    `SELECT * FROM alert_settings
      WHERE alert_type = $1
        AND ( (scope_type = 'global')
           OR (scope_type = 'branch' AND scope_id = $2)
           OR (scope_type = 'role'   AND scope_id = $3)
           OR (scope_type = 'user'   AND scope_id = $4) )`,
    [alertType, String(branchId || ""), String(role || ""), String(userId || "")],
  );
  if (!rows.length) return null;
  const rank = { global: 0, branch: 1, role: 2, user: 3 };
  return rows.sort((a, b) => rank[a.scope_type] - rank[b.scope_type]).at(-1);
}

async function availabilityFor(userId, db=pool) {
  const { rows } = await db.query("SELECT * FROM staff_availability WHERE user_id = $1", [String(userId)]);
  return rows[0] || null;
}

// null suppresses the popup. An empty tone keeps an urgent alert silent.
export async function deliverySound(setting,userId,now=new Date(),db=pool) {
  const urgent = setting.priority === "urgent";
  let sound = setting.sound_enabled && setting.channels.includes("sound") ? setting.tone : "";

  // Quiet hours and shifts are written in Indian time.
  const { minutes: nowMinutes, weekday } = indiaClock(now);
  if (setting.quiet_start && setting.quiet_end && inWindow(nowMinutes, setting.quiet_start, setting.quiet_end)) {
    if (!urgent) return null;
    sound = "";
  }

  const availability = await availabilityFor(userId,db);
  if (availability) {
    if (availability.mute_until && new Date(availability.mute_until) > now) {
      if (!urgent) return null;
      sound = "";
    }
    if (setting.respect_hours) {
      const onDay = (availability.work_days || []).includes(weekday);
      const onShift = inWindow(nowMinutes, availability.work_start, availability.work_end);
      const away = availability.status === "on_leave" || availability.status === "off_shift";
      if (!onDay || !onShift || away) {
        if (!urgent) return null;
        sound = "";
      }
    }
  }

  return sound;
}

/**
 * Queues one alert for one person. Returns the queued row, or null when the
 * alert was suppressed — the caller does not need to care which.
 */
export async function raiseAlert({
  userId,
  role = null,
  branchId = null,
  alertType,
  title,
  body = "",
  link = "",
  entityType = "",
  entityId = "",
  now = new Date(),
}) {
  if (!userId || !alertType) return null;

  const setting = await resolveAlertSetting(alertType, { userId, role, branchId });
  if (!setting || !setting.enabled) return null;

  const sound = await deliverySound(setting,userId,now);
  if (sound === null) return null;

  const { rows } = await pool.query(
    `INSERT INTO alert_queue
       (user_id, branch_id, alert_type, title, body, link, priority, sound, color, display_ms, entity_type, entity_id)
     VALUES ($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      String(userId), branchId || null, alertType, title, body, link,
      setting.priority, sound, setting.color, setting.display_ms,
      entityType, String(entityId || ""),
    ],
  );
  return rows[0];
}

/** Fan-out helper: same alert to several people. */
export async function raiseAlertFor(recipients, payload) {
  const out = [];
  for (const person of recipients || []) {
    const row = await raiseAlert({
      ...payload,
      userId: person.userId || person.id,
      role: person.role ?? payload.role ?? null,
      branchId: person.branchId ?? payload.branchId ?? null,
    });
    if (row) out.push(row);
  }
  return out;
}

export async function pendingAlerts(userId, { limit = 50 } = {}) {
  // A message or document popup is news for ten minutes. After that the bell and the chat hold it, so
  // someone who comes back is not met by a long run of old popups and sounds.
  await pool.query(`UPDATE alert_queue SET read_at=now() WHERE user_id=$1 AND read_at IS NULL
    AND entity_type='inbox' AND coalesce(snoozed_to,created_at)<now()-interval '10 minutes'`, [String(userId)]);
  // Reconcile old calling banners too, including snoozed assignments.
  // Student handoff alerts share the event type but have a different title.
  await pool.query(`UPDATE alert_queue a SET read_at=now()
    WHERE a.user_id=$1 AND a.read_at IS NULL AND entity_type='student_leads'
      AND (title LIKE 'New lead assigned:%' OR alert_type IN ('lead_transferred','hot_lead_update'))
      AND EXISTS (SELECT 1 FROM (
          SELECT data FROM app_records WHERE table_name='student_leads' AND id=a.entity_id
          UNION ALL
          SELECT to_jsonb(s) FROM student_leads s WHERE s.id::text=a.entity_id
            AND NOT EXISTS (SELECT 1 FROM app_records WHERE table_name='student_leads' AND id=a.entity_id)
        ) l WHERE ((a.alert_type='hot_lead_update' OR a.body LIKE 'Marked hot%')
          AND lower(coalesce(l.data->>'lead_status',l.data->>'lead_stage','')) <> 'hot')
        OR CASE WHEN l.data->>'entity_type'='student' OR l.data->>'lead_status'='converted' OR l.data->>'lead_stage'='converted'
          THEN a.title LIKE 'New lead assigned:%' OR a.alert_type='hot_lead_update'
            OR l.data->>'assigned_counselor_id' IS DISTINCT FROM a.user_id
          ELSE coalesce(l.data->>'assigned_telecaller_id',l.data->>'assigned_counselor_id') IS DISTINCT FROM a.user_id END)`, [String(userId)]);
  const { rows } = await pool.query(
    `SELECT *,count(*) OVER()::int AS unread_total FROM alert_queue
      WHERE user_id = $1
        AND read_at IS NULL
        AND (snoozed_to IS NULL OR snoozed_to <= now())
      ORDER BY
        CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
        created_at DESC
      LIMIT $2`,
    [String(userId), Math.min(Number(limit) || 50, 200)],
  );
  return rows;
}

// Reconcile the staff member's own work on feed refresh. The revision identifies
// a new assignment or replacement file, so reading a reminder stays effective.
export async function refreshReminders(user, scope, aliases) {
  await pool.query(`WITH mine AS (
    SELECT id,branch_id,data,created_at,updated_at FROM app_records WHERE table_name='student_leads'
      AND ($3 OR branch_id=ANY($4::uuid[]))
      AND (data->>'assigned_counselor_id'=ANY($2) OR data->>'assigned_telecaller_id'=ANY($2))
  ), first_calls AS (
    SELECT id||':'||coalesce(data->>'assigned_telecaller_at',created_at::text) AS ref,branch_id,
      CASE WHEN $5='telecaller' THEN '/leads/'||id ELSE '/leads' END link, count(*) OVER () AS n,
      coalesce(nullif(data->>'assigned_telecaller_at','')::timestamptz,created_at)+interval '2 hours' AS due_at
    FROM mine WHERE data->>'assigned_telecaller_id'=ANY($2) AND data->>'closed_at' IS NULL
      AND coalesce(data->>'entity_type','lead')<>'student'
      AND coalesce(data->>'lead_status','')<>'converted' AND coalesce(data->>'lead_stage','')<>'converted'
      AND coalesce(nullif(data->>'assigned_telecaller_at','')::timestamptz,created_at)<=now()-interval '2 hours'
      AND coalesce(nullif(data->>'last_contact_date','')::timestamptz,'-infinity')<coalesce(nullif(data->>'assigned_telecaller_at','')::timestamptz,created_at)
  ), due AS (
    SELECT ref,branch_id,'call_due' kind,'Lead waiting for first call' title,link,due_at FROM first_calls WHERE n<=3
    UNION ALL
    -- A file can bring hundreds of leads. One line a day says it, not hundreds of popups.
    SELECT 'first-calls:'||to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD'),(array_agg(branch_id))[1],'call_due',
      count(*)||' leads wait for a first call',CASE WHEN $5='telecaller' THEN '/queue' ELSE '/leads' END,NULL::timestamptz FROM first_calls WHERE n>3 HAVING count(*)>0
    UNION ALL
    SELECT id||':'||left(data->>'next_follow_up_date',10)||coalesce(':'||nullif(data->>'next_follow_up_time',''),''),branch_id,
      'followup_due',CASE WHEN coalesce(data->>'next_follow_up_time','')='' THEN 'Follow-up today'
        ELSE 'Call '||coalesce(nullif(data->>'first_name',''),'this person')||' now, as promised' END,CASE WHEN $5='telecaller' THEN '/leads/'||id ELSE '/leads' END,
      -- Due at its time, or when somebody last changed the lead, if that was later.
      greatest(updated_at,(left(data->>'next_follow_up_date',10)||' '||coalesce(nullif(data->>'next_follow_up_time',''),'00:00'))::timestamp AT TIME ZONE 'Asia/Kolkata')
    FROM mine WHERE coalesce(data->>'entity_type','lead')<>'student'
      AND coalesce(data->>'lead_status','')<>'converted' AND coalesce(data->>'lead_stage','')<>'converted'
      AND left(data->>'next_follow_up_date',10)=to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD')
      AND coalesce(data->>'next_follow_up_time','')<=to_char(now() AT TIME ZONE 'Asia/Kolkata','HH24:MI')
    UNION ALL
    -- Not interested then may be interested later: one question every 30 days, six times, then silence.
    SELECT id||':closed:'||floor(extract(epoch from now()-(data->>'closed_at')::timestamptz)/2592000)::int,branch_id,
      'followup_due','Closed lead: ask '||coalesce(nullif(data->>'first_name',''),'this person')||' once more?',
      CASE WHEN $5='telecaller' THEN '/leads/'||id ELSE '/leads' END,NULL::timestamptz
    FROM mine WHERE coalesce(data->>'entity_type','lead')<>'student' AND coalesce(data->>'lead_status','')<>'converted'
      AND data->>'closed_reason'='not_interested' AND coalesce(data->>'next_follow_up_date','')=''
      AND nullif(data->>'closed_at','')::timestamptz BETWEEN now()-interval '210 days' AND now()-interval '30 days'
    UNION ALL
    SELECT r.id||':'||extract(epoch from r.updated_at)::text,m.branch_id,
      CASE WHEN r.table_name='documents' THEN 'review_due' ELSE 'consent_due' END,
      CASE WHEN r.table_name='documents' THEN 'Document awaiting review' ELSE 'Student consent pending' END,
      CASE WHEN r.table_name='documents' THEN '/documents' ELSE '/shortlists' END,r.updated_at+interval '1 day'
    FROM mine m JOIN app_records r ON r.table_name IN ('documents','university_shortlists')
      AND (CASE WHEN r.table_name='documents' THEN r.data->>'user_id' ELSE r.data->>'student_id' END)
        IN (m.id,m.data->>'user_id')
    WHERE $5='counselor' AND m.data->>'assigned_counselor_id'=ANY($2)
      AND (r.branch_id IS NULL OR r.branch_id=m.branch_id)
      AND r.updated_at<now()-interval '1 day' AND r.data->>'archived' IS DISTINCT FROM 'true'
      AND CASE WHEN r.table_name='documents' THEN r.data->>'status' IN ('uploaded','pending') AND length(r.data->>'file_path')>0
        ELSE r.data->>'student_consent' IS DISTINCT FROM 'true' AND r.data->>'student_decision' IS DISTINCT FROM 'declined'
          AND coalesce(r.data->>'status','') NOT IN ('declined','consented','applied') AND r.data->>'application_id' IS NULL END
  ), closed AS (
    UPDATE alert_queue a SET read_at=now() WHERE user_id=$1 AND entity_type='staff_reminder'
      AND read_at IS NULL AND NOT EXISTS(SELECT FROM due WHERE ref=a.entity_id AND kind=a.alert_type)
  ) INSERT INTO alert_queue(user_id,branch_id,alert_type,title,link,entity_type,entity_id,due_at)
    SELECT $1,branch_id,kind,title,link,'staff_reminder',ref,due_at FROM due ON CONFLICT DO NOTHING`,
    [user.id,[...aliases],scope.allBranches,scope.branchIds,user.role]);
}

/** A promised callback nobody made for an hour goes to the Branch Head too. It closes when the call is saved. */
export async function missedCallbackAlerts(user, scope, db = pool) {
  await db.query(`WITH late AS (
    SELECT id||':'||left(data->>'next_follow_up_date',10)||':'||(data->>'next_follow_up_time') AS ref,branch_id,
      'Promised callback not made: '||coalesce(nullif(data->>'first_name',''),'a lead') AS title,'/leads/'||id AS link,
      (left(data->>'next_follow_up_date',10)||' '||(data->>'next_follow_up_time'))::timestamp AT TIME ZONE 'Asia/Kolkata'+interval '1 hour' AS due_at
    FROM app_records WHERE table_name='student_leads' AND branch_id=ANY($2::uuid[]) AND coalesce(data->>'merged_into','')=''
      AND coalesce(data->>'entity_type','lead')<>'student' AND coalesce(data->>'lead_status','')<>'converted'
      AND coalesce(data->>'next_follow_up_time','')<>'' AND data->>'next_follow_up_date' ~ '^\\d{4}-\\d\\d-\\d\\d'
  ), due AS (SELECT * FROM late WHERE due_at<=now() AND due_at>now()-interval '7 days'
  ), closed AS (
    UPDATE alert_queue a SET read_at=now() WHERE user_id=$1 AND entity_type='staff_reminder' AND alert_type='followup_overdue'
      AND read_at IS NULL AND NOT EXISTS(SELECT FROM due WHERE ref=a.entity_id)
  ) INSERT INTO alert_queue(user_id,branch_id,alert_type,title,link,entity_type,entity_id,due_at)
    SELECT $1,branch_id,'followup_overdue',title,link,'staff_reminder',ref,due_at FROM due ON CONFLICT DO NOTHING`, [String(user.id), scope.branchIds || []]);
}
