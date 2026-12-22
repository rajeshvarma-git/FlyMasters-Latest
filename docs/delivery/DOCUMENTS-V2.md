# Documents v2: one source of truth for document status

Owner: Claude (Documents lane). Branch `feat/documents-v2` from `main` `ea0b6ae`. Scope: server document logic only. The student Documents screen (UI-1) and the staff screens keep their layout; they read the same APIs.

## 1. What is broken today (verified in code)

There are two places where a document's state is stored.

| | Uploaded files | Country checklists |
|---|---|---|
| Table | `app_records` `documents` (JSON) | `student_checklist_items` (SQL) |
| "Approved" lives on | the file (`data.status`, `reviewed_by`, `reviewed_at`) | each item (`status_code`, `document_record_id`) |
| Written by | student upload, counselor/admin review | `syncChecklistFile()` when a file is uploaded, reviewed or deleted; activation |

A file and a checklist item are joined only at the moment a file event happens (`syncChecklistFile`, matching by `lower(trim(name))`). Everything else follows from that.

| # | Failure | Where | Effect |
|---|---|---|---|
| F1 | A checklist activated **after** a file was approved starts at "pending". Activation only asks `acceptedElsewhere()`, which looks at other checklists with the same `document_master_id`, never at files. | `server/routes/config.mjs` activation | BUG-16 / D16: the approved Resume or Transcripts doesn't count, so submission stays blocked ("Documents awaiting approval"). |
| F2 | `acceptedElsewhere()` matches by `document_master_id`. Migration 015 makes one master row per name **and** country scope, so "Resume (All)" and "Resume (Canada, Germany)" never match. | migration 015 | Same document asked for twice across countries. |
| F3 | Deleting one file sets every item of that type to "pending", even if another approved file of the same type exists. | `syncChecklistFile(..., {remove:true})` | Progress drops; gate blocks. |
| F4 | A student can replace or delete an **approved** file. The upload policy only checks whether uploads are enabled. | `server/student/dataPolicy.ts` | Approved evidence disappears; the item falls back to "uploaded" and needs review again. |
| F5 | Waivers are cleared by any later upload of that type (intended: a real file supersedes a waiver) — kept as is, but reconciliation must never clear a waiver on its own. | `syncChecklistFile` | — |

Not broken (checked): staff summary already shows one row per document type (`documentSummary`); the submission gate already reads the single projection `requirements()`; the review path sends exactly one notification; branch isolation and staff-only types are enforced before any of this.

## 2. Design

**Rule:** a checklist item's status is a function of the student's files of that type, plus an Admin waiver. Nothing else may set it.

```
status(item) =
  waived (not_required + waived_by + reason)  → not_required        (Admin decision, never overwritten by reconciliation)
  any approved, stored, reviewed file of type → accepted  (that file)
  latest file of type is rejected             → resubmit  (reason = reviewer comment)
  latest file of type is uploaded             → uploaded  (that file)
  no file                                     → pending
type match = lower(trim(file.document_type)) = lower(trim(item.pinned.name))   -- same rule the app already uses
files      = documents rows of the student (lead id or user id), not archived
```

One function, `reconcileChecklistItems(client, owner, {names, pending, removedId})`, applies the rule inside the caller's transaction. It locks the items, computes the status from the files (including a file being written in the same transaction), and updates only the items that change.

Called from:
1. **Upload, replace, delete, review**: `syncChecklistFile()` keeps its validation and versioning, but its status write becomes a call to the reconciler for that document type. That fixes F3.
2. **Checklist activation**: after the items are inserted, reconcile every item of the new list. That fixes F1 and F2: matching is by name, not by master row. The existing `documents_already_available` count now counts real approved files.
3. **History**: `scripts/documents-reconcile.mjs` reconciles every student with an active checklist. Dry run by default (prints each change); `--apply` writes in one transaction per student. Idempotent: a second run changes nothing.

**Approved files are locked for students** (F4): the student data policy refuses update, upsert or delete of a `documents` row whose stored status is `approved` ("This document is approved. Ask your counselor if it needs to change."). Staff paths are unchanged.

No schema change, no new tables, no change to the document master. The `verified_checklist_items` view keeps guarding against labels without evidence.

## 3. Scenarios to hold (tests)

| # | Scenario | Expected |
|---|---|---|
| S1 | Request → upload → counselor approves → **then** checklist activated | Item accepted, linked to that file; gate passes for it |
| S2 | Same as S1 but file only uploaded / rejected | Item uploaded / resubmit with the reason |
| S3 | Name differs in case or spaces (" transcripts ") | Matches |
| S4 | Two files of one type: an approved one and a later uploaded one; delete the uploaded one | Item stays accepted |
| S5 | Admin waiver on an item, then reconcile (activation of another list, script) | Waiver kept |
| S6 | Student deletes or replaces an approved file | Refused; file and item unchanged |
| S7 | Student replaces a rejected file | Allowed; item becomes uploaded |
| S8 | Two countries' checklists with the same document (different master rows) | One approved file satisfies both |
| S9 | Script dry run vs apply; run twice | Dry run writes nothing; apply fixes S1-type history; second run 0 changes |
| S10 | Staff-only document types, another branch's counselor | Unchanged (existing tests keep passing) |

## 4. Risks and how they are handled

| Risk | Handling |
|---|---|
| Reconciliation downgrades a legacy "accepted" item with no file | The view already reports such items as pending; the reconciler writes the same truth. The dry run lists every downgrade for review before `--apply`. |
| A file is written after the reconciler reads | The reconciler runs inside the same transaction and receives the in-flight file (`pending`) or deleted id (`removedId`). |
| Concurrent reviews | Items are locked `FOR UPDATE`; the review path already locks the file row. |
| Wrong student matched | Owner = lead id or lead user id, the same join used today. Files are filtered by the student's ids only. |
| Production data | No migration runs on deploy. The script is run by hand after a backup, with Shiva's yes, dry run first. |

## 5. Rollback
Code only. Revert the PR. Items already corrected by the script remain correct under the old code as well (they hold a valid `document_record_id`).

## 6. Not in this change
- Document type aliases ("IELTS" vs "IELTS Score Report") — names must match. Listed for Phase 2.
- Merging duplicate document master rows — not needed once matching is by name.
- Re-opening an approved file (e.g. expired passport) — staff action, Phase 2.
- The student Documents screen layout (UI-1) and the "Country-wise common documents" switch (a separate counselor permission).
