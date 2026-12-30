/**
 * Super Admin switches: the few controls that change how the whole business is protected.
 *
 * They live in the database (app_records, table 'system_switches') so the Super Admin flips them from his own
 * portal, with no deploy and no Railway setting. A switch that has never been touched falls back to its
 * default, and the sign-in code switches fall back to the old LOGIN_WHATSAPP_MFA setting so nothing changes
 * for an existing deployment until someone decides.
 */
const TABLE = "system_switches";

const envOn = () => String(process.env.LOGIN_WHATSAPP_MFA || "").trim().toLowerCase() === "on";
// Older Railway variables are only the default until the Super Admin flips the switch once.
const envFlag = (name) => ["1", "true", "on"].includes(String(process.env[name] || "").trim().toLowerCase());

export const SWITCHES = [
  {
    key: "login_code_staff",
    label: "WhatsApp sign-in code for staff",
    help: "After the password, every staff member must enter a 6-digit code sent to their own WhatsApp number.",
    risky: "Staff with no WhatsApp number on their profile cannot sign in while this is on.",
    defaultValue: () => envOn(),
  },
  {
    key: "login_code_students",
    label: "WhatsApp sign-in code for students",
    help: "After the password, every student must enter a 6-digit code sent to their own WhatsApp number.",
    risky: "Costs one WhatsApp message per student sign-in.",
    defaultValue: () => envOn(),
  },
  {
    key: "transfer_needs_approval",
    label: "Admin cross-branch transfers need my approval",
    help: "When an Admin asks to move leads or students to another branch, nothing moves until you accept.",
    risky: "If turned off, Admins' cross-branch requests are refused instead of waiting for you.",
    defaultValue: () => true,
  },
  {
    key: "admin_all_branches",
    label: "Admins can see every branch (temporary)",
    help: "Use only while you give each Admin their branches in Users. When it is off, every Admin sees only their own branches.",
    risky: "While on, every Admin sees and changes students, leads and staff in all branches.",
    defaultValue: () => envFlag("ADMIN_ALL_BRANCHES"),
  },
  {
    key: "student_whatsapp_reset",
    label: "Students reset their password with a WhatsApp code",
    help: "On the sign-in page a student can get a 6-digit code on their verified WhatsApp number and set a new password.",
    risky: "Costs one WhatsApp message per reset request.",
    defaultValue: () => envFlag("STUDENT_WHATSAPP_RESET"),
  },
  {
    key: "student_email_code",
    label: "Students confirm their email with a code at sign-up",
    help: "A new student must enter a 6-digit code sent to their email before the account is created.",
    risky: "If email sending stops working, new students cannot finish signing up.",
    defaultValue: () => envFlag("STUDENT_EMAIL_VERIFICATION"),
  },
  {
    // Off while the app is being tested (Shiva, 30 Dec 2026). The launch checklist turns it on.
    key: "student_signup_code",
    label: "WhatsApp code for new students at sign-up",
    help: "A new student confirms their number once with a 6-digit code. While this is off, new students go straight in. If staff already have that number, the code is still needed.",
    risky: "Costs one WhatsApp message per new student. Turn this on before real students start, so numbers are checked.",
    defaultValue: () => false,
  },
];

// In-process copy so hot paths (every staff request checks the Admin scope) never wait on the database.
// Refreshed at start-up, after every change made by this server, and at most every 30 seconds.
const cache = new Map();
let loadedAt = 0;
let loading = null;

/** Load every stored switch into memory. */
export async function refreshSwitches(pool) {
  const r = await pool.query("SELECT data FROM app_records WHERE table_name = $1", [TABLE]);
  cache.clear();
  for (const row of r.rows) if (row.data?.key && typeof row.data.value === "boolean") cache.set(row.data.key, row.data.value);
  loadedAt = Date.now();
}

/**
 * Current value without a database round trip. Falls back to the default until the first load finishes.
 * `pool` is optional: when given and the copy is older than 30 s, a background refresh starts.
 */
export function switchCached(key, pool = null) {
  const def = switchByKey(key);
  if (!def) return false;
  if (pool && !loading && Date.now() - loadedAt > 30_000) {
    loading = refreshSwitches(pool).catch(() => undefined).finally(() => { loading = null; });
  }
  return cache.has(key) ? cache.get(key) : def.defaultValue();
}

export const switchByKey = (key) => SWITCHES.find((s) => s.key === key) || null;

/** Current value of one switch. */
export async function switchOn(pool, key) {
  const def = switchByKey(key);
  if (!def) return false;
  const r = await pool.query("SELECT data FROM app_records WHERE id = $1 AND table_name = $2", [`switch:${key}`, TABLE]);
  const stored = r.rows[0]?.data;
  return stored && typeof stored.value === "boolean" ? stored.value : def.defaultValue();
}

/** Every switch with its value and who last changed it. */
export async function listSwitches(pool) {
  const r = await pool.query("SELECT id, data FROM app_records WHERE table_name = $1", [TABLE]);
  const stored = new Map(r.rows.map((row) => [row.data?.key, row.data]));
  return SWITCHES.map((s) => {
    const row = stored.get(s.key);
    const has = row && typeof row.value === "boolean";
    return {
      key: s.key, label: s.label, help: s.help, risky: s.risky,
      value: has ? row.value : s.defaultValue(),
      isDefault: !has,
      changedBy: row?.changed_by || null, changedByName: row?.changed_by_name || null, changedAt: row?.changed_at || null,
    };
  });
}

export async function setSwitch(pool, key, value, by) {
  const data = { key, value: Boolean(value), changed_by: by?.id || null, changed_by_name: by?.name || null, changed_at: new Date().toISOString() };
  await pool.query(
    `INSERT INTO app_records (id, table_name, data) VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [`switch:${key}`, TABLE, JSON.stringify(data)],
  );
  cache.set(key, Boolean(value));
}
