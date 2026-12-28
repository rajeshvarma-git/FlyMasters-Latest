# Architecture and developer handoff

## Step 2 · 25 Dec 2026

Staff portals share one refresh client. A tab persists its operation ID through reload. A matching retry after sleep can recover the successor only while it remains unused, unrevoked and unexpired. Temporary errors preserve the retry and show a connection notice. Other reuse still ends the family. Session end codes are recorded without credentials. No new database columns.

Step 3 may send JSON to POST /api/public/contact with required name, email and phone, optional country, level and message. Existing capitalized form keys also work. Each 15-minute window allows 30 attempts per IP and five valid attempts per normalized phone and per email. Repeat messages stay with the original owner or appear in To route. Ambiguous matches go to staff review. POST /api/contact-reviews/:id locks the item and rechecks scope and match before linking. The decision, owner notification when linked and audit commit together. Erasure includes open and closed reviews matching the normalized phone or email. Identical content for the same lead within a minute is treated as a retry. HTTP 200 returns {"ok":true} for new or duplicate submissions. HTTP 400 reports invalid inputs and 429 asks the visitor to wait. The server selects Head Office or leaves the lead unplaced and records a default for To route. The public response contains no case information.

## Step 1 branch ownership and dates · proposed for review

Migration 029 resolves student work by case or account identifier and messages through their conversation. Unplaced work stays unplaced with its case until routing. An exact case ID takes precedence. Multiple cases for one account can supply a branch only by agreement. Otherwise preserve the supplied branch or null and count the conflicting account in the integrity check. Ordinary saves take a key-share lock so same-branch reassignment can proceed. A branch change takes an exclusive row lock and updates dependent records in the transaction. An unassigned private thread can keep its history with a null counselor.

Initial placement of an unassigned or unconfirmed default case uses the existing routing permissions, independently of the transfer switch. For confirmed cases, Change branch and Transfer work share transfer_requests. Super Admin moves commit the accepted request, audit trail, work and notifications in one transaction. Admin and Branch Head requests wait for a Super Admin or receiving Branch Head to decide under a row lock. A competing decision returns 409. Pending and declined transfers preserve ownership. The student read path uses the stored branch and creation time. A missing date stays unknown.

Run `node scripts/branch-work-preview.mjs` with an authorized read-only DATABASE_URL for a consistent inventory. It rolls back and has no apply mode. Keep identifiers private. See [test evidence](evidence.md#step-1-branches-and-dates).

## BUG-09 routing · 23 Dec 2026

Migration 028 constrains the existing branches.is_head_office flag from migration 004 to at most one active branch. It preserves the current designation and creates no branch. Before migrating, check for multiple marked branches or an inactive marked branch. Either condition must be reviewed before the constraints can be installed. The original review version of 028 was never deployed to main. Rebuild disposable databases that ran that draft before retesting. Placement and confirmation live on the student_leads app record and synchronize to the SQL mirror. Existing provenance is inferred where older records lack it.

UI-1 uses GET /api/public/branches (id, name, city, 60-second HTTP cache, 300 requests per IP per 15 minutes). Send branch_id at signup or omit it and send home_city. Invalid choices return 400. Legacy /__branch_choice refuses changes. Use POST /api/branches/:id/head-office for designation, GET /api/branch-routing for scoped review and POST /api/leads/:id/branch with either keep=true or branchId and reason for a move. Overdue checks run on Super Admin alert feed reads.

The onboarding city answer is saved under the same row lock as the placement check. Only an unconfirmed default can become city_match. A unique active match updates the lead and SQL mirror, closes the overdue reminder and writes lead.branch in the same transaction. Subsequent city edits preserve the placement. Explicit branch choices, staff placements, partner placements and confirmed defaults never move through this path.

scripts/student-branch-preview.mjs prints counts and record IDs without names. Apply requires a marked office, --apply, --backup-id ID and --confirm-production. It fills only missing placements. The backup identifier is an operator assertion, not an external backup verification. Never run as part of deployment.

### Counselor and chat compatibility fixes

The CI test job uses Node 20 to match Docker. Counselor state groups merged record data into null-prototype buckets and logs only an error category and constrained diagnostic code. App and WhatsApp reply paths check for advisor output. Callback classification uses a PostgreSQL transaction and advisory lock per student, falling back to the conversation for unlinked WhatsApp users. Case messages retain their source IDs for retries. Merged repeats reference the original via callback_request_id and are omitted from the visible request list. The original creation time sets a rolling 24-hour window. The next request expires older open markers. No schema migration or new background task.


### Staff tab isolation and student mobile follow-up

A web staff sign-in stores working credentials in sessionStorage and a distinct, single-use seed in localStorage. The seed belongs to the original sign-in family. Web Locks serialize seed exchange. PostgreSQL rotation issues a separate refresh family to the new tab, which never receives a sibling’s working refresh credential. Clearing one tab removes the seed only if that tab owns the latest sign-in. Server revocation still controls refresh, with existing JWT expiry. Without Web Locks, sign in per tab. The native student session store is unchanged.

The Android WebView uses Capacitor system insets. Student links retain normal web anchors and open HTTP(S) university websites in Capacitor Browser on native. The advisor uses approved material first, general guidance for study planning and staff escalation for unresolved questions. A shared month validator uses India’s calendar boundary. Catalogue sort order is distinct from global_ranking.


### AUTH A1–A13 · development

- Shared identity validation lives in src/shared/identity.mjs. Store mobile numbers in E.164 form for accounts. Meta transport and historical WhatsApp fields retain digits. Signup stores the allowed name and phone fields. Password rules apply to new credentials and resets. Existing login hashes remain usable.
- Migration 017 adds auth_users.normalized_phone and its partial unique index. The backfill uses profile WhatsApp, profile phone, partner phone and metadata. Ambiguous historical candidates go to account_identity_conflicts for restricted review. Check the count before release. No automatic removal or reassignment. Migration 018 holds hashed attempt buckets with 15-minute expiry.
- Lead creation serializes contact keys before checking active case records. Signup with one eligible match holds a pending reference on the server. Proof of the matching number links the login and case in the OTP transaction. If mobile is first supplied during verification, an untouched signup can be folded into an unambiguous staff lead after proof. Conflicting identity or assignment requires review. A changed number requires its own verification. Keep the previous identity until the transaction commits.
- Sign-in, reset and MFA have separate identity and IP buckets. The send limits for student verification are five per mobile, ten per account and thirty per IP in fifteen minutes. Codes expire in five minutes, allow five guesses and cannot be reused.
- Student profile reads restrict staff names to assigned IDs. No changes to branch enforcement. Helmet applies report-only CSP, HSTS, frame denial, nosniff and referrer controls. JSON over 20 MB returns 413. The deployment owner still controls ALLOWED_ORIGINS and ADMIN_SIGNUP_CODE.
- Before release, review the migration conflict count and ambiguous legacy matches, verify permitted origins for the web and Capacitor clients, test actual OTP delivery and recovery and perform signed-in browser QA in both branches.


**Browser QA boundary.** The [38-step run](browser-qa-cb68cc7.md) uses disposable PostgreSQL, separate identities and a local OTP fixture. Keep the runner local. Production observation requires a separate report. Review ordinary logout separately from deactivation. An existing access token still worked immediately after logout. The runner cites a configured 15-minute lifetime and did not time expiry.

## Start a new chat or engineering session

> Work in rajeshvarma-git/FlyMasters-Latest on fix/student-atomic-intake. Read docs/delivery/README.md, requirements.md, evidence.md and both linked checklists. Fetch main and development, record exact revisions and preserve concurrent work. Follow the first incomplete gate in the student journey. No extra enhancements, production access, live messages, destructive repairs, merge or deployment. Use isolated test data. Distinguish implementation, automated results, browser proof, provider receipt and owner decision. Update the changed workflow, test evidence, residual issues and next action in GitHub before handoff.

## System boundaries

```mermaid
flowchart TB
 S["Student · signup, chat, profile, preferences"] --> I["Student session and onboarding gate"]
 M["Admin · Branch Head · Super Admin"] --> R["Staff session · SQL role and scope"]
 C["Counselor and Telecaller"] --> R
 F["Accountant"] --> R
 P["Partner · Agent or Freelancer"] --> O["Referral ownership"]
 I --> A["Student HTTP and case APIs"]
 R --> B["CRM, counseling, controls and finance APIs"]
 O --> G["Partner API"]
 W["WhatsApp provider"] <-->|Signed callbacks and outbound requests| A
 A --> D[("PostgreSQL · identity, cases and events")]
 B -->|Explicit profile, assignment or message action| D
 B -->|Passive dashboard refresh| Q["Read existing scoped records and recipient alerts"]
 Q --> V
 G --> D
 D --> H["Scoped readers, role queues, alerts and history"]
 H --> V["Compare the sender and recipient after refresh"]
 linkStyle default stroke:#2563eb,stroke-width:2px
```

Five frontend folders serve several roles. [Portal selection](../../src/App.tsx) and [server startup](../../server/index.mjs) connect the screens to a shared Express server. Check mount order before editing similarly named WhatsApp handlers. The route inventory in the [11 December handover](../archive/2026-12-handover/00_START_HERE.md) is historical. Do not apply its old patch over later commits.

## Screen, write and receiving portal

Paths in the table are relative to the repository root. Compare the current implementation at the branch head before editing.

| Shared operation | Entry and implementation | Data contract and downstream check |
|---|---|---|
| Signup, verification and intake | Student Auth.tsx and StudentCaseChat.tsx → server/student/httpApi.ts, whatsapp.ts, dataPolicy.ts and server/routes/cases.mjs | Bind verification to the signed-in user. No OTP in academic answers. Check direct URLs and data requests. Preserve referral and current question |
| Confirm and edit | POST /api/case/me/profile and /api/case/me/messages | Save allowed profile and lead fields consistently. highest_qualification and target_degree are distinct. Conversation progress and external delivery need separate retry evidence |
| Catalogue and ranking | GET /api/case/me/recommendations and POST /api/case/me/preferences/rank → studentMatches.mjs and studentRanking.mjs | Compare GET /api/case/lead/:leadId/preferences for authorized staff. Saves must leave applications untouched |
| Assign and call | Admin Leads → PATCH /api/leads/:id → server/routes/core.mjs. Telecaller and counselor lead contact routes use the same contact handler | Open lead uses assigned_telecaller_id, even for a counselor calling. Check caller queue, stale owner denial and personal history |
| Convert and assign | Caller conversion or privileged override → studentConversion.mjs and leadOverride.mjs → manager waiting queue → My Students | Keep conversion identity and one active assigned_counselor_id. Preserve conversation, rank and referral. Retry must not duplicate the conversion or assignment |
| Start application | Student shortlist decision → POST /api/counselor/shortlists/:id/start-application → applicationWrites.mjs and applicationWorkflow.mjs | Require consent and current owner. Compare application, shortlist, status summary and event on failure and retry |
| Documents | server/routes/documentSetup.mjs, config.mjs and core.mjs → countryDocumentApproval.mjs and documentUploadAuthorization.mjs | Publication, activation and type-specific permission are separate. Verify file and review visibility on the intended case only |
| Branch access | Users → PUT /api/users/:id/branches. Leads → POST /api/case-access. Branch coverage → POST /api/branch-coverage | Permanent user_branches, case_access and branch_coverage have different lifetimes. Inspect migrations 011–012. Temporary casework expands selected CRM routes only |
| Formal transfer | Transfer work → POST /api/transfer-requests → Controls → /api/super/transfer-requests/:id/decide → formalTransfer.mjs | Check SQL and JSON ownership, conversations, applications, checklists, payment routing, old owner, affected inboxes and undo. Preserve referral identity |
| Partner and finance | server/routes/partner.mjs and finance.mjs → partner referrals and finance payments | Compare referred_by_partner_id against partner login, student_payments against branch. A referral never grants branch-wide visibility |
| Communications | server/routes/cases.mjs, comms.mjs, core.mjs and server/lib/alerts.mjs | Compare message history, alert_queue, notifications and personal read state. A successful send request alone cannot establish delivery |

## Rules that prevent repeat defects

1. Check auth_users, user_roles and user_branches separately from counselor profile IDs. Use server/lib/accountIdentity.mjs, accessScope.mjs and scopeGuards.mjs. Do not change a counselor’s role to place them on the calling queue.
2. Compare student_leads with app_records for the student identity, user ID, lead ID and referral. An absent result in a scoped read cannot justify creating another case. Check both caches and cold reads. Never repair live records from this guide.
3. The normal journey separates onboarding completion, conversion, counselor assignment, consent, application start and submission. A green result at one boundary cannot close a later one.
4. Validate temporary coverage for each supported request. Per-case read access, an approved permanent transfer and temporary operational coverage are different actions. Dashboard views are grouped into five-minute audit intervals. Operation entries show attempts. Verify the underlying write before reporting success.
5. Keep the owner’s exceptional path visible in both training and QA. Check the role and branches again when a decision executes, then retry and count recipient notices.

## Phase 1 advisor contract (4c93048)

GET /api/case/me and POST /api/case/me/messages return intake_field, intake_complete and summary_version. During intake the app sends a stable client_message_id and expected_field. At review it echoes summary_version with the edit or confirmation. Missing turn metadata fails with HTTP 400. A stale field or mismatched summary fails with 409 before a new message is written. Existing identical retries reuse the stored message. The version identifies summary content. Access still requires the server verification and intake checks.

Ship the chat client and server together. Older open clients may need a reload. Polling resets unsent input when the question or summary changes. Retries retain the original context. No schema migration. Use the same revision pair for rollback and repeat T01-T05.

## Stage 04 profile edits (c20a3a3)

StudentProfileForm loads the profile version from updated_at. A failed load disables Save. The phone field prefers the editable contact number and leaves the verified WhatsApp identity separate. Birth dates use local calendar dates in yyyy-MM-dd format.

POST /api/case/me/profile checks expected_updated_at under the student transaction lock. Null represents an unversioned profile. A matching pair of stored patches returns the existing version without writing. Otherwise a stale form gets HTTP 409. A successful save returns updated_at for the next edit. Both JSON records commit together. A failed second write rolls back the first. Deploy or roll back the form and API together. Old clients need to reload. No schema changes.

The guard depends on writers advancing profile.updated_at. It does not resolve legacy SQL-only records or protect against every staff-side overwrite. Check T13 before any repair.

## Stages 05 and 06 (c8748c2)

GET /api/case/me/recommendations reads the current profile, linked lead and favorites. Advisor queries can name multiple destinations. Country matches use complete normalized names. Active programs use intended degree and subject, including program_name. A conflicting campus country excludes that course. Up to six schools are returned, with course matches first. Existing chat messages remain historical snapshots.

Student favorite insert, delete and POST /api/case/me/preferences/rank share a per-account transaction lock. Repeated saves reuse the stored ID. Students cannot edit ranks through generic row updates. A reorder must be a permutation of the current ordered IDs. Conflict returns HTTP 409. The student and staff share rankedIds. GET /api/case/lead/:leadId/preferences rechecks scope and current ownership. Pre-existing duplicate saves are collapsed on read. No historical cleanup or schema migration was performed.

Roll back the matching and preference handlers with the student UI as a unit. Repeat studentOtpFlow.db, staffPreferences.db, studentRanking, studentMatches and studentIntake against disposable PostgreSQL before release.

## Counselor identity and passive refresh · 18 December 2026

[Verification and limits](evidence.md#dashboard-read-safety) · [1dd5204](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/1dd5204)

| Surface | Read contract | Intentional change |
|---|---|---|
| Counselor profile and dashboard | Resolve the signed-in SQL account and active role. Read the linked portal profile without publishing a name or phone to the legacy shared chat identity. Filter students by assignment and branch. | A profile save locks the linked account and updates the form, login metadata and personal profile and counselor records in one transaction. A partial save retains an omitted phone. Conflicting links abort the transaction. |
| Admin and caller refresh | A profile alone cannot provision a user or promote a login. The full inventory can display an unlinked student without inserting a lead. Caller queue and WhatsApp refresh leave routing alone. | Explicit account administration, intake, assignment and authorized sync actions remain responsible for writes. Review historical orphans separately. |
| Shortlists and private chat | Existing SQL shortlists and authorized legacy messages remain readable. Polling never copies them into new records or alerts. | A counselor message or shortlist addition writes a single student alert. Preserve existing document review notices. |
| Case chat and bell | Combine same-ID mirrors once. Ignore unaddressed placeholder notices. | The sender groups unread staff chat by recipient and conversation under a transaction lock. Acknowledgement patches only that recipient’s read flags in both stores. |

The test intercepts SQL and fetch during the sampled route handlers. Session issuance, temporary coverage monitoring, opening a conversation for read receipts and onboarding are separate actions. No migration or repair job ran. Rolling back the code would restore the unsafe read paths. Use a trusted baseline before considering any historical repair.

## R1 document architecture · S19, S20 and T09 · 18 December 2026

[Implementation e83f162](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/e83f162) · [QA record 0b0168d](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/0b0168d) · [Evidence](evidence.md) · [Client walkthrough](client-guide.md)

```mermaid
flowchart TD
 A["Super Admin publishes a checklist version"] --> B{"Counselor assignment, branch, country and degree match?"}
 B -->|No| C["Refuse activation"]
 B -->|Yes| D["Activate and pin the version for the student"]
 D --> E["Show eligible requirements"]
 E --> F{"Upload permission for this type?"}
 F -->|No| G["Block upload, replacement and deletion"]
 G -->|Counselor grants access| F
 F -->|Yes| H["Check owner, stored bytes, format and size"]
 H -->|Invalid| I["Reject document save with a reason"]
 H -->|Valid| J["Save document and sync pinned items"]
 J --> K["Lock current file row for review"]
 K -->|Stale or decided| L["409 and refresh message"]
 K -->|Current| M["Commit decision, item status and one student alert"]
 M -->|Correction| N["Student submits replacement"]
 N --> F
 M -->|Accepted| O["Recalculate eligible progress in three portals"]
```

| Boundary | Implementation and invariant |
|---|---|
| Publication and activation | `server/routes/config.mjs` keeps version writes Super Admin only. Publication grants no student access. The counselor calls `POST /api/students/:id/checklists` with the lead ID and family ID. `documentTargeting.mjs` matches country and course level. Revision and retirement preserve the pinned version in `student_checklists`. |
| Permissions | `documentSetup.mjs` handles country approval and upload authorization separately. Authorization allows all or selected types. Individual requests and named-student documents retain their own permission paths. Degree targeting stays in the builder. Staff-only files stay hidden and their reviews are silent. |
| Storage and history | `server/student/dataPolicy.ts` checks ownership and write permission. `postgres.ts` and `server/lib/checklistFiles.mjs` match the linked lead and document type, check configured formats, signatures and size, and update active pinned items. Replacement saves the previous record in `document_versions` and retains its storage path. Attached files cannot be overwritten in place. Revocation preserves records and bytes. |
| Review and access | `server/routes/counselor.mjs` checks assignment and branch before preview or review. The review transaction locks the document, checks its path and rejects a second decision. Rejection requires a reason. Admin file reads use `core.mjs` and existing scope. Other students, unrelated or former counselors, telecallers and partners have no file access. Branch enforcement settings are unchanged. |
| Status and progress | Uploaded maps to `uploaded`, rejected to `resubmit`, approved to `accepted` and removal to `pending`. The student dashboard and Documents page use `requiredDocumentProgress`. Counselor and Admin use `StudentChecklistPanel`. Divide accepted or waived mandatory items by eligible mandatory items, round to the nearest percent and show zero for an empty denominator. |

**Verification.** The isolated suite passed 969/969, including three checks in `tests/documentWorkflow.db.test.mjs`. Hyderabad and Vizag fixtures covered converted students, reassignment with a file, simultaneous decisions and retention. Typecheck and build passed. The extended local walkthrough was syntax-checked. T09 requires visible browser verification. Decisions on counselors with no countries and Branch Head editing remain open. Interrupted uploads and retry testing remain in R4.

## R3 document design · development implementation 9b48421

The following design was approved against 4a3fa78. The four requested development items are recorded in [R3 evidence](evidence.md). Production verification remains pending.

**Implementation boundaries.** Only the assigned counselor can approve a linked checklist file. The Admin review endpoint refuses linked items. Admin and Super Admin can waive a checklist item with a written reason recorded in the same transaction. Mandatory extras and requests count by default pending client confirmation. A missing active country checklist still blocks submission. No unreviewed legacy acceptance alone proves approval.

**Storage.** Migration 013 validates file evidence, 014 indexes branch and student lookups and 015 maps setup IDs to the master and snapshots activated requirements. Existing items receive the values available at migration time. Historical versions of master metadata that were never stored cannot be reconstructed. Before rollout inspect mapping conflicts on a disposable copy of the actual database. Only a synthetic rehearsal has run.

**Operations.** Set PERF_LOG=1 at process startup to log route, query count, summed database milliseconds, elapsed time and the five slowest statement fingerprints. Parallel database time can exceed elapsed time. A single counselor refresh timer runs every 30 seconds while visible and refreshes on focus. Analytics contain no request body or SQL parameters.

**Staff academics.** The assigned counselor and scoped Admin or Super Admin edit completed qualification, next degree, intake, score and budget. The profile transaction checks prior values and records changed field names in the audit log. A recognized next degree is required on all conversion paths, including direct conversions.

```mermaid
flowchart TD
 M[Shared document master] --> V[Versioned country checklist]
 V --> A[Counselor activates matching country and level]
 A --> R[Student requirements by country]
 M --> E[Additional documents and individual requests]
 E --> R
 M --> P[Private staff records only]
 R --> U[Check upload permission and file]
 U --> D[Assigned counselor reviews file]
 D -->|Rejected with reason| U
 D -->|Counselor approves file| S[Shared requirement state]
 R --> W[Admin or Super Admin waiver with reason and audit]
 W --> S
 S --> T[Student, Counselor and Admin progress]
 S --> G[Country submission check]
```

- Use one master identifier per normalized name and country scope. Keep targeting, deadlines and mandatory flags on the source requirement. Preserve source IDs when multiple sources require the same evidence. Count it once per country and apply the strictest mandatory rule. Keep staff-only evidence separate and exclude it from student reads, counts and submission.
- Snapshot version, item labels, formats, limits and instructions at activation. Later template and master changes leave the snapshot unchanged. Named requirements and requests arrive directly under existing targeting rules. Do not infer country from another unrelated application.
- Lock each review against the current file version. Verify ownership, stored bytes and a recorded approval. Replacements retain the rejected version and reset the current decision. A matching approved master item may satisfy another country through a traceable “Already available” link. Recheck its evidence at submission. Removing permission preserves history.
- One server calculation supplies all portals and submission. A manual status alone never proves approval. Waivers require Admin or Super Admin, reason, actor, time and audit. Keep missing checklists blocked. Proposed item 18 default includes mandatory extras and requests, pending client confirmation.
- Dry-run the reported 24 setup rows before any migration. Report actual source and master counts, scope collisions, proposed merges, unmatched references and projected totals. Preserve a mapping from every old ID to its master ID. Quarantine ambiguous privacy or scope matches for review. Reconcile file, request, version and decision counts before and after an idempotent backfill. Never delete legacy rows in R3.

## After each batch

1. Run `git status -sb` and fetch exact refs with `git fetch origin refs/heads/main:refs/remotes/origin/main refs/heads/fix/student-atomic-intake:refs/remotes/origin/fix/student-atomic-intake`. Compare `git rev-list --left-right --count origin/main...HEAD`. Inspect upstream changes before writing. Never force-push.
2. Identify stage, task, scenario, role, branch, old behavior, expected behavior and affected readers. Check the screen, authorization middleware, route, persistence, background jobs and read path.
3. Use a fresh loopback-only PostgreSQL instance with synthetic accounts. Set DATABASE_URL and TEST_DATABASE_URL only to that instance, exclude production credentials and simulate external services. Run focused tests, then `node --import tsx --test --test-concurrency=2 tests/*.test.*`, `npm run typecheck`, `npm run build` and `git diff --check`. Record skipped tests and stop the disposable service.
4. For each affected journey run success, denied access, retry, stale state and failure recovery. Check both portals after refresh. Capture redacted evidence. A browser restriction is a blocked result. Never use a different browser surface to bypass it.
5. Commit the verified implementation. Append an entry to evidence.md, update the matching diagram, requirements row, student progress and cross-portal checklist. Preserve stable IDs and earlier dated entries. Keep the GitHub copy authoritative and reconcile any outside checklist copy before replacing it.
6. With complete history, run `python scripts/delivery-history.py HEAD` before the documentation commit. The index ends at the specified implementation revision to avoid a self-referencing commit. Its live GitHub links include newer documentation. Review the generated diff, verify upstream still matches and push only the authorized development branch. Confirm the remote SHA afterwards.
7. Record observed minutes and source if available. Leave unknown effort blank. Link any PR or CI result to its actual run. A local pass does not establish a hosted CI outcome.

## Source precedence

Use original requirements to define scope, later explicit owner decisions for exceptions, code and tests for implementation, and current candidate evidence for acceptance. If evidence disagrees, preserve the conflict and reopen the relevant check. Source material in connected storage may require access. The repository register contains the task IDs and rules needed to resume without a chat transcript.

## Production verification boundary · 17 December 2026

Use the [account register](qa-account-register.md) and [audit totals](evidence.md#production-audit) together. Keep the local OTP fixture and disposable walkthrough off production. Confirm write isolation and role access independently. For an authorized retry, reconcile queue removal, assignment persistence, conversion events and recipient counts across a delayed response before marking the handoff passed. Test former caller restrictions separately from the current counselor view.

## Catalogue v2

Development 231f2e9 · Additive migrations 019 and 020. Catalogue data is shared. Every management endpoint requires Super Admin.

- catalog_universities keys on ISO country and normalized name, with catalog_university_aliases for alternate names. catalog_programs keys on university, normalized programme name and level. Each winning row records source_file, source_sheet, source_row and import_id. catalog_rankings distinguishes provider and year. Name indexes use pg_trgm where available.
- catalog_files stores multipart chunks. catalog_imports tracks SHA-256, state, priority and counts. The background worker stages raw and mapped values in catalog_source_rows. catalog_templates keys on normalized header signature. ExcelJS loads a whole workbook in memory. CSV and TSV stream.
- Default precedence is Nexus 30, Courses K 20, Courses-Data 10. Higher priority wins. For equal priority a later approved file can update the earlier one. Within one file the first sheet in SQL name order and then row number wins. Losers remain available. Preview checks existing typed records and legacy programme hashes with matching level.
- catalog_settings serializes revisions. Apply rechecks the preview and retirement selection inside a transaction. catalog_changes stores before-images for reverse-order undo. Retirement marks rows inactive. catalog_legacy_ids, catalog_school_keys, catalog_resolved_ids and catalog_records preserve old references and expose unmatched legacy records while transitioning. No bulk country delete.
- Under /api/catalog, GET and POST /imports list and upload. GET /imports/:id shows a job. POST /imports/:id/confirm, /preview, /apply and /rollback advance or undo it. GET /imports/:id/rows supports format=csv. GET /programs/:id/sources and GET /universities support investigation. POST /aliases and /ranking-visibility manage alternate names and QS visibility.

## CAT7 catalogue reads and file review

Development 4ab48dd. Migration 021 backfills catalog_program_counts and keeps per-school totals synchronized with statement triggers in the same transaction as the original writes. catalog_school_totals resolves aliases and includes unmatched app_records. catalog_search joins typed programme and university columns for filtering, matching and pagination. The shared Admin and Counselor reader fetches full catalogue JSON for page IDs only. The country, school and level indexes supplement the name and course trigram indexes where pg_trgm is available.

POST /api/catalog/imports/:id/confirm accepts country and a reuse map from sheet name to a matching header signature within this workbook. Suggestions are separate from confirmed selections. Missing country columns require a selection. Rejected rows stay traceable. ExcelJS retries protected History names against an in-memory workbook copy and restores the original source name. POST /api/catalog/imports/:id/skip moves a preview to skipped without modifying catalogue rows. Fully rejected previews cannot be applied.

## Lead history

Migration 022 creates lead_activity. Record triggers and explicit review writes run in the business transaction. Actor context is transaction-local. Source keys distinguish historical receipts from repeated imports. Backfill draws on calling_history, audit_log and lead notes. Preserve unknown attribution rather than assigning it to the new owner. Legacy role and time may use available account and record metadata when snapshots are absent.

GET /api/lead-activity/:id checks branch and ownership. Former callers on converted records get personal calling history, a limited summary and student-facing case messages. No edit or send permission follows from historical participation. Admin aggregates by actor identity and associates case messages by lead or unambiguous student link.

### Case sender identity and counts

The staff send handler derives the acting role from live lead status and caller aliases. The account identity still scopes retry keys across conversion. Migration 023 preserves the original role when correcting existing counselor messages with calling evidence. It also aligns linked case activity and captures the acting role for new dual-role sends. Uncertain historical messages retain their existing label.

Counselor state aggregates case_message_count over assigned lead IDs using the same case links as Admin and Timeline. Only legacy private messages absent from the case source IDs are added. Merged callbacks, internal notes and OTP records are excluded. The aggregate adds no case message bodies to the profile response.

## JOURNEY-1

The directory combines active university records with program totals. A school-only choice uses the university ID and a counselor-entered course. Checklist eligibility adds non-withdrawn application destinations for the same student. Country and degree matching remain server-side. Student and staff summaries group by normalized document name while submission evaluates ungrouped country lists. New requests preserve mandatory destinations. Historical versions reuse owner checks on the current document and must match its student. Progress reads actual application records. No new database migration.

### JOURNEY-1 · 20 December 2026

With branch enforcement enabled, /api/state filters users, counselors and dual-role callers by effective membership. Multi-branch managers retain their combined scope. Super Admin and all-branch access remain global. See server/routes/core.mjs and tests/leadAssignmentAuthz.db.test.mjs at 3c8944f. [Browser evidence](evidence.md#journey-1-browser)

## AI-1 and STORE-1

The advisor reads saved profile fields and catalogReads. It searches the first 100 results per saved destination at the saved degree and subject. Up to five distinct program labels are returned. Comparable prices above budget are excluded. Unpriced and other-currency options need confirmation. No exchange rate is assumed. Source labels distinguish catalogue IDs from active FAQ titles. General advice has no badge. Visible case threads refresh every four seconds and the staff inbox every fifteen. Sends trigger another fetch.

### Store configuration

- Manual Android APK workflow on a reviewed branch. Choose signed_bundle and confirm the API origin. Build student-native only, SDK 36, versionCode 2, versionName 1.0.1. Increase the code before subsequent Play uploads. Set repository Actions secrets ANDROID_KEYSTORE_BASE64 (base64 upload keystore), ANDROID_STORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD. Use the client-controlled upload key. Signing requires all four. The workflow checks the signature, uploads the AAB as an artifact and never publishes it to Play.
- Store review defaults off. Use a reserved email with no auth_users row as STORE_REVIEW_EMAIL. Set STORE_REVIEW_PASSWORD_HASH to the output of server/student/password.ts hashPassword via secure provisioning. Enable STORE_REVIEW_ENABLED=1 only for review. Never put the password in a build. Existing sign-in throttles apply. Review audit actions are store.review.signin and store.review.denied. No backend session, OTP waiver for ordinary users or student database identity is issued. The app uses fictional preview rows in memory. Unhandled fetches fail closed. Reload or logout ends the demo. Verify with a clean device.

### Student erasure · CLIENT TO CONFIRM

[server/retention.json](../../server/retention.json) is the single policy configuration. Edit the public notice and retention switches together and restart the service. The default contact is rajesh@flymasters.in. Set PRIVACY_CONTACT to privacy@flymasters.in once that mailbox is available. Client review of this wording is not a release gate. No legal retention durations have been inferred.

1. Apply migration 024. It queues previously authenticated requests from audit_log with their original dates. Pending requests revoke sessions and disable the account. A disabled student cannot be promoted or reactivated while pending.
2. Profile requires typed DELETE. Public /delete-account uses a separate single-use WhatsApp challenge for one verified student number. Five minutes, five tries and a 30-second resend interval. Neither path accepts a student ID supplied by the requester. The synthetic reviewer cannot file a request.
3. Super Admin opens Deletion requests. Review oldest first and approve before 30 days. Red means overdue. There is no automatic approval. Approval erases the linked active database records and files transactionally without an administrative recovery copy. After commit, the service attempts one confirmation email. A delivery failure is displayed to the approver. No address is retained to retry it.
4. Default switches retain the four-field submitted application record, financial records without live student links and the request ID, timestamps and approving staff ID. Payment labels use Deleted student # plus the request ID. No student identifier is stored in the completed queue entry. Changing a switch affects future approvals only.
5. Operations owns backup expiration, provider copies, earlier exported files and any historical records without a reliable student link. Reconcile pending and completed requests before restoring a backup. Do not match unrelated students by free-text name.

[Verification](evidence.md#student-erasure)

## Step 5 · Applications and journey · 25 Dec 2026

Both staff routes use applicationWrites.persist for university submission. The counselor can supply a missing course on a consented shortlist. A reply_by calendar date belongs to an open offer in app_records. Omission preserves the date on that offer and null clears it. Leaving the offer clears its current deadline. Staff history retains the event. The same transaction saves one student notification for a changed date on an existing offer. The locked row prevents repeated saves from sending a second alert. A status change uses the existing status notice. No schema change or backfill. Student reads retain reply_by while staff-only comments remain private.

## Step 4 · Documents and checklists · 25 Dec 2026

The reminder form omits unchanged due_date values, including overdue dates. Explicit null clears the date. New dates must be today or later in India.

The builder reads the existing catalogue country options. Draft saves and publishing lock the template. Publication serializes by normalized country, checks mandatory items and requires confirmation for another active family. A revision in the same family keeps its existing version behavior. Global publication never grants upload permission. Document status remains derived by reconcileChecklistItems. The shared label helper formats the projection and staff badges only.

25 Dec · PR #76 · Counselors can set or clear a request due date in India time. Check the date after reload in Student Documents and staff checklists. Bulk reminders preserve dates. No offer deadline changes.


Word uploads · [c29a012](evidence.md#word-uploads). Shared extension and MIME definitions feed setup and both file checks. DOC uses the compound file signature. DOCX requires the exact Word XML member in the ZIP directory. Effective student requirements govern opt-in at storage and save.


### Admin consolidation

25 Dec 2026 · 847cceb · Admin consolidation, pending review. Staff combines working status and workload. Assign work includes both queues. Super Admin reviews deletion requests in Controls & activity → Approvals.

Admin keeps the scoped team list as its roster. Existing store records supply calling and counseling metrics. Old list URLs redirect through adminRedirect. Profile routes, server permissions and persistence are unchanged.


**26 Dec 2026 · Step 7 in review.** Document and message events use the existing alert queue. Only the polling client that claims delivery plays the tone. A conversation can group unread messages in the bell while individual messages trigger separate alerts. Verification logs record a masked destination and outcome.
