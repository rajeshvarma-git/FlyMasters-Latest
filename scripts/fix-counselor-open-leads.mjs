// One-time data fix (Dec 2026): an open lead has ONE owner, stored in assigned_telecaller_id, whether that
// person is a telecaller or a counselor. assigned_counselor_id is only for converted students.
//
// For every lead that is NOT converted and still has assigned_counselor_id set, this moves that person's
// login id to assigned_telecaller_id, sets assigned_counselor_id to null and clears any
// converted_by_telecaller_id, in both the SQL and the JSON store. It prints every id it changes.
// Running it again changes nothing (idempotent).
//
// Dry run first (reads only, prints what it WOULD change):
//   DATABASE_URL=... node --import tsx scripts/fix-counselor-open-leads.mjs
// Then apply:
//   DATABASE_URL=... node --import tsx scripts/fix-counselor-open-leads.mjs --apply
process.env.JWT_SECRET = process.env.JWT_SECRET || "data-fix-script-does-not-sign-tokens";

const apply = process.argv.includes("--apply");
const { pool } = await import("../server/lib/db.mjs");
const { fixCounselorHeldOpenLeads } = await import("../server/routes/core.mjs");

try {
  const changes = await fixCounselorHeldOpenLeads({ apply });
  console.log(apply ? "APPLIED" : "DRY RUN (nothing written; add --apply to write)");
  if (!changes.length) console.log("Nothing to change.");
  for (const c of changes) {
    console.log(
      `${c.store.padEnd(4)} ${c.id}  ${c.name || ""}  counselor ${c.counselorBefore || "-"} -> null; ` +
        `telecaller ${c.telecallerBefore || "-"} -> ${c.telecallerAfter || "-"}` +
        (c.clearedConvertedBy ? "; converted_by_telecaller_id cleared" : ""),
    );
  }
  console.log(`Changed ids: ${[...new Set(changes.map((c) => c.id))].join(", ") || "(none)"}`);
} finally {
  await pool.end().catch(() => {});
  process.exit(0);
}
