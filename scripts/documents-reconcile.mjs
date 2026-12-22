#!/usr/bin/env node
// Documents v2 history fix (docs/delivery/DOCUMENTS-V2.md).
// Re-derives every active checklist item's status from the student's files.
//   node scripts/documents-reconcile.mjs            dry run: prints what would change, writes nothing
//   node scripts/documents-reconcile.mjs --apply    writes, one transaction per student
// Needs DATABASE_URL. Production: take a backup first and run only with the owner's yes.
import { pool } from "../server/lib/db.mjs";
import { reconcileChecklistItems } from "../server/lib/checklistFiles.mjs";

const apply = process.argv.includes("--apply");

export async function reconcileAll({ apply: write = false, log = console.log } = {}) {
  const students = (await pool.query(
    "SELECT DISTINCT student_id FROM student_checklists WHERE is_active ORDER BY student_id")).rows.map(r => r.student_id);
  const summary = { students: students.length, changed: 0, changes: 0, byTransition: {} };
  for (const student of students) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const changes = await reconcileChecklistItems(client, student, { dryRun: !write, actor: "script:documents-reconcile" });
      await client.query(write ? "COMMIT" : "ROLLBACK");
      if (!changes.length) continue;
      summary.changed += 1;
      summary.changes += changes.length;
      for (const c of changes) {
        const k = `${c.from} -> ${c.to}`;
        summary.byTransition[k] = (summary.byTransition[k] || 0) + 1;
        // Ids and document type names only: no personal data in the log.
        log(`${write ? "fixed" : "would fix"} student=${student} item=${c.item} "${c.name}" ${k}`);
      }
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const summary = await reconcileAll({ apply });
    console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", ...summary }, null, 2));
  } finally {
    await pool.end();
  }
}
