> **Closed on 26 Dec 2026.** Kept for history. Current: [tracker](MASTER-TRACKER.md) · [issues](ISSUES.md) · [test log](TEST-LOG.md) · [architecture](../ARCHITECTURE.md).

# Dated development and verification log

## Step 7 notifications and chat

26 Dec 2026 · Based on 648c4b6. Implementation c0e6f4e and fixture 794d9d9. Pending hosted QA.

- BUG-97/98/99. Reproduced the chat destination for a file, absent deliveries and empty acknowledgements. Tested the document destination, concurrent claims, sound metadata, read persistence and explicit all requests for five staff roles. Checked application, chat, shortlist, lead, assignment, reminder, escalation and routing destinations against the portal routes.
- BUG-79/33/35. Reproduced missing academic fields, unclear budget text and raw labels. The same staff academic panel shows notes and test scores. The test checks that private profile fields stay out of this response.
- BUG-62/63. Tested simulated delivery success and failure and participant names. No provider calls. Missing names get neutral labels.
- tests/step7.db.test.mjs uses isolated Hyderabad and Vizag fixtures, neither Head Office. The first focused run went red on all eight reports. The expanded 26 checks passed locally before adding two further branch recipient checks. Updated request and transaction doubles for the new contracts. See Code checks on the PR for the final clean run.
- Remaining manual proof covers browser audio after interaction, physical phone behavior and hosted QA. No production changes.

## Step 5 applications and journey

**25 Dec · [PR #78](https://github.com/rajeshvarma-git/FlyMasters-Latest/pull/78) review · f86c48b supersedes the Home and date-alert behavior below.** Started at cb92ec9. Five focused checks failed before this change. Home now shows a single unlocked task with one short detail. Late or returned work takes priority, then the closest deadline, then undated work. Accepted offers cannot complete a journey with another application open. Isolated headless Chrome rendered the actual card with a dated offer and an undated document. Only the dated offer appeared. No visual redesign.

In Hyderabad and Vizag local PostgreSQL, concurrent date edits and retries yielded one notification and one independent history entry per effective set, change or clear. An initial ID collision was caught by the test and fixed by giving notifications a distinct ID. Focused tests passed 17/17. Node 20 passed 1,224 suite tests and 96 student tests with zero skips. Typecheck and both builds passed. The previous tests for multi-task text and locked tasks were replaced to match the new single-task requirement. Hosted QA and client approval pending.

**Initial implementation before review**

25 Dec 2026 · Started with a clean working tree at main f7f4dee (#76), branch fix/step-5-applications-journey · implementation ddd58f2.

- BUG-30/65. Counselor Active and Admin All active include accepted offers. The Admin tab counts active rows and the filter shows the matching result count. The explicit review link retains its narrower scope.
- BUG-56/82. Course at counselor start, then course, intake, university reference and approved documents at submission. Admin and counselor share the transactional submission check. Existing incomplete applications can be completed on submission.
- BUG-81. Reversing an unsuccessful decision requires a fresh reason in staff history. Date-only edits leave the status unchanged and do not repeat the status notification.
- India calendar offer deadlines support set, change and clear. Home lists late or returned tasks before dated and undated work. Locked documents stay visible alongside offers without prompting an upload.
- Before implementation the focused run failed five checks, including missing work hidden by an offer, an absent reason check, and a placeholder reaching the document gate. Afterward 17/17 focused tests passed across applicationWrites.db, step5 and Journey. Isolated PostgreSQL in Hyderabad and Vizag covered refused and permitted writes, reload, history and scope. Node 20 full suite 1,224/1,224 plus 96/96 student tests, zero skips. Typecheck, build and build:student passed.
- Headless Chrome rendered the actual Applications screens and Home action card with simulated API calls. Checked active filters, accepted offers, date display and clearing, mandatory submission fields and simultaneous offer/document display. No authenticated hosted walkthrough, production edits, migration or deployment. Pending review, hosted two-branch T08 and client acceptance.

## Step 4 documents and checklists

**PR #76 re-review · 6523c00.** Reproduced native date validation blocking reminders in Chrome. In an isolated render of the actual form, unchanged sent no date field, a future date was sent, clearing sent null and another past date was blocked. The student label rendered “2 days late”. Browser checks used a stub send handler. Separate PostgreSQL checks in both branches reloaded student, counselor and admin data after an unchanged reminder and a refused past date. The saved deadline remained two days overdue. Node 20 passed 1,221 suite tests and 92 student tests with zero skips. Typecheck and both builds passed.

### PR #76 re-review · 25 Dec 2026 · e35040d

Optional India calendar dates on individual requests. Omission preserves the prior value and explicit clearing removes it. Existing requests remain undated until edited. Fixed built-in words, custom vocabulary fallback, mobile file compatibility and catalogue checks on creation only. No migration or production changes.

- studentOtpFlow covers HYD and Vizag requests, rereads across Student, Counselor and Admin, other-branch refusal, invalid and past dates, changes, reminders, clearing, overdue and mobile compatibility. step4 covers calendar boundaries and label behavior. documentWorkflow checks creation and existing revisions after catalogue changes.
- Initial parallel and serial runs failed with local database busy and related errors. Six affected files passed 57/57 with PG_POOL_MAX=3. Full Node 20 rerun at that test-only setting passed 1,221/1,221, student tests 92/92, zero skipped. Typecheck and both builds passed. No application timeout changes. Default-pool stability and physical Android and screen acceptance remain to verify.


25 Dec 2026 · d3bd0b5 · Initial run on a870698 passed 1,295 tests, typecheck and both builds. No new dependencies, migrations, production data changes or deployment. Rebased onto 80b17a3 after PR #75 merged.

- Final run on 80b17a3 plus d3bd0b5 · Node 20.20.2 with loopback PostgreSQL. Main suite 1,216/1,216 and student suite 92/92, zero skipped. Typecheck, web build and student build passed.
- Local Chrome with mocked responses on the final build · Super Admin selected a country and acknowledged the simulated 409 before publishing another list. Admin and Counselor document queues displayed the same three labels. Student behavior was verified by API and model tests. Branch Head, Partner, Telecaller and Accountant coverage comes from the automated suite. This was not a hosted or all-portal browser run.
- BUG-51 · studentOtpFlow on QA Hyderabad and QA Vizag. The student could already upload a requested item immediately. The incorrect general lock message was in Counselor → My Students. Updated that explanation only. The opposite counselor is refused, an unrelated document is refused, and student and counselor reads each return one saved document.
- BUG-74 · Document validation regression checks passed locally. Private details omitted.
- BUG-100 · documentWorkflow reproduced optional-only publication and a second live list without warning. Mandatory items are required. Publishing another family for the same country needs confirmation. Tests cover aliases, authorization, confirmation, manual activation and pinned history.
- BUG-31, 34, 104 · step4 checks country selection, missing eligibility guidance and display labels. Reviewed checklist activation, Admin student and counselor details, My Students, both review queues and the student projection. Labels do not write status. The student redesign is unchanged.
- Pending · Hosted verification, installed Android and client acceptance. Real country lists are client-owned (BUG-54). Low issues BUG-14 and BUG-85 remain deferred.

## Step 2 sign-in and sign-up

### PR #75 contact review carry-over · 25 Dec 2026 · dd9bfce

- Admin → Branches → To route. publicIntake.db covers scoped match selection and refusal in both directions, Super Admin visibility, reason requirement, two competing decisions, one audit, owner notification only on link and queue reload. erasure.db checks normalized phone, case-insensitive email and an unrelated review. Both reproduced missing behavior first.
- Node 20 · 1,211/1,211 main and 92/92 student tests, zero skipped. Typecheck and both builds passed.
- The route inventory flagged the new handler. Added an explicit access classification and verified the matrix. Chrome against the local build with mocked responses checked both actions, the empty reason guard and reload. Hosted QA and owner acceptance pending. No schema changes or production operations.

### PR #75 re-review · 25 Dec 2026 · 3b08dfa

- BUG-52 · studentOtpFlow, isolated Hyderabad and Vizag. Staff creation, conversion, bulk assignment, shortlist, request and case message preceded signup. Simulated WhatsApp verification initially left references under the generated identity. Injecting a request update failure now rolls back the lead and conversation. Retry, onboarding and two reads preserve the shortlist and original thread on both sides. The student reads each request and notice once. The counselor retains the assignment. Staff do not receive copies of private student notifications. An unconverted case also retains its earlier notice.
- Ownership inventory · app_records keys user_id, student_id, student_user_id, owner_id, recipient_id, sender_id, receiver_id, studentId, studentUserId, userId, subject_id, applicant_id, profile_user_id, student_ids and additional_data.student_id. This includes lead, profile, application, document, request, shortlist, notification and chat rows. Case messages follow conversation_id. The original staff thread wins when combining conversations. Stable lead IDs, staff actors, timestamps and branch ownership stay in place.
- SQL inventory · student_leads, documents and notifications (user_id), university_shortlists, private_conversations, student_checklists, student_payments and chat_escalations (student_id), private_messages (sender_id and receiver_id), communication_log (student_id and recipient_id), communication_consent (subject_id), alert_queue (user_id and entity_id), chat_supervision_events and chat_escalations (conversation_id). Login credentials and staff audit history are separate.
- BUG-48 · refreshRoutes, authClient and scripts/staff-refresh-browser.mjs. Local Chrome against built assets with simulated responses. Before changes, eight temporary failures redirected and four reload tests passed. After changes, 12/12 passed across Admin, Counselor, Telecaller queue and Partner. Tested 503, disconnected refresh and interrupted reload. Server tests include simulated sleep up to one hour and a temporary lookup failure. No physical sleep or hosted QA.
- BUG-25 · publicIntake tests simultaneous first contacts, changed text, owner notification, unowned and ambiguous matches in To route, and separate contact and IP budgets. BUG-67 · adminEntry checks password focus markup and saved email text. Saved password manager testing remains pending.


- Final verification · Node 20.20.2 on loopback PostgreSQL passed 1,209/1,209 plus 92/92 student tests, zero skipped. Typecheck, web and student builds passed. The final Chrome rerun passed all 12 checks.

### Initial submission

25 Dec 2026 · 1ed7191 on fix/step-2-sign-in-sign-up from a870698 (#74). BUG-135 carried forward for Step 9 only. No migration, dependency, product setting, real message or deployment.

- BUG-48 · refreshRoutes, authClient and publicIntake. Interrupted exchange initially returned 401. Retry, expiry, sign-out, suspension and independent tab tests passed. Concurrent refresh checked for Admin, Super Admin, Branch Head, telecaller, counselor, partner and accountant in Hyderabad and Vizag.
- BUG-52 · studentOtpFlow. Converted case signup previously returned 409. Simulated WhatsApp now links one case on verification with original counselor and branch. Wrong number and existing login rejected in both branches.
- BUG-67 · adminEntry. Credential hints failed on both original pages. Headless local Chrome rendered all three forms with synthetic data and verified blank fields and hints. A loopback stub interrupted refresh across a reload and the browser recovered. No saved-password profile, physical sleep, browser restart or live WhatsApp test. Hosted acceptance pending.
- BUG-25 server · publicIntake and routeMatrix. Both initial public submissions failed before implementation. Duplicate concurrent enquiries now create one record per contact, visible on the receiving queue after reload. Validation and visitor limit tested. Public page unchanged.
- Final Node 20.20.2 loopback PostgreSQL suite 1,207/1,207. Student suite 92/92. Zero skipped. Typecheck and web and student builds passed. Next check normal reload, sleep and restart across staff portals, saved-login behavior in Chrome and real OTP delivery with approved QA numbers.

## Step 1 branches and dates

### PR #74 re-review · 24 Dec 2026

9ad0fd7 supersedes the initial transfer rules below. Migration 029 was edited in place before rollout. No production changes.

- Super Admin transfers record the accepted request, audit decision, notifications and reassignment atomically. Verified both with and without a receiving Branch Head. Admin and Branch Head requests for confirmed cases remain pending until review.
- Permitted first placement works independently of the transfer switch, with an audit entry, receiving notice and immediate caller assignment. Multiple case links no longer block saves. Conflicting branch information is counted without choosing a branch. Audience scope was rechecked in both directions.
- All ten placementReview.db.test.mjs scenarios failed on an isolated copy of 701d529 and passed on the corrected branch. The first full run found an incomplete application test fixture. After correcting it, a new full run passed 1,198/1,198 on Node 20.20.2 and loopback PostgreSQL. Student tests passed 92/92. Zero skipped. Typecheck, web build and student build passed.
- Existing test changes · branchRouting and leadAssignmentAuthz now distinguish placement from approval, including a second-decision conflict. ownership runs the approval race with an Admin requester. workTransfer checks the accepted owner path and preserves the legacy restriction. integrity seeds a conflict for the extra rule. applicationWrites supplies branch context and checks both directions. No original test was skipped. Hosted QA and production inventory remain pending.

### Initial review baseline

24 Dec 2026 · fix/step-1-branches-dates · bd5cbea and bf775ac on 11fe259 (#73). Development only. No hosted changes. Migration 029 sets ownership on saves and moves, permits an unassigned conversation and includes no historical rewrite.

- BUG-39, BUG-43, BUG-44, BUG-64 and BUG-96 · tests/ownership.db.test.mjs checks linked work, staff and audience scope, counselor leave and the stored date and branch across three reads in both Hyderabad and Vizag.
- BUG-105 and BUG-40 · ownership, branchRouting, leadAssignmentAuthz and workTransfer database suites cover pending and declined requests, a separate reviewer, competing approvals (one 200 and one 409), Super Admin notification, recent handovers and one unread student notice. The original document review concurrency case passes after narrowing lock contention. An unplaced conversion keeps its casework in To route.
- BUG-134 · scripts/monitoring-browser.mjs reproduced one false network warning before the fix. Local Chrome checks passed for navigation cancellation, real connection loss and crash reporting across five portals. No live Sentry event was sent.
- Final Node 20.20.2 run with isolated loopback PostgreSQL · 1,187/1,187 (677 s), student suite 92/92, zero skipped. Typecheck, web build and student build passed. Earlier failures included older immediate-transfer assertions, the route inventory, a leave response assertion and unplaced conversion. All passed in the final suite.
- scripts/branch-work-preview.mjs · repeatable read-only QA preview listed two notification mismatches and one unplaced leave request. Repeating it returned the same list. Production counts are unknown without an authorized snapshot or read-only connection. No repair attempted. Live QA and review pending. BUG-42 deferred.

## Step 0 monitoring

24 Dec 2026 · 06c85b8 on fix/step-0-monitoring from main 8ad3760 (#72). Development only. No schema changes, dependencies, deployment, live sends or settings changes.

| Issue | Local evidence | Remaining acceptance |
|---|---|---|
| BUG-117 | scripts/monitoring-browser.mjs forced one error at each of five portal paths using the shared boundary and real browser SDK. Loopback receiver checked one event per path, matching reference and redaction. | Verify actual production projects and Android. |
| BUG-118 | tests/monitoring.test.mjs checks matching response and header references, cause retention and safe responses. Existing operations tests cover SDK scrubbing. | Check an approved test error in Sentry. |
| BUG-119 | tests/integrity.db.test.mjs made three tables unavailable separately. Two non-office branches got failed Admin state reads. Restoring tables and reloading returned only the expected branch lead. | QA checks the displayed error and Retry. |
| BUG-120 | Synthetic send, failed check and late scheduler tick tests. No provider contact. | Confirm routing to on-call and external missed-job monitoring. |
| BUG-121 | Three ten-second samples on one route crossed the five-minute threshold despite unrelated fast traffic. Expired samples excluded. | Review route alerts on representative traffic. |
| BUG-122 | The review run checks nine aggregate alerts together and isolates the null timestamp case in a rolled-back transaction. An unchanged repeat emitted no further alerts. | Review baseline counts with client. No records repaired. |

Initial signal and handler checks failed before implementation. The first suite found a UUID lookup relying on a swallowed exception and policy units relying on failed database reads. Corrected the lookup and supplied explicit empty policy fixtures. The first local browser receiver also needed a newline parser correction. Node 20.20.2 with isolated PostgreSQL passed 1,165/1,165 on the complete rerun, zero skips. Separate student suite 92/92. Typecheck, web and student builds passed. Five local browser crash probes passed.

The 23 Dec UAT preservation list was reviewed. The suite does not replace live workflow QA or client acceptance. [Monitoring inventory](observability.md#step-0-coverage).

### PR #73 review · 82cf39e

The original PATCH test failed on a legacy ID. The missing-date query counted three dated rows. After correction, unknown msg-123 and 12345 return 404. An assigned counselor can edit the JSON-only message and read the change back. The other branch receives 403. A normal jsonUpsert gives zero missing dates and setting the column null gives one.

Reviewed 60 readOr call sites, excluding the helper definition. This is a static review. The focused tests exercise representative cases.

| Location | Reads | ID and follow-up checks |
|---|---:|---|
| counselor.mjs | 13 | Counselor aliases, app records, student leads, documents, requests, private conversations and messages. SQL lead write requires a matched SQL row. Message read and edit now compare id as text. The mark-read update compares thread and recipient as text. |
| core.mjs | 12 | Accounts, roles, counselors, memberships, referrals, activity, state, assignment and lead lookups. Text account and JSON keys, scoped branch UUID arrays, or unfiltered reads. |
| cases.mjs | 8 | Student email, counselor aliases and favorites. Text IDs, email or JSON lookups. |
| documentSetup.mjs and four document helpers | 14 | Setup, master, countries, counselors, country approvals, upload authorization, checklists, requests and staff-only visibility. JSON keys or list reads. |
| reminders.mjs and whatsappService.mjs | 4 | Document requests, files and leads. List reads. |
| dataPolicy.ts and studentAuth.ts | 9 | Lead ownership, documents, file paths, roles, counselor IDs and registration settings. Text comparison or text arrays. |

Node 20.20.2 passed 1,171/1,171 including the 17 focused checks, plus 92/92 student checks. Zero skips. Typecheck, web build and student build passed. The synthetic 360 by 740 Chrome probe checked centering, width, Reload target and matching scrubbed SDK reference for Admin, Counselor, Telecaller, Partner and Student. One event per portal went to the loopback receiver. The job and message tests exercise redaction and repeated reporting. Failed session and scope lookups each produce one cause, a safe response and no access. No hosted alert delivery was tested.

## FINAL-LAUNCH

23 Dec 2026 · Release baseline fcbfbcd, confirmed against GitHub main. Deployment reported by release lead. Earlier entries are historical snapshots.

| Merged work | PR and main commit |
|---|---|
| JOURNEY-2 and CSP | #58 73ef452 |
| LAUNCH-A | #62 e271cd6 |
| Documents V2 | #61 ca09284 |
| Student redesign and launch | #64 b530270 and #67 70d8d9a |
| Super Admin switches | #63 9301b93 |
| LAUNCH-B and cleanup guards | #65 4b78a8a and #66 bab8a97 |
| Public redesign | #68 77180ec |
| Staff fixes and branch routing | #70 18b2a84 |
| Student fixes, branch picker and password recovery | #71 fcbfbcd |

[Release CI](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51244852128) produced signed APK and AAB 1.0.2 (3) from fcbfbcd. Both signatures verified locally against the existing certificate. This build predates the two fixes below. Public checks returned HTTP 200 for health, readiness, branches, privacy, terms and deletion. Three branches exposed only id, name and city. Privacy returned report-only CSP. Review Sentry CSP reports and server logs for a week after launch before enforcement.

Development on fix/final-launch from fcbfbcd, no migration or production change.

- 07045d5 adds a rate-limited public GET /__auth/recovery-options with 60-second HTTP cache lifetime. The student form waits for usable methods and offers WhatsApp support if neither is available. Existing 404 and 503 handling remains.
- 3573920 includes the alphabetically first matching active programme name, one row per university. Search still checks name, course and specialisation. University-only matches do not display a programme.
- Node 20.20.2 clean npm ci, typecheck, web build and student build passed. Isolated loopback PostgreSQL first run 1,153/1,154. The unauthorized counselor call returned 500 instead of 403 during parallel builds. Cause unconfirmed. The file passed 5/5 alone and the entire repeat passed 1,154/1,154 with zero skipped. No counselor logic or assertions changed.
- The separate redesign suite initially passed 91/92. Its static reset test required email before availability was known. f4b04ac asserts the loading state and absence of both choices. Repeat 92/92. Combined 1,246/1,246 across the two suites. Synthetic Chrome walkthrough passed 159 checkpoints including both, either and neither recovery option and 404/503 fallback. Actual provider delivery remains untested.
- [Open decisions and verification owners](GO-NO-GO.md). No live reset, provider configuration, cleanup or document repair performed.

## BUG-09 review

23 Dec 2026 · Development commit 2827f99. Migration 028 protects the existing active Head Office designation from migration 004. Check for duplicate or inactive designations before rollout. No production migration or backfill ran.

- referralAttribution.db.test.mjs verifies jsonUpsert, signup and partner fallback agree. Onboarding audits one unique city match for an unconfirmed default and preserves confirmed and explicit placements.
- Clean npm ci, Node 20.20.2 and isolated PostgreSQL. Focused tests passed 73/73. Full suite passed 1,154/1,154 with zero skipped. Typecheck, web and student builds passed.
- [Android CI](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51217141131) passed on fix/qa-bugs with pinned SDK tooling. Signed [APK](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51217141131/artifacts/17613239553) and [AAB](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51217141131/artifacts/17614892386) verified. UI-1 browser acceptance and a release rebuild from merged main remain separate.

## BUG-09 routing

23 Dec 2026 · fix/qa-bugs from 3fc1d2c · [implementation 2e203b2](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/2e203b26ede88f80222ed2aba16a3ba8a3318161). Supersedes dbe52ac. Review pending. No deployment or production operation.

- Migration 028 adds explicit Head Office designation, provenance, confirmation and a unique overdue reminder. No new branch or automatic Head Office selection. Conversion retains placement. Role-scoped changes require a reason and clear out-of-branch owners.
- branchRouting.db.test.mjs covers active choices, normalized city matching, default and staff placement, both review actions, HYD/VZG move permissions, strict assignment, alert uniqueness and preview/apply guards. Only synthetic rows were used. referralAttribution.db.test.mjs covers source persistence. studentOtpFlow.db.test.mjs checks simulated Meta signup through six handoffs. dataApiRecordTypes.db.test.mjs verifies generic writes cannot move a record.
- Earlier runs exposed a PostgreSQL parameter type error, a city suggestion masked by the existing default ID, generic API scope-check order, unclassified routes and obsolete post-signup selection tests. Corrected and rerun. The focused routing and Admin scope run passed 25/25.
- Clean Node 20.20.2 install with npm ci --include=dev. Final NODE_ENV=test npm test passed 1,152/1,152 in 848.97 seconds with zero skipped on disposable loopback PostgreSQL. npm run typecheck, npm run build and npm run build:student passed. History regenerated with scripts/delivery-history.py.
- Pending browser acceptance, UI-1 signup picker and retirement of the old student change UI. Verify Head Office selection and review with real branch memberships before rollout. No production backfill, live alerts or client acceptance claimed.

## OPS-A clean installation

**21 December 2026 · OPS-A install correction · 7387c35.** Local development only. Node 20 clean install and web build passed with Capacitor postinstall enabled. No feature status or client acceptance change.
Started clean at 6f92e37 on fix/student-atomic-intake. Exact browser, Node and React Sentry versions are 10.76.2. In a fresh temporary directory without node_modules or UPDATE_SENTRY_CAPACITOR, Node 20.20.2 and npm 11.12.1 installed 849 packages with npm ci --include=dev. Capacitor 4.6.0 check-siblings exited 0. npm run build passed in 68 seconds. Both package file hashes matched. Docker unavailable, so only the equivalent build steps ran on Windows. No application tests rerun. Helmet 9 declares Node 22 or newer. npm reported 15 moderate, six high and one critical advisory across the install. Review separately. Source map alignment is queued for OPS-B. Next check is independent clean install before promotion.

## OPS-A review

21 December 2026 · [fb062f1](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/fb062f1) · clean dev start 1b55852 compared to main 200b2f4. All portals, Node and Android. No business migrations or production changes.

- Supersedes the production marker prerequisite below. An unmarked production database warns. Cross-environment markers fail. PR previews follow staging checks including recipient restrictions.
- Application logs retain redacted Pino messages without replacing global console methods. Error diagnostics include scrubbed stack frames and route context. A slow alert identifies the slowest sample. Expected 4xx and aborted requests avoid the popup.
- Node 20.20.2 and isolated PostgreSQL 16 passed 1,099/1,099 without skips. Final focused checks passed 25/25 separately after adding slow sample coverage. In-memory SDK transport retained the endpoint and excluded test personal data. Typecheck, web, student and Android SDK 36 Java compilation passed. Vite warned about the student chunk size.
- Initial builds exposed both public project identifiers in the Vite environment. Rebuilt with synthetic DSNs and verified only the correct one in each output. Private build generated 229 hidden maps and cleanup left zero. Actual GitHub upload, Sentry ingestion, physical crash test, visible browser and owner approval pending. Follow [Shiva's deployment order](environments.md). No merge or deployment.

## OPS-A

21 December 2026 · [7617468](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/7617468cdff57cb7a15681404ba87f3f6efc5274) · Development only. Clean checkout at 726f5c8 advanced to 7fe6700 and the supplied PR #54 baseline 200b2f4. No merge or deployment in this batch.

- Every web portal and student Android share error references and scrubbed reporting. Added structured request logs, readiness, startup database marker checks, staging recipient restrictions, alert signals and a separate encrypted backup cron. Documents remain in Postgres. No business migration.
- Node 20.20.2 with isolated PostgreSQL 16 passed 1,093/1,093, zero skipped. The Windows shell needed explicit test files. A later in-memory Sentry check caught an email canary in a separate session envelope. Session integrations are disabled and the transport filters envelopes. The final focused run passed 20/20 including the new transport regression. Counts overlap and the full run did not include that last test.
- Typecheck and web and student builds passed. Android SDK 36 debug Java compilation passed with temporary Gradle output outside OneDrive after the first build directory was locked. Five Python backup tests passed with simulated subprocess, storage and webhook behavior.
- Next gate is owner review and isolated staging verification. Configure [database markers](environments.md) before deploying. Confirm [alerts](observability.md), mobile device and browser references, webhook delivery and a real encrypted test copy. [Backups and recovery](backup-recovery.md) remain unprovisioned by this batch. Restore rehearsal belongs to OPS-B. No hosted delivery, uptime, client acceptance or restore result inferred.

## JOURNEY-3 verified

21 December 2026 · Production catalogue verification supplied by the owner with the PR #54 update. **11 countries, 2,475 universities and 189,899 programs.** Closed in the release order. No production query or reimport performed by Codex.

## 19 December 2026 · F1–F3 and D1

Started clean at 6a6eac0. F1 (77202d7) limits referral rows to a name and the permitted overall stage. Detailed student progress is unavailable to partners even with the old detail flags enabled. F2 (8f60c84) excludes unasked library items until activated. Both branches tested the mandatory Resume alongside a country checklist, refusal of submission and stopping the request. F3 (b02361f) groups scoped lead IDs by account and keeps same-name people separate.

D1 removed 99 legacy files containing 37,360 lines. No exclusively legacy server route was identified. The student App chunk measured 2,040.42 kB before and 1,594.59 kB after (519.93 to 382.28 kB gzip). These are Vite production-build chunk sizes, not total page downloads. The chunk still exceeds the 1,200 kB warning threshold.

Full isolated PostgreSQL regression passed 980/980 in 217.44 seconds, zero skips. Typecheck and build passed. No schema changes or deployment. Visible QA remains pending.

## 19 December 2026 · S1–S7 · [Simplified feature status](feature-status.md)

Clean start at 8adad2e. Implementation through 369aa58. Staff menus retain only the Salary preview for counselors and telecallers. The legacy staff dashboard redirects to mapped Admin screens or Admin home. The student dashboard alias remains available to students. No new screens, schema changes or changes to release blocks. Partner referral visibility remains the known Q13 issue.

Isolated PostgreSQL suite passed 980/980 in 94.63 seconds, zero skips. Typecheck passed. Build passed in 9.90 seconds with a chunk-size warning. Tests cover hot-to-cold alert retirement, scoped converted names without contact details, budget units and redirect mappings. The generated table was reproducible. Visible browser checks and client acceptance remain pending.

## 18 December 2026 · Student record and [feature audit](feature-status.md)

Development started clean at 16a709b. A1–B5 through cdc7aca cover the academic summary, required counts, shared initial loading, tab selection, role screens and deferred routes. No schema migration or branch enforcement change. The first full run exposed two access matrix failures after salary was blocked. Restoring the handler's branch check alongside the Phase 2 block resolved both. The final isolated PostgreSQL run passed 978/978 in 67.43 seconds with no skips or cancellations. Typecheck passed. Build passed in 12.79 seconds with a chunk-size warning. Regeneration produced the same report twice.

The route audit checked source and automated tests. It does not establish visible acceptance of every workflow. Compare the saved summary, checklist count, first-load network requests and one-click tabs in a browser. Confirm runtime switches and role menus before release. No deployment or client sign-off.

## 18 December 2026 · R3 items 5–21 · Development dc93db5

Base d9bd1aa. Local PostgreSQL with synthetic data only. Final clean run passed 973/973 in 67.75 s with zero skipped or cancelled. Typecheck passed. Build passed in 12.93 s with a chunk-size warning. The first full run caught two obsolete HR inheritance assertions. The updated launch checks require explicit opt-in. Ready for visible browser check.
Migration 016 adds a partial unique index for reminder delivery. No existing rows are removed. Staff feed refresh reconciles due items. Explicit role HR flags override the default off. Leave STUDENT_WHATSAPP_UPDATES unset for Release 1. OTP remains independent.

Check Admin and Counselor against the same branch and filters in a visible browser. The stage-only conversion predicate differed. The specific reported Railway student and production timings remain unverified. Check T08, T09 and T10 including rejections, replacement, stale alerts, consent, deep links and locked uploads. Client confirmation of the mandatory extras default remains open. No production or client acceptance claimed.

| Item | Commit | Change | Files |
|---|---|---|---|
| 5 | [6449045](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/64490450c1243101b4ad09f2b2e3372ab7115ecf) | show actual application stage on counselor cards and profiles | `src/portals/counselor/counselor/MyStudents.tsx` |
| 6 | [6b82177](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6b821775a6cacd64e6ca968a4a15a18a8a74f412) | hide visa and enrolled stages in release one | `src/portals/admin/admin/StatusVocabulary.tsx`, `src/shared/components/StatusBar.tsx` |
| 7 | [2cdb163](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/2cdb163fa800ddbb7e2b2693fefa9e400d8a123e) | serialize duplicate name checks by normalized country scope | `server/lib/documentName.mjs`, `server/routes/config.mjs`, `server/routes/core.mjs`, `server/routes/counselor.mjs`, `server/routes/documentSetup.mjs`, `tests/documentWorkflow.db.test.mjs` |
| 8 | [7d84ea7](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/7d84ea790941b80c00916dda6bececf4fb0ddc7a) | request each missing required document once | `src/portals/counselor/counselor/MyStudents.tsx` |
| 9 | [ef47107](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/ef471074b4b9566d65de106f565ab1c0b351235f) | offer only matching published versions for activation | `server/routes/config.mjs`, `src/shared/components/StudentChecklistPanel.tsx` |
| 10 | [950439b](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/950439b1de43f4b6be076e4c314d8fc65d1ed4c4) | reuse the student degree choices in checklist setup | `src/portals/admin/admin/ChecklistBuilder.tsx`, `src/shared/AcademicDetails.tsx` |
| 11 | [5afce26](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/5afce2629b0a77e1619717349c109a211a9d0c49) | retire obsolete calling banners without hiding student assignments | `server/lib/alerts.mjs`, `tests/alertLifecycle.db.test.mjs` |
| 12 | [b099fa8](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/b099fa8dfd2eb252f077507d025b380eff371e93) | recognize stage-only conversions in the scoped Admin student list | `src/portals/admin/lib/utils.ts` |
| 13 | [6d9bd31](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6d9bd3154ddf4c05fb546bf045c7ff9ebb42be76) | require explicit counselor and telecaller HR flags | `server/lib/hrSwitch.mjs`, `tests/hrSwitch.test.mjs`, `tests/launchContract.test.mjs` |
| 14 | [c571d05](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c571d056ddfdd10d0558db04779d13dfe10284f8) | separate checklist country and academic fields explicitly | `src/portals/admin/admin/ChecklistBuilder.tsx`, `src/portals/counselor/counselor/MyStudents.tsx`, `src/shared/components/StudentChecklistPanel.tsx` |
| 15 | [b00321d](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/b00321d5b4b5d0798336b5f044a8d669a9e879f2) | use URL as the single student tab state including checklist links | `src/portals/admin/admin/Studentdetail.tsx` |
| 16 | [d185fd4](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/d185fd47de291355227a697b697553fac63094d0) | share transactional review and rejection sync, retain counselor checklist approval | `server/lib/documentReview.mjs`, `server/lib/studentRequirements.mjs`, `server/routes/core.mjs`, `server/routes/counselor.mjs`, `src/portals/admin/admin/Studentdetail.tsx`, `tests/branchCoverage.db.test.mjs` |
| 17 | [946012f](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/946012f0ad8227d826d197bfa1178f6fed8c18cf) | show Documents setup for scoped Branch Heads | `src/portals/admin/admin/AdminLayout.tsx` |
| 18 | [fbeeb01](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/fbeeb010775008ec3ba65202a684940f20cd3f83) | prove mandatory named documents and requests block university submission | `tests/applicationWrites.db.test.mjs` |
| 19 | [acea039](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/acea03990bfb158054f18ce5435c0e6e11e1a2c7) | show recommendations first and select actionable next steps using upload permissions | `server/lib/studentRequirements.mjs`, `server/routes/config.mjs`, `src/portals/student/components/dashboard/student/StudentDashboard.tsx`, `src/portals/student/lib/crmApi.ts` |
| 20 | [6004f3f](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6004f3fb4755be70c2186ac3224f96062722e231) | reconcile scoped calling, review and consent reminders on staff feed | `server/lib/alerts.mjs`, `server/migrations/016_staff_reminders.sql`, `server/routes/config.mjs`, `tests/alertLifecycle.db.test.mjs` |
| 21 | [dc93db5](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/dc93db5e2521890b453b08b807a7ecca83f83626) | default student WhatsApp updates off, keep verification independent | `server/lib/automation.mjs`, `server/lib/studentUpdates.mjs`, `server/lib/waSend.mjs`, `server/lib/whatsappService.mjs`, `server/lib/whatsappStore.mjs`, `server/routes/cases.mjs`, `server/student/whatsapp.ts`, `tests/studentUpdates.test.mjs` |

**Cutoff 18 December 2026 · India time.** A dated observation belongs to its tested version and environment. Reproducing the same symptom on another version requires a separate entry. The developer handoff and client guide are generated from different evidence levels.

## 18 December 2026 · D1 Admin guide and document workflows

Documentation only. The clean development checkout advanced from 7e8c73d to [bc4c1cc](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/bc4c1cc), the same baseline as main after [PR #40](https://github.com/rajeshvarma-git/FlyMasters-Latest/pull/40). The [Admin guide](admin-features-guide.md) covers 16 menu entries, seven roles, two document and submission diagrams, client inputs and an ongoing evidence tracker. No portal, database, branch setting or deployment changed.

- Compared [menu visibility](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/src/portals/admin/admin/AdminLayout.tsx) with [configuration and activation](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/routes/config.mjs), [setup permissions](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/routes/documentSetup.mjs), [upload exceptions](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/lib/documentUploadAuthorization.mjs), [communication controls](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/routes/comms.mjs) and [submission checks](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/lib/applicationWrites.mjs).
- The [Admin review](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/routes/core.mjs#L3686-L3725) and [counselor review](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/bc4c1cc/server/routes/counselor.mjs#L984-L1032) differ on rejection reasons, concurrent decisions and checklist synchronization. Compare both paths during T09. Confirm whether university extras need to block T08 submission independently.
- D1 validation covered both Mermaid diagrams, local guide links and anchors, table widths and all 16 menu entries. No application tests or browser sessions were run in this documentation batch. Prior test evidence remains dated to its original revision. Visible T08 and T09 checks and client sign-off remain open.

## 18 December 2026 · R3 items 3, 1, 2 and 4 · development only

Started on fix/student-atomic-intake at aaa13f5 against main 4a3fa78. The checkout had six modified files and a draft 013 migration for approval evidence. Reviewed and incorporated that work. [Design](engineering.md) and [client tracker](admin-features-guide.md#status-tracker).

| Order | Implementation | Evidence and next check |
|---|---|---|
| 3 · Approval | aed8f1c | Both branches refuse manual acceptance and zero-file submission. No completion from a legacy status alone. Assigned counselor review checks storage. Admin or Super Admin waiver requires a reason and transactional audit. Repeat visibly with both roles. |
| 1 · Counselor state | 40013ac | Server applies assignment and branch filters before transferring records. One shared refresh timer, focus refresh and request-level diagnostics when PERF_LOG=1. Check production latency separately. |
| 2 · Requirements | fdadcc5 | Pinned item metadata, setup mapping, country grouping, single calculation for three portals and submission. Mandatory extras and requests included by the provisional owner default. Preserve the client decision as pending. |
| 4 · Academics | f4804e9 | Assigned counselor and Admin edits synchronize profile and lead using the profile lock. Stale changes and out-of-scope users refused. Next degree required even for direct conversion. Verify legacy records and the conversion prompt visibly. |
| Follow-up | 9b48421 | Recheck waiver authority, refresh staff summaries and use assigned leads for counselor checklist lookups. |

### Local timing comparison

One assigned lead plus 8,000 unrelated synthetic records spread across eight data types. Direct handler calls on a disposable local PostgreSQL database. One first call followed by five repeats per endpoint. Milliseconds, no HTTP transit, browser rendering or production load. Admin and inbox are comparison measurements. Local run-to-run variation means these values do not establish Railway performance.

| Endpoint | Before first | Before repeats | Before median | After first | After repeats | After median |
|---|---:|---|---:|---:|---|---:|
| Counselor state | 870 | 348, 245, 236, 243, 247 | 245 | 163 | 7, 77, 6, 5, 4 | 6 |
| Admin state | 409 | 309, 345, 309, 369, 263 | 309 | 232 | 85, 79, 76, 94, 70 | 79 |
| Case inbox | 12 | 8, 8, 7, 8, 8 | 8 | 5 | 3, 3, 4, 3, 3 | 3 |

### Migration rehearsal and verification

Dry run on a synthetic fixture before applying 015 to the test suite. One existing master plus 24 setup rows yielded 22 masters total, 21 distinct mapped items, 24 retained source IDs, three duplicate merges and zero conflicts. Rolled back. The permanent dry-run test repeats mapping and checks that example document, request and version records survive. This is not an inventory of the Railway database. Check actual counts, conflicts and file links on a disposable copy before rollout.

Two isolated PostgreSQL runs passed 972/972, zero failures, skips or cancellations. Final run at 9b48421 took 173.81 seconds. Typecheck and Vite build passed after correcting a duplicate declaration in the Admin screen. Ready for visible browser check on a reviewed build.

### Found during R3 — not fixed

No production data or settings were inspected or changed. The remaining R3 brief is outside these four items. Visible T08 and T09, actual migration reconciliation and final client acceptance remain pending.

## R3 baseline · 18 December 2026 · release blocked

At 4a3fa78 the isolated PostgreSQL suite passed 969/969, typecheck and build passed. A separate temporary test using the application fixtures reproduced a defect outside those assertions in Hyderabad and Vizag. The counselor item handler accepted a waiver without a reason and then accepted a manual approval. With zero documents the application reached university submission. This supersedes earlier readiness for T08/T09. Retest both after repair.

Local handler timings in milliseconds, first call then three repeats on small synthetic fixtures. Hyderabad counselor state 180 then 6/53/47, Admin state 58 then 8/5/7, inbox 4 then 4/3/3. Vizag counselor state 121 then 4/61/55, Admin state 58 then 6/8/7, inbox 4 then 3/3/3. These exclude browser and network time. Owner reports Railway counselor state 19 seconds then 2–6 seconds and inbox 2.7 seconds. No production verification or migration performed. Design 468843f precedes implementation.

## Source register

| Source | Use and limitation |
|---|---|
| [CRM Portal role definitions](https://docs.google.com/document/d/13-2lXIlKsB-HHuocBf5bYhePHwr5UFSX/edit?usp=drivesdk&ouid=110006050793238486613&rtpof=true&sd=true) | Original business roles, permissions, workflows and expected student experience. Reviewed against the local role document. See the [scope register](requirements.md) for exceptions |
| [Daily Development Control](https://docs.google.com/spreadsheets/d/15VmoQvxg_WZ4A-_kDSLRKFWexz0iFmALaav21uvUHkc/edit?usp=drivesdk) | Earlier separate repositories and review history from 31 August through 25 September. Recorded the counselor source as inaccessible. This is a management snapshot |
| [Beginner architecture and feature flow](https://docs.google.com/spreadsheets/d/1iA1e-Y8dRC9vIfu3K0J7_h-s69onyoZJge7A3j-Fik4/edit?usp=drivesdk) | Early gap analysis. Ratings predate the integrated platform |
| [Testing sheet](https://docs.google.com/spreadsheets/d/1BhaAEDH-t4nJx6b09JemafGDmapjfKC7WCgTcK1c1P4/edit?usp=drivesdk) | Client feedback and reported defects. Reproduce on a named revision before classifying a fix |
| [Student Architecture Control](https://docs.google.com/spreadsheets/d/1-BvvoYzjuIEPLEvDa83ZH89h2ciw0mHA/edit?usp=drivesdk&ouid=110006050793238486613&rtpof=true&sd=true) | 11 December baseline, 28 scope items, 14 acceptance scenarios and change control |
| [Repository handover](../archive/2026-12-handover/00_START_HERE.md) and [student baseline](../archive/2026-12-delivery/student-architecture-baseline.md) | Preserved historical contracts. Later decision entries qualify older open gaps |
| [Student progress](../student-progress.md), [cross-portal checklist](cross-portal-checklist.md) and 17 December Login Journey QA | Local evidence and browser observations summarized below. Raw login records and credentials stay outside Git |

Connected originals retain their own access permissions. The [history index](history.md) covers every commit reachable from the recorded integrated development revision. It excludes unreachable, deleted, unmerged and earlier independent repository history. PR numbers are taken from explicit titles. Review comments, CI results and uncommitted work require separate evidence.

## Change timeline

Each short revision is searchable in the [linked diff index](history.md). Earlier entries describe work found in history, without inferring current acceptance.

| Date | Revision or source | Change and why it mattered |
|---|---|---|
| 31 Aug–25 Sep | Daily Development Control | Separate Admin, Student and Telecaller reviews. Counselor repository access was unresolved. Treat earlier blockers as historical |
| 21–23 Sep | ae46864, fcd678c, a53f40c, 1f062b0, 2b6240b | Unified platform and staff entry, branch access, partner and finance workflows, accountant directory isolation |
| 28 Sep | 5eb956c, 1f49f35, fc41080, 027b05a | Connected student conversation and document screens, WhatsApp and manager-controlled assignment |
| 5–18 Oct | 9a0fd9e, 08afb28, 178084f, 95e0695 | Responded to testing feedback on invisible leads, chat isolation, application status, checklist targeting, counselor calling and document approvals |
| 29–30 Oct | 649ff20, 3b4eb0e | Protected role elevation and checked staff identity before issuing a token |
| 2–10 Nov | 568e367, a8716cd, cb03360, 4167918 | Telecaller account tools, audited deletion and recovery, session renewal |
| 25–29 Nov | d17fde5, 4dd1a1d, abb2cec, cdaf0de, 96ae1a2 | State read timing, counselor refresh costs, initial transfer approvals, receiver selection and role consistency |
| 11 Dec | Architecture Control and handover | Formal student baseline and acceptance register. Only source baseline closed in workbook |
| 13 Dec | 0cd5e31, a9c4684, b372cb5 | Verification-first intake, atomic profile and lead updates, staff field separation and signed simulated delivery checks |
| 13 Dec | 475a8bc, 413d722, fa490f8 | Degree and subject ranking, preference order and authorized staff readers |
| 13 Dec | 609a303, 774d23e, 746487f, 6c7c9e6 | Transactional conversion, separate waiting queues, alert lifecycle and consent-based application start |
| 14–16 Dec | 620a9f9, 51629c9, 793d5d7, 2cfe593, 4036752 | Reproduced handoff regression, guarded ownership, retained caller history and closed early student navigation through the advisor gate |
| 17 Dec | bdbe9ec, f72a5c1, 7c510a1 | Consolidated assignment delivery and checked same and different counselor handoffs. Fresh identity testing exposed a separate failure |
| 17 Dec | ef5954f, 6385291 | Fixed scoped dashboard reads that could synthesize another case. Confirmed checklist activation and individual document permission are separate |
| 17 Dec | d39fd7f, b8617e5 | Permanent membership editing and controlled lookup with a limited read-only grant |
| 17 Dec | d5686fb, a79c60e | Approved formal transfer, reversal, temporary leave coverage, expiry, revocation and activity monitoring |
| 17 Dec | 6e1fb39 | Last recorded development evidence before consolidation. No release authorization |

## What was tested

| Date and revision | Environment and exercise | Outcome | Residual risk |
|---|---|---|---|
| 13 Dec · cfd1a3a and 774d23e | Isolated PostgreSQL 16 baseline and development | 886 and 913 passes respectively, no skips | Different revisions |
| 13 Dec · compared with 6c7c9e6 | Simulated provider, 12 sequential local runs after warm-up | Median verification 27.7 → 11.1 ms. Request code 8.9 → 4.1 ms. Signup 36.9 → 38.2 ms and chat answer 10.7 → 11.3 ms | No browser, network, provider or concurrent load. See [timing record](../student-progress.md#local-timing-check--0203) |
| 17 Dec · 7c510a1 | Prior live QA with Super Admin, manually entered cases in Ameerpet and Kompally | Final ownership observed for three paths. One case needed retries, a session warning appeared and source labels were wrong | No fresh live signup, scoped Admin or live OTP proven. No production work during this review |
| 17 Dec · 7c510a1 → ef5954f | Repeated fresh signup and foreign-branch cache reads locally | Before fix, duplicate identity appeared in six of six. After fix, all six handoffs checked with caching off and four-second cache including expiry | Do not assume historic duplicates were repaired |
| 17 Dec · b1e50d4 | UK Masters transcript and negative controls | Activation alone blocked uploads. Authorizing one type left a second student blocked. Revocation closed access | T09 browser and file review pending |
| 17 Dec · d39fd7f → b8617e5 | Membership races, forced audit failure, masked lookup, access retries and revocation | Recorded 956 then 957 suite passes | Live access configuration unverified |
| 17 Dec · d5686fb | Lead and student transfers in both directions, role sessions, rollback, reversal and alerts | 958 suite passes and 31 focused final checks | No visible transfer sign-off |
| 17 Dec · a79c60e, recorded in 6e1fb39 | Coverage, permissions and expiry. Initial route metadata regression corrected | 959 suite passes, no skips, 44 focused passes, typecheck and build passed with bundle warning | Browser controls, expiry while idle, hosted CI, external provider and owner acceptance open |

These are recorded runs, not additive totals. No application tests were rerun during this documentation review.

### Two-branch test matrix

| Caller → counselor | Hyderabad | Vizag | Browser proof on candidate |
|---|---|---|---|
| Telecaller → counselor A | Local pass | Local pass | Pending |
| Counselor A calls → A counsels | Local pass | Local pass | Pending |
| Counselor A calls → B counsels | Local pass | Local pass | Pending |

In each run compare user ID, email, lead ID and branch before and after conversion, retry and cache expiry. Check scoped Admin, unrelated Admin, Super Admin, Branch Head, caller, counselor, Student and referred Partner. Check Accountant routing only when payments are involved. Do not combine the earlier Ameerpet and Kompally observations with the Hyderabad and Vizag test matrix.

## Open defects and verification questions

| Observation | Evidence or next discriminator | Related gate |
|---|---|---|
| Manual leads labeled Self sign-up | core.mjs writes telecaller_manual. [leadSourceLabel](../../src/portals/admin/lib/utils.ts) previously inferred signup from user_id. Fixed in 4c93048 with source-label tests. Compare manual, direct and referred leads on list, alert and detail | T01–02, T07 |
| Call saved while form still busy. Assignment queue cleared before owner appeared | Time write response and subsequent refresh separately. Compare committed owner, client cache and one audit event before retrying | T06–07, T12 |
| Sign-in warning beside converted count | Reproduce with fresh staff session, slow response and renewal. Cause unknown | T07 |
| Existing duplicates or old alerts | Inventory by stable identity and branch. Separate dry run and approved repair. No backfill performed | T10–13 |
| Browser restrictions | Earlier local navigation was denied before login. Use an approved environment and session. Record blocked runs separately | T01–14 |

## Decision register

| Recorded by 17 Dec | Decision | Affected work | Acceptance state |
|---|---|---|---|
| Owner clarification | One advisor experience from signup through verification, questions, confirmation and ongoing help | S02–08, S21 | Provider and mobile proof open |
| Owner clarification | All counselors may call. One primary counselor after manual assignment. A former caller keeps personal history | S16–17 | Local scenarios passed, T07 open |
| Owner clarification | Super Admin may use exceptional conversion or selection, with distinct alerts and audit | S16–17, S22 | Business direction confirmed, exceptional walkthrough open |
| Owner clarification | Use the listed reason or free text. No mandatory follow-up schedule supplied | S16–17 | Verify UI options. No invented deadlines |
| Owner deferral | Future intake automation and split performance scoring | Outside current acceptance batch | Deferred |
| Engineering defaults | Limited lookup and read access, 30-day same-role temporary cover | T07, T11 | Client confirmation outstanding |

## Effort and acceptance

November shows the most recorded activity with 146 commits on 18 distinct author dates. Server files changed in 168 non-merge commits after import, tests in 119, Admin in 82 and Student in 46. Categories overlap. Historical hours are unknown. Track actual investigation, implementation, QA and rework minutes with their source from this point forward. Separate waiting time. Never use commit counts for billing or developer rankings.

**Current acceptance record** · No approved release candidate, client training completion or deployment decision is recorded here. Each future decision needs a scenario, exact build, environment, demonstration date, client representative, result, exception and evidence reference. Keep personal data and private transcripts out of Git.

## 17 December 2026 IST | Phase 1 | T01-T05

Started clean at 0eb4fdc on fix/student-atomic-intake against main 7c510a1. [Implementation 4c93048](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/4c93048) changes the student chat API, advisor retry handling and Admin source labels. Previously the field could return to confirm after an edit and an old answer could match. Missing retry metadata could also skip turn checks. See the [training flow](client-guide.md) and [API contract](engineering.md).

**17 December 2026 | Phase 1 | [4c93048](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/4c93048)**

- [x] Hyderabad and Vizag each passed two direct signups and one partner signup through conversion via local HTTP. Case-insensitive signup retries were rejected. Each journey retained one profile and lead, the same conversation and the expected referral visibility.
- [x] Simulated WhatsApp delivery, failed send, wrong and expired codes, resend and verification retries. Protected student data stayed locked before verification and during intake. Both referred students signed back in at each question, edited UK to Canada and confirmed only the revised summary.
- [x] Admin source label tests preserve manual origin after account linking. Partner checks found one captured referral per referred case and none for direct signup. The unrelated partner saw none of these cases.
- [ ] T01-T05 acceptance remains open. Use an approved test browser and provider to check direct links, interrupted OTP, mobile refresh, two tabs, manual labels across screens and a signed receipt for one real test code. No production or live delivery in this run.

The first new partner fixture reused one SQL parameter for UUID and text. Separate parameters fixed the fixture. Focused studentOtpFlow.db, referralAttribution.db and leadSourceLabel passed 10/10. Full regression passed 960/960 with zero skipped on disposable loopback PostgreSQL 16. Typecheck and build passed with a bundle size warning. The final input reset change was typechecked and rebuilt. No hosted CI, browser, provider or owner sign-off claimed. No measured effort recorded.

**17 December 2026 | Phase 2 | Stage 04 | [c20a3a3](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c20a3a3)**

- [x] T06 in Hyderabad and Vizag. Each branch exercised a telecaller and counselors making calls, a stale student form, two competing saves, two identical retries, a failed second write and recovery. The student and home Admin saw the winning choice. The other branch's ordinary Admin could not see the case.
- [x] Direct and partner journeys retained one profile and lead per student. Repeated destination entries collapsed to UK and Canada. Completed BTech and intended Masters remained separate. Profile retries added no chat messages.
- [ ] Verify mobile and desktop conflict messages and recovery after an actual lost response. Repeat staff and student refresh on the same candidate. T13 remains open for historical counts, old links and restore rehearsal. No production data was used.

Started clean at 3498a32 on fix/student-atomic-intake against main 7c510a1. Previously an older form could overwrite a caller edit, destination duplicates survived and UTC conversion could shift a local birth date. See [profile workflow](client-guide.md) and [API contract](engineering.md).

Focused studentAtomic, studentHandoff, counselorCalling.db and studentOtpFlow.db passed 18/18. Full suite with student HTTP readback passed 960/960 on disposable PostgreSQL 16 with zero skips. The test injected a lead constraint failure and replayed requests after success to model a lost response. Calendar round trips including leap day passed in Kolkata, Los Angeles and Auckland. Typecheck and build passed. No hosted CI, live messages, browser acceptance or measured effort recorded.

**17 December 2026 | Phase 3 | Stages 05 and 06 | [c8748c2](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c8748c2)**

- [x] Hyderabad and Vizag, three synthetic journeys each. The active UK and Canadian Masters programs matching the chosen subject appeared ahead of a country-only suggestion. Excluded an inactive school, an unrelated country and a partial country name. Inactive, wrong-level and wrong-country courses did not qualify as subject matches.
- [x] Simultaneous saves returned one favorite. Rank three, reload, reject stale and duplicate orders, remove and save again. No application or counselor shortlist was created by ranking.
- [x] Home Admin, multi-branch Admin, Super Admin, home Branch Head and assigned caller read the student order. Out-of-scope staff were denied. After conversion the current counselor retained access and the former caller lost it unless also assigned as counselor.
- [ ] Repeat in a visible browser. Confirm eligibility, affordability and intake against verified course information. T08 application starts remain separate. No production changes.

Started clean at d0c4c77 on fix/student-atomic-intake against main 7c510a1. Concurrent inserts previously created duplicate rows. Matching missed program-name-only subjects, accepted partial country names and read the pronoun us as USA. See [workflow](client-guide.md) and [contract](engineering.md).

Initial focused checks passed 5/5. The first full run reported file-level failures in bulkAssign.db and dataPolicy without an assertion. Neither failure reproduced on a fresh database after the build finished. Cause undetermined. Final disposable PostgreSQL regression passed 962/962 with zero skips. Typecheck and build passed with the existing bundle warning. No hosted CI, provider or client sign-off recorded.

## 17 December 2026 IST | Browser walkthrough correction

Development b427891 changes only test scripts from main ee34431. Production version and database health were read back at ee34431. The supplied desktop reports show 22/38 originally and 37/38 combined. The previous 5.3 assertion looked for private notes in the former caller summary. Check the manager record and assigned counselor profile while keeping the summary restricted.

The isolated browser origin was denied before login. No new browser score. Related isolated API checks passed 45/45. Both mock deliveries and the outbound denial passed separately. Syntax, 38 distinct step IDs and rejection of a nonlocal target passed. The corrected runner still needs a single permitted browser run with 38 passes, no blocks and no failures. Never use the mutating walkthrough on production.

## 17 December 2026 IST | Supplied run 20261217140945

**17 December 2026 | [Isolated browser evidence](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/delivery/browser-qa-cb68cc7.md) | 38/38 passed in one headless desktop run**

- [x] Staff 6/6, handoff 6/6, documents 7/7, signup 6/6, conversion 6/6 and access removal 7/7. Simulated OTP. No failures, blocks or skips in the completed run.
- [ ] Repeat visibly and on mobile. Complete the full Vizag lifecycle, direct Admin creation, transfer UI, partner referrals, multi-branch Admin and counselor calling combinations.
- [ ] Review the post-logout access token window. Verify real OTP delivery separately. Production workflow QA and client acceptance remain open.

Reviewed the supplied JSON against all 38 step IDs and descriptions at cb68cc7 (runner b427891, application ee34431). This supersedes the combined 37/38 for isolated regression only. The separate visible launch failed before 1.1. No new run, deployment or application change during review. [Step register and limitations](browser-qa-cb68cc7.md).

## Production audit

17 December 2026 IST · FMQA-20261217-2252 · Railway ee34431 · visible Chrome

The supplied production report recorded healthy service and 12/12 migrations. Recounting FlyMasters-Production-Test-Results (2).csv gives 186 entries. FlyMasters-Production-Defects.md and the screenshot archive document LIVE-22 (03-staff.jpg through 06-contrast.jpg).

| Scope | Pass | Fail | Blocked |
|---|---:|---:|---:|
| Public and signed-out | 21 | 1 | 0 |
| Original workflows | 0 | 0 | 38 |
| Extended | 0 | 0 | 120 |
| Personas | 0 | 0 | 6 |
| Total | 21 | 1 | 164 |

- All 12 signed-out protected routes redirected. Public checks included staff sign-in at desktop and mobile widths, keyboard use, refresh and back navigation. Authenticated mobile flows remain open.
- UX-01 (medium) affected the 12 px student routing prompt under the staff card. [Development fix b317a0a](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/b317a0a) changes #64748B to #94A3B8 on #061428 (3.88:1 to 7.19:1). Link remains 8.61:1. Local Tailwind contrast and staff sign-in tests passed 7/7. Typecheck and build passed with a bundle warning. No deployment. Verify rendered contrast ≥4.5:1 and focus at 390 × 844 and 1280 × 800 after release.
- ENV-01 left production write isolation unverified. AUTH-01 lacked authenticated role sessions during this run. A subsequent read-only Super Admin review confirmed the three [existing assignments](qa-account-register.md). It did not exercise other logins or replay conversions. The 164 remain blocked.
- AmeNext showed a connection failure and left the waiting queue before ownership appeared. Reconcile the audit trail across retries for one conversion, one active owner and no duplicate notifications. Check KomLead sign-in warning and source labels. These observations do not prove duplicate writes.
- [38/38 isolated](browser-qa-cb68cc7.md) used headless Chromium and simulated OTP at cb68cc7. Keep visible Vizag lifecycle, direct Admin creation, formal transfer UI, partner referrals, scoped and multi-branch access, live OTP delivery and client acceptance open. Measure the post-logout access window separately. The configured 15 minutes is not a measured result.

## Earlier QA access observations

18 December 2026 IST · Production ee34431 · Prior visible Chrome audit, recorded separately from the isolated fix.

- All five [QA174a59 aliases](qa-account-register.md) reached their intended portal. Three assigned students matched the Super Admin list. All nine counselor searches matched expectations, with three positive results and six exclusions. Empty caller queues limited active lead checks. Empty documents and applications limited record checks.
- The earlier directory showed one global Super Admin, zero ordinary Admins, one Head Office Branch Head and no temporary coverage requests. Admin enforcement was off. No live ordinary Admin, multi-branch Admin or Branch Head session established enforcement behavior.
- The counselor dashboard refreshed about every four seconds and could overwrite a shared chat name and phone, publish a shortlist or synthesize a notification. Whether previous reads changed production rows remains unknown. The audit had no before-and-after database comparison. The five tabs closed, but revocation of those sessions was unconfirmed.
- Keep the caller’s Admin route denial open after an inconclusive loading screen. Recheck delayed catalogue and checklist options, the KomLead conversion date across midnight IST and AmeNext retry counts. No inference of a successful denial from an empty screen.

## Dashboard read safety

18 December 2026 IST · Development `fix/student-atomic-intake` · S10, S21, S22, S24 · T10, T11, T13 · [Client flow](../archive/2026-12-delivery/client-guide-to-2026-12-26.md#5-conversation-follow-up-and-escalation) · [Engineering contract](engineering.md#counselor-identity-and-passive-refresh--18-december-2026)

Implementation [1dd5204](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/1dd5204) started from clean 6d12e7a, compared with main ee34431. The changes remove dashboard-triggered profile publishing, account and lead creation, shortlist repair, chat alert replay and caller thread synchronization. Explicit edits use the authenticated counselor. The former shared chat identity cannot supply a personal alert. Chat grouping serializes concurrent messages for the same recipient and conversation.

| Isolated evidence | Observed outcome |
|---|---|
| Ameerpet and Kompally synthetic records, two concurrent passes through route handlers | Counselor identity, assigned chat and SQL shortlist present. Foreign case keys absent. Caller queues separated. Scoped Admin and Branch Head lead lists separated. Global Super Admin saw both. Partner identity, student unread, accountant/HR, caller WhatsApp and counselor inbox reads returned successfully. No attempted SQL mutations or fetch calls in the monitored passes. |
| Concurrent delivery and explicit acknowledgement | Two messages per counselor produced one unread chat alert counting two. Same-ID SQL and JSON alerts appeared once. Read-one and read-all left another recipient and the placeholder unread. |
| Hyderabad and Vizag fixtures | Concurrent edits kept personal phone and name separate. Partial edits retained the phone. Ambiguous links rolled back. A promoted counselor kept the login ID. A counselor message and a shortlist addition each produced one student alert. |
| Automated tests | An early run failed the old account-writer count. The replacement guard rejects provisioning on counselor reads and edits. Final focused tests passed 51/51. Final full suite passed 966/966 with zero failures, cancellations or skips. Typecheck and build passed with the existing large-bundle warning. |

Reproduce with the [isolated test procedure](engineering.md#after-each-batch) and `tests/counselorConversationScope.db.test.mjs`, `tests/accountWrites.test.mjs` and `tests/promotedCounselor.db.test.mjs`. The loopback PostgreSQL service was stopped. Supplied handler scopes exercise filtering. Middleware, complete navigation and live reporting need their own verification. The older 38/38 headless result belongs to cb68cc7. No new browser run, external delivery, hosted CI result, deployment, production action, enforcement change or client acceptance in this batch.

**Next gate.** Compare simultaneous refresh and explicit saves in two isolated visible sessions, including dismissal, reconnection and mobile. Keep live counselor checks on hold until the safe version is authorized and verified and historical shared profile values are compared with a trusted snapshot. Review orphaned accounts, unlinked leads and SQL-only shortlists before any repair. No retrospective cleanup or automatic rollback was performed.

## New entry template

Copy one entry per meaningful change or verification. Preserve prior entries.

- Date, owner, objective and scope ID
- Issue or client decision, prior behavior and intended outcome
- Implementation SHA, PR, comparison base, affected screens, APIs, writes and downstream readers
- Before and after diagram or link, dependency and rollback impact
- Test environment, synthetic roles and branches, scenarios, pass/fail/skip counts and redacted evidence
- Browser, provider, CI and owner decision separately, with dates and candidate SHA
- Actual effort in minutes by investigation, development, QA and rework, source and waiting time if measured
- Open defects, next single action and pass condition

## 18 December 2026 · R1 documents · S19, S20 and T09

[Development change e83f162](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/e83f162) keeps Super Admin publication separate from counselor activation and upload permission. Activation now checks country and degree. Student uploads validate file signatures and configured limits. Replacement preserves the prior record and bytes. A locked review updates the pinned checklist and one student notification in the same transaction. The existing counselor dialog previews files and reports review conflicts. Student, Counselor and Admin progress counts accepted or waived mandatory items.

- Isolated PostgreSQL with synthetic Hyderabad and Vizag records. Three new checks in tests/documentWorkflow.db.test.mjs cover both branches and separate named, requested and staff-only documents. A converted fixture was reassigned with a file while two counselors contested its review. One decision committed and the other returned 409. The history retained one rejected version. One of three accepted yielded 33% across the portal data. Role guards and route handlers were exercised directly.
- The first full run exposed three scoped Admin failures from applying student upload handling to Admin writes. Corrected the role check. A lead-assignment test process exited without a reported assertion and passed 32/32 separately. Final serial suite 969/969 with zero skips, typecheck and build passed. The loopback-only walkthrough was extended and syntax-checked.
- **Ready for visible browser check.** T09 remains open for owner verification after merge, including actual PDF/image rendering, locked controls, inbox count and progress. No deployment or production testing.

### Found during R1 — not fixed

No new unrelated defect confirmed. The two pending client decisions on counselors without countries and Branch Head editing remain unchanged. Interrupted uploads and save retries remain with R4.

## 18 December 2026 · R2 applications · S18 and T08

Clean development base `4acbe5f` on `fix/student-atomic-intake` following R1 PR #39. [R2 implementation fb20f80](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/fb20f80) uses the existing shortlist, application and event records. [Client decisions](requirements.md) supersede the two open R1 document questions. No deployment or enforcement change.

- Three ranked favorites remain separate from counselor recommendations. Consent and assignment are checked on start. The application, start event and keyed student bell notification commit together. A separate consented choice can use a different course or intake. Removing a shortlist preserves the application.
- Both write paths require an identifiable student, application country, matching active checklist and university reference or note for submission. Missing mandatory approvals are listed. Staff-only, optional and waived items do not block. A missing applicable checklist blocks submission. Internal review is distinct from submission. The assigned counselor and scoped Admin or Super Admin record university decisions. Status history retains actor, time and previous and new status. Student reads omit internal notes and references.
- Students ask staff to withdraw. The student endpoint returns 403 and withdrawn cases cannot reopen. Release 1 tracking ends at offer accepted. The dashboard shows recorded application statuses. Branch Heads retain existing internal review and can edit or disable own-branch staff documents with an audit entry. The obsolete Profile document widget was removed.
- Verification used disposable loopback PostgreSQL and synthetic converted and reassigned cases in Hyderabad and Vizag. Extended `tests/applicationWrites.db.test.mjs` and updated the withdrawal contract in `tests/applicationJourney.test.mjs`. Tested supplied branch scopes independently of the launch enforcement decision. First run exposed an overly broad denial of Branch Head internal review, a document lock timeout and a formal-transfer test process exit. Restored internal review and changed the R1 lock test to query live waiters with a 10-second deadline. The focused reruns passed. Final full PostgreSQL suite passed 969/969 with no failures, skips or cancellations. Typecheck and build passed.
- **Ready for visible browser check.** T08 remains open. Witness the ranked choices, consent, competing starts, missing document names, status and timeline across portals, former counselor denial, withdrawal, branch document edits and the main bell. No live messages or production QA. R1 T09 remains separately pending.

### Found during R2 — not fixed

The first formal-transfer test process exited without an assertion. It passed in isolation. No transfer code changed. Q11 and Q17 remain open. R3 and R4 work is recorded only in the backlog.

## R4 local checks

19 December 2026 · fix/student-atomic-intake from clean fec2316. P1 a518940 portal splitting, P2 6c76206 shared reads, P3 7b28a8f loading and retry states, P4 b05254a responsive layouts, P5 96ffd14 shared staff sessions, P6 c23f84f routing, P7 3e90c40 student-only Android. P8 consolidates the document diagram in the client guide. No data migration or deployment.

| Portal | Entry and home JS gzip kB before → after | Mock home requests before → after |
|---|---|---|
| Admin | 185.7 → 104.4 | 6 → 6 |
| Counselor | 123.8 → 103.8 | 6 → 6 |
| Telecaller | 94.7 → 87.7 | 9 → 7 |
| Partner | 72.8 → 73.6 | Unmeasured |
| Student | 471.8 → 222.6 | 22 → 15 |

Static manifest dependency estimates exclude styles, images and deferred sections. Student size uses the landing page, requests use signed-in home. Largest JS chunk 218.02 kB. Requests counted in three-second synthetic jsdom runs, with stubbed responses. No production timing inference.

PostgreSQL first run 979/980 with OTP subprocess failure, repeated 980/980. Typecheck and web build passed. After the final session cleanup change, 21/21 auth and native shell checks passed. Android debug APK 6,899,962 bytes, signature and API origin checked. Emulator acceleration unavailable. iOS configuration only. No client acceptance. Verify 360–414 px layouts, all list and detail recovery and saves, cross-tab logout and expiry, and Android login, signup, documents and chat before release. Staff sessions persist in browser local storage. Unsupported travel icons use a plane fallback.

## AUTH validation

19 December 2026 · fix/student-atomic-intake. Started clean at 1800a20, the R4 tree merged by PR #48 into cb4cb21. No deployment or Railway configuration changes. Candidate 3f13dee.

| Item | Implementation | Local check |
|---|---|---|
| A1 fc0cf5e | Shared email format and normalization | Case variants, malformed and oversized addresses |
| A2 74e158f | Mobile normalization | Indian national, trunk prefix, +91, spaces, international and invalid input |
| A3 bcce049 | Account mobile uniqueness, additive migration 017 | Two conflicting synthetic accounts quarantined, cross-branch conflicts refused |
| A4 8895fd4 | Serialize lead creation, restrict duplicate links and defer existing lead association | Contact match, proof before linking and branch ownership |
| A5 1264e62 | Atomic phone binding, migration 018, throttling and expiry | Simulated provider, resend, wrong code, replay, changed number and rollback |
| A6 0877000 | Protect identity fields and sync linked partner changes | Counselor edit restrictions and profile consistency |
| A7 50d8653 | Account and contact fixtures | Isolated PostgreSQL, Hyderabad and Vizag |
| A8 f74dd3a | Sign-in, recovery and MFA limits | Ninth failed sign-in returns 429. Real email recovery and MFA delivery pending |
| A9 d7d4877 | New credential policy | Short, digits-only and email variants rejected |
| A10 2af7e30 | Neutral student signup error | Duplicate email refused without role |
| A11 502cf23 | Helmet, report-only CSP, 413 JSON | Local HTTP middleware with reduced test body limit |
| A12 5c72afa | Patched dependency groups and removed unused xlsx | npm audit --omit=dev returned zero. Full audit returned 15 tooling findings, 1 critical Vite, 4 high and 10 moderate. Review separately before release |
| A13 3f13dee | Assigned staff names only | Profile ownership regression. Verify names after assignment and reassignment in browser |

**Regression history.** Initial runs exposed obsolete test schemas, shared fixture numbers, weak test passwords and stale counselor edit expectations. The telecaller SQL mirror needed the UUID representation of a staff login. A successful login must not exhaust the failure allowance. Focused rerun 44/44 and subsequent full run 983/983 passed. Two FormData type errors in the final UI checks were corrected. Final expanded PostgreSQL run passed 986/986, zero skipped, cancelled or failed. The run included the late mobile match and caller retention check. Typecheck and Vite build passed. The student OTP journey used a simulated Meta provider.

**Release boundary.** Local synthetic tests only. Real OTP delivery, recovery email, authenticated browser walkthrough in each portal and production conflict counts remain pending. An ambiguous or email-only legacy match without a usable number needs staff review. Avoid assigning a lead by email alone. Check the live admin signup setting and allowed origins before rollout. No change to branch enforcement or client acceptance.

## Tabs and mobile

19 December 2026 · fix/student-atomic-intake from clean 527da1f (PR #49). User-reported phone results before this work include successful OTP, onboarding, dashboard, profile, catalogue, shortlist, messages and call request. These observations do not verify the replacement APK.

| Item | Change | Next visible check |
|---|---|---|
| T1 | Working credentials in tab storage, latest seed rotated under Web Locks, independent refresh families | Sign in to Admin, Counselor and Telecaller side by side, refresh after expiry, sign out once and everywhere |
| T2 | Counselor state explains expired session, wrong role and other errors | Distinguish offline Retry from Sign in again |
| M1 | System bars and cutout handling on the student WebView | Check advisor header with keyboard open and closed |
| M2 | Smaller movable shortcut, hidden during entry, scrolling, overlap and chat | Check Add, Save and form controls on narrow phones |
| M3 | FAQ first, model guidance and bounded responses for process, costs and visa preparation | Compare Germany applications, cost breakdown and a personal case status question |
| M4 | Only explicit global_ranking values receive the global label | Empty destination list offers Show all. Client catalogue still required |
| M5 | Shared future-month validation, India time boundary, Not decided remains available | Reject past and current months and accept next month in chat and profile |
| M6 | External university websites use Capacitor Browser on native and a new web tab otherwise | Check Back returns to Fly Masters and the prior screen |
| M7 | Suppress empty costs until actual tuition is supplied | Confirm the dashboard contains no placeholder grid |

The reported counselor refresh cause was not independently reproduced. No live model call, device run or production data change in this batch. Staff may need to sign in once when moving from the old browser-wide credentials. No new migration.

**Local verification through a2ffbe5.** Full PostgreSQL suite 990/990, zero skipped or failed. Typecheck and web build passed. The tab storage simulation and PostgreSQL refresh-family checks passed. Android resource merging initially failed on a locked OneDrive build folder. Rebuilding with separate temporary Gradle output succeeded. Debug APK 6,961,340 bytes, v1/v2 signature verified, BrowserPlugin, Android inset setting and live API URL checked inside the package. The debug APK targets the existing live backend. New server behavior needs a reviewed backend release before phone acceptance.

## Counselor and chat fixes

20 December 2026 · fix/student-atomic-intake, clean start 581eff4 after PR #50. Local implementation a755c25, development only.

- C1 e34d37d replaced Object.groupBy and aligned the CI job with Docker Node 20. The state error response stays generic. Logs omit request data, raw messages, SQL and stacks.
- C2 e13f2d5 covers consecutive handoffs, the Germany process question and a short acknowledgement. The chat checks for a reply even when a previous question has been routed.
- C3 e8cc9df retains only one open callback per student within 24 hours, preserves transport retry IDs and suppresses a second staff notification. The integration test checks the unchanged alert snapshot, merged repeat and renewed request after expiry.
- C4 de0fbf1 changes the Admin badge for counselors holding calling work. C5 a755c25 explains how the advisor prioritizes active content, gives planning guidance and routes questions.

Node 20.20.2, disposable PostgreSQL and simulated WhatsApp. Full suite 990/990 with zero failures, skips or cancellations. Typecheck and Vite production build passed. No database migration. GitHub-hosted CI, live model replies, browser labels and post-release verification remain separate checks. Recheck the counselor dashboard in both branches, then ask two consecutive questions and request the same call twice. Production and client acceptance pending.

## Catalogue v2

20 December 2026 · fix/student-atomic-intake from clean 7ab5592, compared with main b93be96. The development branch already contained the C1–C5 fixes. No merge, production import or deployment.

| Item | Commit | Delivery |
| --- | --- | --- |
| CAT1 | a0498f7 | Additive storage, provenance, keys and indexes |
| CAT2 | 2c6ba15 | CSV, TSV and ExcelJS layouts, normalization and header rejection |
| CAT3 | 502cc7b | Background staging, saved mappings, preview, transactional apply and undo |
| CAT4 | 3e5f8b9 | Super Admin file and country totals, conflicts, CSV, alias and QS controls |
| CAT5 | 93d9540 | Student, Counselor and Admin readers, old IDs and legacy diff |
| CAT6 | 231f2e9 | Local fixtures and benchmark |

Node 20 with disposable PostgreSQL passed 1,063/1,063 with zero skips. The full run started before final legacy comparison edits. The final focused run passed 3/3 including filtering repeated headers, preserving a second programme in the same country, source coordinates, template reuse, rollback after an induced failure, stale previews, explicit retirement and legacy ID continuity. Typecheck and Vite build passed.

scripts/catalog-benchmark.mjs applied 100,000 synthetic new programmes across 500 universities in 25.89 s and 41.09 s during development. Timings exclude upload, parsing and preview. Both preceded the final legacy degree check. An additional timing run was blocked by the approval service usage limit.

Pending before release — run all three datasets on a local copy and reconcile each file and country with the inventory. The historical 220,188 rows and 186,940 unique programmes are reference figures. The new key includes degree level, so investigate differences before approval. Test large XLSX memory use, browser uploads, student search, counselor shortlists, aliases and undo with real layouts. No client acceptance recorded.

## CAT7

20 December 2026 · Clean development base 0669d17, same tree as main 5134ed3. Implementation 4ab48dd. No merge, deployment or production writes.

Node 20 and isolated PostgreSQL passed 1,070/1,070 with zero skips. The full run began during implementation. A separate focused run after the last query and skip changes passed 235/235 including catalogue, student flow and Super Admin permissions. Typecheck and Vite build passed.

The first direct aggregation took 353.7 ms and missed the target. Migration 021 now maintains transactional school totals. scripts/catalog-reads-benchmark.mjs seeded 190,000 synthetic programmes and 1,700 schools with legacy ID mappings before applying migration 021. The local read limits include filtering, counting and returning a page. They exclude HTTP and rendering.

| Read | Local time | Limit |
| --- | ---: | ---: |
| Countries | 6.9 ms | 300 ms |
| Universities in USA | 18.0 ms | 300 ms |
| Selected university programmes | 14.9 ms | 300 ms |
| Country-wide programme page | 157.1 ms | 300 ms |

The separate 100,000-programme synthetic apply transaction took 6.93 seconds. Temporary PostgreSQL servers stopped after testing.

Read-only local source checks opened all 10 Humanities workbooks and 90 sheets. The History name survived. UK Commerce has 626 rows across three headerless sheets with possible 29-column donors. A trial mapping accepted 626 structurally. Confirm field alignment before approving. Two USA combined files each have one headerless sheet with 493 rows and no same-workbook donor. Supply corrected headers or skip. The UK joint file has 1,735 unmapped rows and Unique-Universities has 66. Masterdata includes 121 headerless rows plus 4,338 structurally mappable rows, including 318 on Deleted Universities. A reviewer can skip mixed previews to avoid applying those rows.

Pending — rerun all 707 files on a local copy, compare counts and timings, verify Super Admin previews and the student and staff screens in a browser, then obtain owner approval before any production import.

## Lead history

20 December 2026 · HIST1–6 · de21b39. Started clean on fix/student-atomic-intake at 6dbcd30 against main 5134ed3. Admin, Counselor and Telecaller now share the lead timeline. Migration 022 adds event storage and historical backfill. Calls and conversions follow the actor across reassignment. Staff detail includes case chat counts and last message time.

Local Node 20 / disposable PostgreSQL. Full run 1,073/1,074, with the new route missing from the branch audit. After correction, route and staff-credit checks passed 13/13 and focused database suites passed 90/90. Cases include telecaller, counselor calling and Super Admin conversion followed by reassignment, former caller permissions, history backfill and rollback. Typecheck and build passed. Final malformed-country-list guard syntax checked separately. No second full run.

Next verify all three portals in a visible browser, compare historical conversion names and case counts with authorized records, and check older notes lacking actor metadata. Browser QA, production reconciliation and client approval pending. No merge or deployment.

## Conversion archive

20 December 2026 · HIST7–9 · fa326f3. Clean start f929322 on fix/student-atomic-intake, main baseline 5134ed3. Counselor Leads to call shows unique caller conversions within current branch scope via the read-only timeline and case chat. Dashboard rate divides these conversions by distinct converted plus current open calling leads. Receiving a student gives no conversion credit.

Conversion closes hot, assignment and call-due alerts, including snoozed tasks. The converting tab clears its banner immediately. Linked caller and counselor notifications are marked read before new assignments. Handoff closes linked former staff notices. Generic historic links with no lead key cannot safely be matched.

Local Node 20, isolated PostgreSQL and workload tests passed 96/96 including Hyderabad and Vizag, conversion by three roles, read-only access and unrelated notice preservation. Typecheck and build passed. Full regression, visible browser and client acceptance pending. Next check a live banner during conversion and the archive after transfer in a test browser. No deployment.

## Case message roles

20 December 2026 · HIST10–11 · 0af3317. Clean development start 3906637 on fix/student-atomic-intake against main 5134ed3. Case messages and activity, counselor profile totals, student and staff chat. Migration 023 tested on synthetic history only. No production writes or delivery.

Node 20 and isolated PostgreSQL. 110/110 focused checks passed. Expanded history-only rerun passed 6/6 (32 unrelated tests filtered). Hyderabad and Vizag cases checked 29 visible messages, retries through conversion, old and new roles, student and staff responses, Admin totals, manager access, telecaller sends, wrong-branch and unauthorized role denials. Historical migration preserved post-conversion and unrelated senders. Typecheck and build passed.

Pending full regression, visible browser verification and client approval. After authorized rollout, compare an existing dual-role thread with the profile and Admin totals, inspect any unattributed messages and verify the old caller retains only the permitted archive. No merge or deployment in this batch.

## JOURNEY-1

20 December 2026 · ece48d7. Clean development checkout advanced from 1e2e8fc to 5f04e47 before work. Local main comparison 5134ed3. Admin, counselor and student document and application flows.

- Application destination activation, grouped document totals, mixed mandatory and optional scopes, linked version history and counselor country labels. Older generic requests retain their stored scope. No live record was inspected or rewritten.
- University-only catalogue rows, intake and submission forms, actual application stages in progress, token refresh, publish with current choices, upload errors and keyboard-accessible destinations.
- Node 20, isolated PostgreSQL. Final focused run passed 91/91 with no skips, including Hyderabad and Vizag targeting, approval, previous file access after reassignment, application blockers and school-only catalogue reads. Typecheck and build passed.
- Retained evidence-based approval, audited waivers, manual activation and Q6. Auto-activation, manual acceptance and post-offer tracking excluded. Admin vocabulary does not redefine the application state machine.
- Full regression and visible T08/T09 still pending. Verify a mixed-country application, shared document counters, file downloads, session renewal, publishing, keyboard navigation and a recommendation without a listed program. Confirm historical request scopes before reconciling any reported live blocker. Client acceptance pending. No merge or deployment.

## JOURNEY-1 browser

20 December 2026 · Clean dev 1dc3316, compared with main 6cceccd. Visible loopback browser, synthetic accounts, isolated PostgreSQL 16, branch enforcement enabled, external providers disabled. Fresh directory retest at 3c8944f.

- Super Admin published Canada and Nepal Masters v1 directly with Resume mandatory and optional SOP and Aadhaar. In Hyderabad and Vizag the counselor recommended a Nepal university without listed programs. The student consented and saw Request sent disabled. The counselor started one application. Canada was initially eligible. Submission was blocked until the Nepal checklist was activated for the application.
- Counselors enabled uploads separately. Vizag showed the locked control first. Hyderabad refused a text file. In both branches a PDF was returned with a required reason, replaced with history visible and approved. Submission succeeded with optional items missing. Both students reached Offer accepted with one shared Resume and 100% progress. Counselors saw both countries complete. Admin and Branch Head saw two local students each and one application at 100% document completion for the target.
- Both branches passed routing and visibility smoke checks for telecaller (empty queue), partner (one own referral with name and stage) and accountant (HR landing). No broader functional acceptance for these roles.
- Admin and Branch Head initially saw six employees across branches. After 3c8944f each saw only three local employees and two students. Super Admin retained six employees and four students. Combined membership passed database regression.
- Node 20 focused regression passed 95/96 first run. Profile connection timed out during signup and six handoffs. The same test passed 1/1 alone on fresh PostgreSQL. The visible profile also timed out during concurrent testing. Browser access became unavailable before keyboard destination controls could be rechecked. Cause unconfirmed.
- Next pass covers profile retry under load, keyboard controls, session renewal, previous-file download, oversized file, preference ranking, double start and withdrawal. Full regression and final T08/T09 acceptance remain open. Local servers stopped. No production changes.

## JOURNEY-1 edge checks

20 December 2026 · Clean dev 2405d5b, main comparison 6cceccd. Tests only at 3ed53c0. Node 20, isolated loopback PostgreSQL, synthetic data, simulated Meta. Database stopped after verification.

- First run 49/50. The new assertion incorrectly excluded the assigned caller name. Updated the test to check the caller ID and restrict returned fields to ID and names. Final run 50/50 with zero skips across nine focused files.
- Hyderabad and Vizag student handoffs exercised six simultaneous profile reads per case, stable saved data, expired session rejection without writes and valid-session retry. Staff refresh rotation and replay were tested separately. No profile timeout on the final run. The previous timeout cause remains unknown.
- Both branches covered ranking three choices, declining and accepting, serialized application starts, submission and withdrawal permissions. Document checks covered oversized uploads, earlier PDF versus current JPEG contents and former owner and cross-branch denial.
- Browser provider reported local browser access unavailable for this chat. Repeat profile loading under load, keyboard destination toggles, session renewal during save, earlier file download, oversized upload, ranking, double start and withdrawal visibly in both branches. T08/T09 and full release acceptance remain open. No runtime changes, merge or deployment.

## AI-1 and STORE-1

20 December 2026 · Started clean on fix/student-atomic-intake at 525f7e9. Compared with remote main 0a4f34a. Implementation 08fbafe. No migration or deployment.

- Student and staff chat, catalogue imports, counselor documents and Android workflow. [Configuration, reviewer isolation and retention](engineering.md#ai-1-and-store-1). No new permissions on real records. Nexus folder filtering skips nested Skipped directories before upload. Counselor documents without country labels show All countries.
- Node 20, isolated PostgreSQL and simulated providers. Final focused run 54/54, no skips. Imported catalogue, budget and degree exclusions, separate saved fields, advisor fallback, Hyderabad and Vizag handoffs, duplicate deletion requests and caller isolation. Mocked reviewer credentials and audit checks. Workflow, scroll controls, polling, public pages and fallback label have source contract checks only. Initial typecheck found a missing client message ID type. Corrected the response and client type. Typecheck, web and student-native Vite builds passed.
- No signed AAB. Repository signing secret names absent. No real reviewer credentials configured. Device, visible browser, live AI, full regression and owner acceptance pending. Verify the four-second visible thread and fifteen-second staff list refresh, retained scroll, reviewer login and logout and ordinary OTP enforcement on the release build.
- Deletion is a confirmed request only. Staff must review it. No automatic erasure, compliance claim or final policy. Confirm retention and public contact, implement and prove minimal retention including files and backups, replace placeholder pages, then verify Play submission readiness.

## Student erasure

20 December 2026 · STORE-1 follow-up 9a9d2ae. Clean development start c6007ed, main comparison 0a4f34a. Migration 024 adds a request queue, scoped OTP records, retained application rows and pending-account controls. [Retention and operations](engineering.md#student-erasure--client-to-confirm).

- Student profile, public deletion, access, communications, Super Admin queue and staff records. Typed DELETE or verified public WhatsApp challenge. One pending request per account. Immediate session revocation and routine message suppression. Deadline in red when overdue. Approval runs separately from recoverable staff deletion.
- Local Node 20 and disposable PostgreSQL. Initial test harness sent a GET body. Corrected and passed. Focused regression 47/47, followed by 15/15 overlapping deletion checks after named-target and legacy deletion safeguards. No skips. Typecheck, web build and native student bundle passed. Hyderabad used profile confirmation and Vizag used simulated public OTP. Confirmed one final simulated email per approval, duplicate approval refusal, Admin denial, zero remaining target files, unrelated file preservation, anonymised application and payment retention and 404 on staff reopen.
- Live messaging, restored backups and legacy unlinked records were not exercised. Test public and in-app wording, all-device logout, red overdue state and delivery in a controlled browser and device run. Monitor the queue to meet the 30-day deadline. No automatic approval or retry after provider failure. No production changes.

## JOURNEY-2

21 December 2026 · Started clean on fix/student-atomic-intake at e779102, identical tree to main 4d3663a. Development only.

| Scope | Revision | Local check |
| --- | --- | --- |
| 1–3 | 49afb43 | studentOtpFlow.db.test.mjs checks canonical login, duplicate contacts, cooldown, expiry, five wrong codes, send limits by phone and IP, simulated international refusal and failed delivery receipt. |
| 4–7 | 49afb43 | studentOtpFlow.db.test.mjs and studentIntake.test.mjs cover resume at Goals and confirmation, edits, custom answers, separate qualifications, scoped staff access and locked features. |
| 8–10 | 49afb43 | Same database journey covers idle session, second sign-in and independent logout, partner referral, login and recovery limits and five reviewer attempts per IP. |
| A | 69cb6b7 | studentOtpFlow.db.test.mjs checks Admin rejection, Super Admin intentional 500, manual_test marker and audit. Verify both real projects after release. |
| B/C | 94ba5b8, d2cbd98 | catalogMaintenance.db.test.mjs tests migration 025, report, applied and age guards, preview and preservation of raw bytes, display and dry-run counts. |

Use an explicitly configured DATABASE_URL with a read-only user and migration 025 installed. Run `node scripts/db-size-report.mjs` for the top 15 tables and MIME groups. Run `node scripts/catalog-normalize.mjs` for a preview. The fixture had one university and one program to change. No connected catalogue was available for actual counts. Legacy display cleanup is read-only. No purge or normalizer apply ran. Purge estimates represent stored payload bytes, not guaranteed volume shrinkage.

Pending real WhatsApp delivery, recovery email, physical reinstall and second phone, visible portal QA, Sentry receipt and owner approval. No merge or deployment.

Node 20.20.2 and isolated PostgreSQL 16 passed 1,107/1,107 with zero skips. The full run overlapped final edits. Focused onboarding checks passed 8/8 after delivery changes and catalogue tests passed 4/4 after the legacy display change. Typecheck, web build and student build passed.

## JOURNEY-2 review and 2b

21 December 2026. Started clean at 38cfa39 on fix/student-atomic-intake against main 4d3663a. No deployment, production data access or client acceptance.

- 51a530e restored shared-IP limits of 30 OTP sends and 20 reset requests per 15 minutes. Individual limits remain five and three. Student sign-in credits success on both routes. studentOtpFlow.db verifies ten shared-IP students, the sixth same-number refusal, ten consecutive successful logins and the ninth refused failed attempt.
- Reproduced catalogMaintenance.db connection refusal without DATABASE_URL. Deferred server imports until isolated schema selection. The first broader run also identified an older catalogV2 fixture missing migrations 025 and 026. Updated that fixture in b4e26ed.
- Migration 026 restores plain reads. Import apply cleans only names and cities. Existing rows need a separately approved run. The 190,000-program synthetic benchmark measured 158.6 ms in the focused run. One university, one selective free-text query, including count and detail lookup. Production latency is unverified.
- b4e26ed covers 20 advisor prompts in storeAdvisor, header-only student sessions, enforced HTML policy, server pagination and profile scrolling. authHttp checks headers across portal routes on the middleware fixture. Operations tests check URL redaction. Scripts use self only. Inline styles remain enabled for the component library.
- Local Node DOM fixture, same 2,093 synthetic universities on builds 38cfa39 and b4e26ed (web UI source). Cards 2,093 → 25, elements 52,593 → 894, uncompressed mocked JSON bytes 443,599 → 5,261, student_leads requests 2 → 1. These are separate from the supplied production baseline. At simulated 390, 768 and 1050 widths, deletion and three footer links rendered. DOM tests do not measure visual clipping. Local browser access was unavailable. Check scrolling, real payload and CSP console across all portals and Android WebView before acceptance.

The first clean run of b4e26ed passed 1,126/1,127. Search took 1,860.7 ms while builds ran. a8a0d41 split school and program predicates and added migration 027 for the optional specialization trigram index. The same 190,000-row test took 334.7 ms in isolation from the build and 331.6 ms in the full rerun. The limit remained 1,000 ms.

Node 20.20.2, PostgreSQL 16, fresh npm ci --include=dev without UPDATE_SENTRY_CAPACITOR. Typecheck, web build and native student web bundle passed at b4e26ed. The final SQL, server query and fixture changes used the same clean dependencies. With TEST_DATABASE_URL only, a8a0d41 passed 1,127/1,127, zero skips. Both temporary PostgreSQL servers stopped. The normalizer apply test ran only inside a rolled-back synthetic transaction. No shared database was changed.

## CSP follow-up

**21 December 2026 · JOURNEY-2b CSP · 4585afd.** Counselor document preview, Finance invoices and public video embeds built. Node 20 focused checks passed 20/20. Visible browser, production reporting and owner approval pending.

Clean start at 07a650a on fix/student-atomic-intake against main 4d3663a. Typecheck, web and native student bundle passed. Tests cspFrames, authHttp, operations and documentWorkflow.db used an isolated PostgreSQL database. Enforced header checks exercise blob lifecycle, a simulated popup and video URL mapping. The first run skipped a database marker test before the isolated rerun. Actual browser PDF rendering, printing and video playback remain open. No release action. Follow the [24-hour rollout](observability.md#csp) after re-review and Shiva's approval.

## DOCS-V2 document status

**22 December 2026 · DOCS-V2 · feat/documents-v2 from main ea0b6ae (Claude).** Server only: `server/lib/checklistFiles.mjs` (reconcileChecklistItems), checklist activation in `server/routes/config.mjs`, approved-file lock in `server/student/dataPolicy.ts`, `scripts/documents-reconcile.mjs`. Affected portals: student Documents, counselor and admin checklists, application submission gate. No schema change, no migration on deploy.

Verification (local, isolated PostgreSQL 16, Node 20): new `tests/documentsV2.db.test.mjs` covers S1–S9 of DOCUMENTS-V2.md and fails on main without the change; full suite 1,132/1,132; typecheck, web build and student-native build passed. Script dry run on a local QA database (1 student, waived items) reported 0 changes, as expected.

Not yet done: browser QA on the student and counselor screens, production dry run of the script, owner acceptance. Next pass condition: Delivery Lead review, then a dry run on a copy of production data.
## LAUNCH-A

21 December 2026. Dev only. Tests ran with synthetic data in disposable loopback PostgreSQL 16, Node 20.20.2. Full rerun 1,134 passed, zero skipped. Typecheck, web and student builds passed.

- J7. launchScope.db.test.mjs and accessScope.test.mjs cover both directions, list visibility, foreign case, file and lead update refusal, the catalogue CSV restriction, scoped HR staff directories and Super Admin lists. HR is an existing capability. Branch business exports use scoped source lists. No independent HR login or per-role business export API was added. Review memberships before rollout. ADMIN_ALL_BRANCHES=true explicitly opts Admin into global access. Super Admin stays global.
- J6. alertLifecycle.db.test.mjs, dashboardTiles.test.mjs and launchScope.db.test.mjs cover alert lifecycle, dashboard filters, repeated due feeds and persisted read state. Follow-ups use India dates. Prior callers with matching history can open their read-only timeline. No staff dashboard link removed. Notifications without a record ID cannot select a historical record. Verify all staff links and mark-all behavior in browsers.
- J8. staffRequests.test.ts checks concurrent identical staff JSON saves and independent retries. Offline and slow notices leave forms mounted. Staff table overflow and wrapping rules added. Synthetic DOM smoke only, no layout engine. Verify 360 px scrolling, unsaved input and rapid taps on each form, including uploads. Android workflow verifies release APK with apksigner. Dispatch, signing and device testing pending.
- Initial suite had a legacy zero-membership fixture and a PostgreSQL connection refusal. Updated the fixture and reran with max_connections=160. No production settings changed.
- Load reproduction requires k6, NODE_ENV=test, TEST_DATABASE_URL pointing to disposable 127.0.0.1 PostgreSQL with pgcrypto, and node --import tsx scripts/k6/run.mjs. Set K6_BIN if needed. 50 VUs, five minutes, one second think time, two branch account sets. 11 country codes, 2,475 schools and 189,899 programs. Assumed 250 extra leads per branch. Synthetic app routes exclude proxy, real network, rendering and production data. Initial 14,158 requests had 130 errors on universities and documents. Retest adds counselor inbox and explicit 100 PostgreSQL connections. Other local checks ran concurrently.

**d078e2c · k6 v0.57.0 retest** — 14,286 requests, 47.45/s, zero errors across all endpoints. Local API p95 in ms, with both branches pooled.

| Admin | Branch Head | Counselor | Caller leads | HR | Partner | Universities | Unread poll | Inbox | Documents |
|---|---|---|---|---|---|---|---|---|---|
| 228.32 | 211.64 | 95.94 | 188.17 | 52.93 | 62.18 | 121.23 | 81.54 | 144.39 | 132.85 |

The first run lacked status diagnostics and used a different mix. Its failure cause remains unconfirmed. Confirm connection headroom and full dashboard render time on the launch environment.

### LAUNCH-A re-review · 21 Dec · HOLD

Super Admin → Users → Admin branch coverage shows individual memberships and missing counts. Startup logs aggregates only. See HANDOFF for the temporary override. Node 20 focused tests 23/23, both unsafe fixture environments skipped as intended. Typecheck and both builds passed during review. Full suite pending after corrections.

The default local database reported 20 slots. Original mix, 10 staff + up to 25 student connections, 59/1,067 requests failed. A controlled run with one harness session and ten staff connections reproduced PostgreSQL 53300 at the old student limit. With five student slots all ten student operations completed. The original HTTP errors were scrubbed, so this cannot prove every original failure had that cause.

New defaults 10 staff + 5 student, 5 s acquisition timeout. Retest during other work 43/1,427 errors. First isolated run 0/2,588 but all p95 targets missed. Final isolated k6 run on this host, 50 VUs for 5 minutes, ORIGINAL_MIX=1, 20 database slots, 17/2,275 failed (0.74%). Connection acquisition failures occurred without 53300. This supersedes the earlier green run for readiness. No production measurement.

| API | p95 seconds | Errors |
|---|---:|---:|
| Admin | 18.52 | 1.89% |
| Branch Head | 17.65 | 0.80% |
| Counselor | 12.64 | 2.91% |
| Caller | 11.47 | 0.81% |
| HR | 5.04 | 0% |
| Partner | 5.90 | 0% |
| Universities | 9.37 | 0.39% |
| Chat unread | 6.85 | 0% |
| Documents | 12.16 | 0% |

Measure query concurrency, pool waits and host capacity before rollout. The terminal k6 threshold result controls acceptance even when the PostgreSQL cleanup command exits successfully.

### 22 Dec · LAUNCH-A dashboard load gate · HOLD

Rebased on ea0b6ae. Scoped dashboard projection uses /api/state?view=dashboard, with the existing full endpoint for details. Hyderabad fixture response fell from 559,168 to 72,270 characters. Branch and user scoping still apply. Caller messages are fetched after thread ownership checks. Shared public university page cache has a four-second lifetime and 64-entry limit per pool. Favorites are fetched per authenticated user. No migrations or index changes.

PostgreSQL 16, max_connections=100, pool defaults 10 staff and 5 student, production state cache TTL 4 seconds, 50 VUs, 5 min. Local synthetic data and loopback. First diagnostic run 28/7,738 errors. Next run 13/9,596 errors. After student read changes 0/9,992 errors but all latency thresholds failed. Final repeat outside the sandbox, no simultaneous builds or tests launched by this lane, other machine activity and host isolation unverified. No production measurement. Full k6 endpoint summary follows.

```text
   ✓ admin_errors...................: 0.00%  0 out of 817
   ✗ admin_ms.......................: avg=930.01ms min=11.16ms med=733.6ms  max=3.62s   p(90)=1.81s p(95)=2.54s
   ✓ branch_errors..................: 0.00%  0 out of 822
   ✗ branch_ms......................: avg=768.63ms min=15.19ms med=582.15ms max=2.85s   p(90)=1.58s p(95)=1.98s
   ✓ chat_errors....................: 0.00%  0 out of 814
   ✗ chat_ms........................: avg=639.72ms min=2.89ms  med=470.87ms max=3.05s   p(90)=1.53s p(95)=1.8s
   ✓ counselor_errors...............: 0.00%  0 out of 817
   ✗ counselor_ms...................: avg=638.06ms min=6.21ms  med=369.96ms max=3.24s   p(90)=1.64s p(95)=2.06s
     data_received..................: 135 MB 447 kB/s
   ✓ documents_errors...............: 0.00%  0 out of 812
   ✗ documents_ms...................: avg=1.1s     min=7.36ms  med=802.11ms max=6.08s   p(90)=2.38s p(95)=2.96s
   ✓ hr_errors......................: 0.00%  0 out of 822
   ✗ hr_ms..........................: avg=516.55ms min=4.08ms  med=375.47ms max=2.2s    p(90)=1.16s p(95)=1.53s
     http_req_blocked...............: avg=54.26µs  min=0s      med=0s       max=13.57ms p(90)=0s    p(95)=0s
     http_req_connecting............: avg=36.81µs  min=0s      med=0s       max=8.6ms   p(90)=0s    p(95)=0s
     http_req_duration..............: avg=833.18ms min=2.51ms  med=580.79ms max=7.52s   p(90)=1.83s p(95)=2.47s
     http_req_failed................: 0.00%  0 out of 8195
     http_req_receiving.............: avg=598.97µs min=0s      med=0s       max=63.29ms p(90)=1ms   p(95)=1.5ms
     http_req_sending...............: avg=90.98µs  min=0s      med=0s       max=60.19ms p(90)=0s    p(95)=0s
     http_req_tls_handshaking.......: avg=0s       min=0s      med=0s       max=0s      p(90)=0s    p(95)=0s
     http_req_waiting...............: avg=832.49ms min=2.38ms  med=580.3ms  max=7.52s   p(90)=1.83s p(95)=2.47s
     http_reqs......................: 8195   27.10921/s
   ✓ inbox_errors...................: 0.00%  0 out of 819
   ✗ inbox_ms.......................: avg=1.48s    min=10.72ms med=1.17s    max=7.52s   p(90)=3.26s p(95)=4.28s
     iterations.....................: 8195   27.10921/s
   ✓ leads_errors...................: 0.00%  0 out of 819
   ✗ leads_ms.......................: avg=679.6ms  min=6.06ms  med=451.32ms max=3.33s   p(90)=1.47s p(95)=1.91s
   ✓ partner_errors.................: 0.00%  0 out of 825
   ✗ partner_ms.....................: avg=498.58ms min=2.51ms  med=333.14ms max=2.37s   p(90)=1.19s p(95)=1.64s
   ✓ universities_errors............: 0.00%  0 out of 828
   ✗ universities_ms................: avg=1.06s    min=5.54ms  med=785.62ms max=6.01s   p(90)=2.44s p(95)=2.81s
```

Do not treat the cleanup process exit code as a k6 pass. Keep Task 2 paused until all ten p95 values are under 1 second and every error rate is under 1% in an isolated run.

### 22 Dec · LAUNCH-A idle host gate passed

Same code and thresholds after the competing jobs ended. No other Node processes visible at launch. PostgreSQL 16 max_connections=100, app pools 10+5, production 4 s state cache, PERF_LOG off, 50 VUs for 5 min. Dashboard uses the projection, remaining pages retain full state. Clean npm ci without Sentry override, Node 20 full tests 1,136/1,136, typecheck and both builds passed. UI fields compared by API tests, manual browser QA pending. Earlier failures remain above for comparison.

```text
   ✓ admin_errors...................: 0.00%  0 out of 1329
   ✓ admin_ms.......................: avg=151.69ms min=432.2µs med=60.96ms max=2.76s   p(90)=361.7ms  p(95)=521.39ms
   ✓ branch_errors..................: 0.00%  0 out of 1327
   ✓ branch_ms......................: avg=114.22ms min=4.51ms  med=42.35ms max=2.29s   p(90)=271.4ms  p(95)=395.86ms
   ✓ chat_errors....................: 0.00%  0 out of 1324
   ✓ chat_ms........................: avg=115.17ms min=504.7µs med=14.39ms max=2.51s   p(90)=311.87ms p(95)=549.24ms
   ✓ counselor_errors...............: 0.00%  0 out of 1323
   ✓ counselor_ms...................: avg=116.42ms min=2.78ms  med=25.45ms max=2.6s    p(90)=348.8ms  p(95)=596.1ms
     data_received..................: 219 MB 726 kB/s
   ✓ documents_errors...............: 0.00%  0 out of 1331
   ✓ documents_ms...................: avg=189.46ms min=739.3µs med=40.88ms max=3.31s   p(90)=536.97ms p(95)=802.44ms
   ✓ hr_errors......................: 0.00%  0 out of 1327
   ✓ hr_ms..........................: avg=82.22ms  min=771.4µs med=20.4ms  max=2.04s   p(90)=221.29ms p(95)=340.16ms
     http_req_blocked...............: avg=12.22µs  min=0s      med=0s      max=3.35ms  p(90)=0s       p(95)=0s
     http_req_connecting............: avg=4.08µs   min=0s      med=0s      max=2.59ms  p(90)=0s       p(95)=0s
     http_req_duration..............: avg=129.85ms min=432.2µs med=27.5ms  max=3.64s   p(90)=357.01ms p(95)=554.99ms
     http_req_failed................: 0.00%  0 out of 13278
     http_req_receiving.............: avg=350.43µs min=0s      med=0s      max=27.21ms p(90)=994.53µs p(95)=1.17ms
     http_req_sending...............: avg=38.5µs   min=0s      med=0s      max=45.22ms p(90)=0s       p(95)=0s
     http_req_tls_handshaking.......: avg=0s       min=0s      med=0s      max=0s      p(90)=0s       p(95)=0s
     http_req_waiting...............: avg=129.46ms min=432.2µs med=27.2ms  max=3.64s   p(90)=356.56ms p(95)=553.2ms
     http_reqs......................: 13278  44.07813/s
   ✓ inbox_errors...................: 0.00%  0 out of 1328
   ✓ inbox_ms.......................: avg=195.49ms min=2.53ms  med=39.8ms  max=3.64s   p(90)=529.03ms p(95)=889.91ms
     iterations.....................: 13278  44.07813/s
   ✓ leads_errors...................: 0.00%  0 out of 1327
   ✓ leads_ms.......................: avg=107.52ms min=709.3µs med=24.77ms max=1.83s   p(90)=318.14ms p(95)=426.35ms
   ✓ partner_errors.................: 0.00%  0 out of 1332
   ✓ partner_ms.....................: avg=59.52ms  min=794.2µs med=10.97ms max=1.46s   p(90)=165.84ms p(95)=272.43ms
   ✓ universities_errors............: 0.00%  0 out of 1330
   ✓ universities_ms................: avg=166.61ms min=978.7µs med=30.46ms max=2.99s   p(90)=415.71ms p(95)=574.55ms
```

## LAUNCH-A server fixes

22 Dec 2026, development only. After the load gate at a9b2301, clean npm ci with UPDATE_SENTRY_CAPACITOR unset, Node 20 with isolated PostgreSQL 16, 1,138 passed with no skips or failures, typecheck and both builds passed. The k6 figures above apply to Task 1.

| Change | Automated coverage |
|---|---|
| 2ce7eda D16 merges counselor-reviewed request evidence with the same case requirement. e17b36b D3 rejects student changes to approved files with 403 and records the refusal. | documentWorkflow.db.test.mjs covers merged requirements and policy refusals. |
| 23d15e7 D10 checks both phone fields against the verified number. | studentOtpFlow.db.test.mjs checks the old number stays until verification. |
| 54d2f88 D15 routes document and process questions to knowledge answers. | faqIntent.test.mjs includes the UK Masters documents prompt. |
| 4f73517 D8 uses active catalogue programmes, fees and intakes when published information is absent. | catalogueView.test.mjs checks the fallback model. |
| e17fac5 D12 WhatsApp reset and 89d95c3 D13 signup email verification | studentOtpFlow.db.test.mjs checks disabled actions and email input validation. |
| 73494bb P3 saves intake_term on application status changes and preserves it when omitted. | applicationWrites.db.test.mjs |

Both optional flows default off until client approval. With STUDENT_WHATSAPP_RESET=1 the /__auth actions are whatsapp_reset_request and whatsapp_reset_confirm. With STUDENT_EMAIL_VERIFICATION=1 use signup_email_code then supply email_code at signup. Live delivery, successful enabled flows, visible UI and device checks remain pending. No production changes.

## Super switches

Branch `feat/super-switches`, based on main `e271cd6`.

| Change | Check |
|---|---|
| `admin_all_branches`, `student_whatsapp_reset`, `student_email_code` added to `server/lib/switches.mjs`. Default comes from `ADMIN_ALL_BRANCHES`, `STUDENT_WHATSAPP_RESET`, `STUDENT_EMAIL_VERIFICATION` until the Super Admin changes the switch once. | superSwitches.db.test.mjs: never-changed switch follows the variable; stored value wins after a reload. |
| Switch values cached in memory, loaded at startup, refreshed every 30 s, updated at once on change. Scope checks stay synchronous. | Admin scope, WhatsApp reset and email code follow the switch without a deploy. |
| Turning all-branch access off is refused (409 `ADMINS_WITHOUT_BRANCH`) while an active Admin has no branch; the page lists them. | Test: refused with one unassigned Admin, allowed once the Admin has a branch. |
| Turning the email code on is refused (409 `EMAIL_NOT_CONFIGURED`) when no email provider is set. | Test. |

Kept in Railway: `CSP_ENFORCE` (helmet builds the policy at boot, and a bad policy could lock the Super Admin out of the page that would undo it) and database pool sizes (infrastructure).

Full suite 1,138 pass, 1 skip, 0 fail. Typecheck, `build` and `build:student` pass. No production changes.
## 22 Dec 2026 · UI-1 review db8bed6. Student filters, fit chips and document status passed local checks. Rebase and repeat after Documents V2 and LAUNCH-A merge.

From 419dc96 on feat/student-redesign. Clean Node 20 install without the Sentry override, PostgreSQL 1,223/1,223, typecheck and both builds passed. Chrome recorded 46 synthetic checks at 390 and 1280 px including Show results, unrated cards without a chip, a single Accepted passport with no edit controls, and rejected transcripts with the reason and Re-upload. Only display rows are grouped. Server refusals surface in the document alert. No production data, merge or deployment. LAUNCH-A present at e271cd6. PR #61 was read separately. Real activation after prior approval and rejection must be verified on the integrated revision.


## UI-2 public site

22 December 2026 · Local review on `feat/public-redesign` from `f73fecd`. Compared with main `ea0b6ae`. No merge, deployment or production changes.

The shared header, footer and media helpers landed in `a8da20c`. Landing `7f58c5c`, universities `3323099`, country guides `317940e`, services `db12e3a`, chat `4fb433c`, policies, deletion and 404 `cd21159`, and travel `18f13b0` followed. The contact action opens an email draft. The signed-out chat introduction leads to sign-in. Existing USD fees stay in USD without a verified conversion rate.

Clean npm install with UPDATE_SENTRY_CAPACITOR unset, Node 20.20.2, isolated PostgreSQL. All 1,213 tests passed with zero skips. Typecheck, web and student-native builds passed.

Playwright checked the four pages below plus /chat, /privacy, /terms, /delete-account, /travel and a missing URL at 360, 390 and 1280 px. All 30 combinations passed with no horizontal overflow, console errors, uncaught page errors or CSP violations. The screenshot runner switched from network idle to the rendered page after an initial timeout. Empty country and service cards were corrected before the final pass. Extra checks covered country filtering, expansion, search, reset, mobile navigation, sign-in handoff and a simulated deletion receipt. No live code or message was sent.

### Lighthouse mobile before UI-2

| Page | Performance | Accessibility | Best practices | SEO |
| --- | ---: | ---: | ---: | ---: |
| / | 70 | 96 | 100 | 100 |
| /universities | 68 | 88 | 100 | 100 |
| /destinations/united-kingdom | 67 | 88 | 100 | 100 |
| /services/university-selection | 69 | 95 | 100 | 100 |

### Lighthouse mobile after UI-2

| Page | Performance | Accessibility | Best practices | SEO |
| --- | ---: | ---: | ---: | ---: |
| / | 69 | 100 | 100 | 100 |
| /universities | 68 | 98 | 100 | 100 |
| /destinations/united-kingdom | 66 | 98 | 100 | 100 |
| /services/university-selection | 54 | 100 | 100 | 100 |

Lighthouse local mobile runs used synthetic data and the built web app. Runs with missing navigation traces (NO_NAVSTART) were discarded. The first valid result per route is shown. Service performance fell from 69 to 54 and needs a repeat check on representative hardware before approval. Single runs vary with machine load. These scores do not measure production latency.

**Next check** · Review [claims, media, service scope, contacts and policy drafts](public-site-client-review.md) with the client. Rebase after UI-1 merges and repeat with approved content. Real communications, native device behaviour and client approval remain unverified.


## 22 Dec 2026 · UI-2 review 359a02a. Services performance still variable. Recheck the 69 target before approval.

From 3f2a37a on feat/public-redesign. On /services/university-selection the local mobile trace attributed a 0.324 layout shift to the footer beneath a short spinner. The largest content element was the guide paragraph waiting on service data. There was no video on that page. Reserve viewport space and render bundled guide copy while active service data loads. No content removed. The shared entry and App scripts and styles transferred about 646 KB uncompressed compared with roughly 7 KB for the Services chunk.

Historical scores were 69 then 54. A fresh baseline scored 38, and the intermediate layout fix scored 66. The first three valid final Lighthouse mobile results scored 53, 71 and 58 (median 58). Layout shift fell to 0.010–0.018. Total blocking time varied from 52 to 785 ms. Accessibility, best practices and SEO scored 100 each. Discarded missing navigation traces. A separate pinned Chromium attempt produced no valid scores. Keep performance open until repeatable on a representative machine.

The country and home players wait for a tap. The enforced CSP test loaded a lazy thumbnail and opened one simulated player. Existing img-src https permits img.youtube.com and frame-src explicitly permits www.youtube-nocookie.com. The bare host is not used. No server edits. Local tests used synthetic fixtures with no external playback. All 30 page and width combinations passed. Clean install with Sentry override unset, Node 20, isolated PostgreSQL 1,213/1,213, typecheck and both builds passed. No merge, deployment or production changes.


## UI-2 Services mobile verification · 22 Dec 2026

The unchanged public branch at `3b94551` cleared the 69 target with a median of **71**. Five consecutive valid Lighthouse 12.8.2 mobile runs, each with a fresh Chrome profile. Local static production build, synthetic service data, enforced CSP, /services/university-selection. No other test jobs ran alongside these measurements. No traces discarded.

| Run | Performance | LCP seconds | TBT ms | CLS |
| --- | ---: | ---: | ---: | ---: |
| 1 | 72 | 5.181 | 15 | 0.010 |
| 2 | 70 | 5.646 | 15 | 0.000 |
| 3 | 71 | 5.323 | 10 | 0.010 |
| 4 | 71 | 5.342 | 13 | 0.018 |
| 5 | 71 | 5.341 | 6 | 0.010 |
| Median | 71 | 5.341 | 13 | 0.010 |

All five largest contentful paints were the service guide paragraph under the heading, `div.container > div.rounded-lg > div.p-6 > p.text-muted-foreground`. This text already paints from bundled copy while service data loads. The page has no hero image or video request. Each run transferred 762,509 bytes. Accessibility, best practices and SEO each scored 100 throughout.

### Five largest requests

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `App-CIFIZktU.js` | 250,599 | 7.0 |
| `index-C6UTl5_9.js` | 240,918 | 6.6 |
| `index-BEtVX4xs.css` | 136,795 | 4.1 |
| `App-BH4r5Var.css` | 17,763 | 11.4 |
| `plus-jakarta-sans-latin-500-normal-Bf-nb4oT.woff2` | 13,613 | 6.5 |

### Five largest JavaScript requests

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `App-CIFIZktU.js` | 250,599 | 7.0 |
| `index-C6UTl5_9.js` | 240,918 | 6.6 |
| `ServiceDetail-Dcoc6cmM.js` | 7,450 | 4.9 |
| `serviceDetails-BtzQzUVN.js` | 7,156 | 7.5 |
| `log-out-CRtwhLLm.js` | 3,279 | 6.5 |

### Five slowest requests, all JavaScript

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `users-C8tEY_5t.js` | 1,800 | 19.6 |
| `smartphone-BRzGsojR.js` | 1,693 | 19.6 |
| `log-in-n9151LHK.js` | 1,755 | 19.2 |
| `plane-CSqjZnjc.js` | 1,797 | 19.2 |
| `phone-qcVW9lle.js` | 1,890 | 14.5 |

Times are medians of local network end minus request start for each URL. These timings exclude waiting for earlier scripts to discover an asset. Lighthouse simulates a mobile connection for the overall score. Production network timings may differ.

The earlier three-run median was 58 with 532 ms median total blocking time. The repeat fell to 13 ms on the same assets. That difference is consistent with host contention, although it cannot prove the original cause. The student shell still precedes the lazy Services chunk. The two large scripts and global CSS account for 628,312 bytes. An independent public entry would require preserving verification, session handling and navigation across both shells. The requested threshold passed without changing those paths. No new preload or split was added.

The clean Node 20 rebuild produced matching entry, App and ServiceDetail asset hashes. No Sentry install override. Isolated PostgreSQL 1,213 passed, zero skips. Typecheck, web and student-native builds passed. Local Chrome checked 10 paths at 360, 390 and 1280 px. No overflow, CSP violations or console errors. Media requests used local stand-ins. No deployment or client approval.

## UI-2 Services mobile performance

22 December 2026 · 4d2c74e · Review build based on b530270. Clean npm ci with UPDATE_SENTRY_CAPACITOR unset, Node 20 with NODE_ENV=test and disposable local PostgreSQL including student redesign tests (1,231/1,231), typecheck, web build and student-native build passed. No production changes.

Compared the local production build at 203c766 (main integrated) with 4d2c74e. Playwright checked ten public routes or templates at 360, 390 and 1280 px with no horizontal overflow, console errors or CSP violations. Five interaction checks covered tap-to-play video, university search, service navigation, synthetic deletion and the chat sign-in link.

Five mobile Lighthouse runs per build on /services/university-selection. The earlier 53/71/58 spread did not reproduce. Median performance rose from 71 to 72 against a target of 69. The LCP element was the service guide paragraph (p.text-muted-foreground). LCP fell from 5.494 to 5.346 seconds. Median TBT rose from 2 to 7 ms. Text paint remains slow despite meeting the score target.

Service copy already rendered before the network fetch and embedded players already loaded on tap. Deferred the verification gate and unrelated route components and avoided mounting the extra mobile header on Services. The shared App script shrank from 251,296 to 205,905 transfer bytes. The index script still transfers 242,162 bytes. Median total transfer rose from 765,416 to 767,019 bytes with variable icon loading. No content removed. Tables rank median transfer bytes and network durations for requests observed across runs. Local request times exclude Lighthouse simulated throttling.

### Before splitting public dependencies

| Run | Performance | LCP seconds | TBT ms | CLS |
| --- | ---: | ---: | ---: | ---: |
| 1 | 71 | 5.494 | 0 | 0.010 |
| 2 | 71 | 5.487 | 0 | 0.000 |
| 3 | 71 | 5.494 | 2 | 0.010 |
| 4 | 70 | 5.635 | 25 | 0.010 |
| 5 | 68 | 5.649 | 19 | 0.000 |
| Median | 71 | 5.494 | 2 | 0.010 |

**Top five requests by size**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `App-Df_OgClN.js` | 251,296 | 7.4 |
| `index-D78MOk4J.js` | 242,082 | 4.4 |
| `index-CxDVZif8.css` | 137,660 | 4.2 |
| `App-CpcPmvzh.css` | 17,944 | 7.3 |
| `plus-jakarta-sans-latin-500-normal-Bf-nb4oT.woff2` | 13,613 | 7.2 |

**Top five requests by time**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `log-in-CX1ybg2W.js` | 1,755 | 12.6 |
| `plane-B99Japdc.js` | 1,797 | 12.3 |
| `smartphone-DqVZgloq.js` | 1,693 | 11.8 |
| `users-DJRBfKsd.js` | 1,800 | 11.1 |
| `phone-CWYHlmou.js` | 1,890 | 10.5 |

**Top five scripts by size**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `App-Df_OgClN.js` | 251,296 | 7.4 |
| `index-D78MOk4J.js` | 242,082 | 4.4 |
| `ServiceDetail-LoyDcDuc.js` | 7,450 | 4.5 |
| `serviceDetails-BtzQzUVN.js` | 7,156 | 5.6 |
| `log-out-G2iWH7Kg.js` | 3,279 | 5.9 |

**Top five scripts by time**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `log-in-CX1ybg2W.js` | 1,755 | 12.6 |
| `plane-B99Japdc.js` | 1,797 | 12.3 |
| `smartphone-DqVZgloq.js` | 1,693 | 11.8 |
| `users-DJRBfKsd.js` | 1,800 | 11.1 |
| `phone-CWYHlmou.js` | 1,890 | 10.5 |

### After splitting public dependencies

| Run | Performance | LCP seconds | TBT ms | CLS |
| --- | ---: | ---: | ---: | ---: |
| 1 | 71 | 5.488 | 11 | 0.000 |
| 2 | 72 | 5.177 | 0 | 0.000 |
| 3 | 72 | 5.346 | 7 | 0.000 |
| 4 | 73 | 5.030 | 7 | 0.010 |
| 5 | 71 | 5.458 | 0 | 0.000 |
| Median | 72 | 5.346 | 7 | 0.000 |

**Top five requests by size**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `index-DRBaRyb2.js` | 242,162 | 5.4 |
| `App-D-jejFxI.js` | 205,905 | 8.4 |
| `index-CxDVZif8.css` | 137,660 | 3.6 |
| `icon-192.png` | 44,948 | 2.8 |
| `plus-jakarta-sans-latin-500-normal-Bf-nb4oT.woff2` | 13,613 | 8.9 |

**Top five requests by time**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `log-in-Bk1QIMKR.js` | 1,764 | 12.1 |
| `plane-DTCzPbV_.js` | 1,806 | 11.8 |
| `graduation-cap-BPoJH-KU.js` | 1,836 | 10.2 |
| `smartphone-BU9nAbzO.js` | 1,702 | 9.8 |
| `arrow-right-CHa1Cwal.js` | 1,669 | 9.6 |

**Top five scripts by size**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `index-DRBaRyb2.js` | 242,162 | 5.4 |
| `App-D-jejFxI.js` | 205,905 | 8.4 |
| `ServiceDetail-Bf0SQPUL.js` | 7,472 | 5.4 |
| `serviceDetails-BtzQzUVN.js` | 7,156 | 6.0 |
| `PublicFrame-B-eWO9_Y.js` | 4,308 | 5.4 |

**Top five scripts by time**

| Asset | Transfer bytes | Request ms |
| --- | ---: | ---: |
| `log-in-Bk1QIMKR.js` | 1,764 | 12.1 |
| `plane-DTCzPbV_.js` | 1,806 | 11.8 |
| `graduation-cap-BPoJH-KU.js` | 1,836 | 10.2 |
| `smartphone-BU9nAbzO.js` | 1,702 | 9.8 |
| `arrow-right-CHa1Cwal.js` | 1,669 | 9.6 |
## UI-1 student launch QA

22 December 2026 · ed131d0 · Review build based on b530270. Clean npm ci with UPDATE_SENTRY_CAPACITOR unset, Node 20 with NODE_ENV=test and disposable local PostgreSQL including student redesign tests (1,231/1,231), typecheck, web build and student-native build passed. No production changes.

The initial two-worker suite passed 1,230/1,231. The launchScope fixture timed out connecting to PostgreSQL during migration before any staff assertions. A complete single-worker rerun against a fresh database passed without test changes.

The student filter retains the lookup failure message and removes the loaded-count explanation. The browser harness passed 47 checks at each of 360, 390 and 1280 px including short chat viewports. It checks horizontal overflow and mobile control sizes against 48 px. The 149 captures include intermediate actions.

Documents V2 uses synthetic browser responses and separate PostgreSQL handler tests. The browser checks one row per document, Accepted without edit actions, resubmission with the reason and Re-upload, Not required, Already with us, 3/4 (75%) progress and the server refusal when approval races a delete. The database test in tests/documentsV2.db.test.mjs covers activation after approval, locks, waivers and history. A connected device walkthrough remains pending.

### QA – not for release

Internal testing only. FlyMasters-1.0.2-3-QA-only.apk · com.flymasters.app · versionCode 3 · versionName 1.0.2 · target SDK 36. SHA-256 `cf33b100fc7077a747c6142ace932a0a500a3bb17fc8dc2f240198bb9f65ea71`.

1. Check out ed131d0. With Node 20, unset UPDATE_SENTRY_CAPACITOR and run `npm ci`. Set JAVA_HOME to JDK 21, ANDROID_HOME to the SDK with API 36, and ANDROID_USER_HOME to the existing QA directory. Stop if debug.keystore is absent or its certificate differs from the previous internal build.
2. Set VITE_API_BASE_URL to https://flymasters-latest-production.up.railway.app and GITHUB_SHA to the checked-out commit. Run `npm run build:student` then `npx cap sync android`. The APK points to the live API. No live account was used during verification.
3. In android run `gradlew.bat --no-daemon --max-workers=2 assembleDebug`. The initial offline build lacked two dependencies. Normal dependency resolution succeeded.
4. Verify app/build/outputs/apk/debug/app-debug.apk with `apksigner verify --print-certs`, `aapt dump badging` and SHA-256. The signing certificate matched the prior debug APK and the existing key stayed unchanged. Rebuild hashes may vary.
5. Release signing is reserved for GitHub Actions after Shiva sets ANDROID_KEYSTORE_BASE64, ANDROID_STORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD. Tested the workflow guard locally with dummy inputs. Each omitted value stopped the guard and identified the missing secret. No release signing or workflow dispatch.
## LAUNCH-B

22 Dec 2026 · fix/launch-b from b530270, clean start. No changes to production, switches or document status.

| Commit | Red test and change |
|---|---|
| 024ffce | studentOtpFlow.db.test.mjs expected one audit entry and found zero. The profile sends a code to the new number via the existing signup limits. Verification commits the number and audit together. Simulated delivery, rollback and concurrent verification tested. |
| d5212e8 | launchScope.db.test.mjs found no popup claim. HYD and VZG repeat feed requests now claim a popup once per recipient using delivered_at. Read state stays separate and snooze resets delivery. |
| 534ca89 | adminPagePhase.test.ts initially lacked the phase helper. The route now waits for successful full state before rendering lists and retains the retry control on errors. |
| ba7d82a | prelaunchCleanup.test.mjs initially lacked the script. Tests cover local-only arguments, backup requirement and preview versus deactivation SQL with a mock. No production execution. |
| 4506ace | authWorker.test.mjs caught interception of /auth. The worker previously handled any same-origin GET outside a small exclusion list and registered on sign-in. Registration skips auth, static caching is allowlisted and /sw.js revalidates independently of hashed assets. Production network cause unconfirmed. |

LAUNCH-B review correction (supersedes ba7d82a). Run `node scripts/prelaunch-cleanup.mjs` for a read-only preview on the configured database. It reports every active Nepal catalogue university with ID, name, creation date and distinct student count across favourites, shortlists and applications with identifiable links. Name-only links cannot be counted. QA checklist and student selections remain restricted to QA records. Signup-code configuration is reported without its value. Historical usage is unknown.

After independently verifying the backup, apply requires `--apply --backup-id ID --ids ID1,ID2` and **also** `--confirm-production` for non-local databases or production environments. The script prints the preview first, rejects unknown or ambiguous selections, and deactivates only explicitly selected rows. No hard deletes. A backup ID does not verify that a backup exists. Tests used temporary loopback tables and simulated remote arguments. No production execution.

Next verify delivery on a phone, dismissal on a second device, Admin navigation and Retry in a browser, and the sign-in console on a deployed build.

Clean npm ci with UPDATE_SENTRY_CAPACITOR unset, Node 20.20.2 and isolated PostgreSQL 16. First run passed 1,142/1,144. Explicit worker routing failed the public-route inventory and a simulated partner session expired during a 35-minute fixture. Moved worker cache control to existing static middleware. All 14 focused route and worker checks passed. With expiry unchanged, full rerun passed 1,144/1,144, zero skipped. Typecheck, web build and student build passed. No deployment or live testing.

## Student QA December 22

22 Dec 2026 · fix/student-qa · clean base origin/main 77180ec. Student only. No deployment or real deletion.

- BUG-07 4b208af · Search wording and optional matched_program under the school. Server c44ad23 filters by programme but omits its name. Confirm the field and retest a programme-only match and a university-only result together before acceptance.
- BUG-14 91d3ce5 · Earlier versions oldest first. Each file uses uploaded_at, then the timestamp from its generated path, then created_at. Review time comes from that file. A legacy file without any distinct upload timestamp cannot be dated more precisely.
- BUG-04/03 f84c626 · English test, year and city from saved profile or lead preferences.
- BUG-05 ef360b3 · The summary hides the internal key list. Edit still sends the expected field.
- BUG-08 45c5ab7 · Explicit AI suggestions and neutral favourites have separate labels.
- BUG-18 d864f59 · Confirm DELETE through the form, receive a simulated 202 and check Request received after sign-out.

Clean npm ci, Node 20 isolated PostgreSQL with redesign tests 1237/1237, typecheck, web and native web assets passed. Browser-check passed 47 cases at each of 360, 390 and 1280 px using intercepted responses including post-onboarding data. Live API and physical device acceptance pending.

## Student branch picker

22 Dec 2026 · fix/student-qa · 791a539 after 3ee16c4, base 77180ec. Student UI only.

Phone → optional home city for matching → nearest branch or Not sure → signup → WhatsApp verification. A unique city match is preselected. Multiple matches move first. Lists over eight support search. Explicit choices use top-level branch_id. Not sure and unavailable lists omit the field. Me and Profile show the assigned branch read-only and direct changes to the counselor.

Clean npm ci, Node 20 isolated PostgreSQL including redesign tests 1,237/1,237, typecheck, web and student-native builds passed. Browser-check passed 49 cases per width at 360, 390 and 1280 with synthetic data. The initial 503 case exposed a global error notice. The optional lookup now handles failure locally. The rerun checked omission, exact 400 feedback, search, selection, city matching and read-only display. No deployment or real signup.

GET /api/public/branches is absent from origin/main 77180ec. After server integration rebase and repeat with local API data, including verification of persisted assignments.

## Student recovery

23 Dec 2026 · fix/student-qa from c70ea8e · 7b20692 and 5fdf1de. Student UI only. Signup sends home_city and only explicitly selected branch_id. No branch write from chat. Assignment stays read-only. Forgot password offers both methods and handles unavailable responses on submission without probing accounts. Both unavailable leads to WhatsApp support.

Clean npm ci, Node 20, typecheck and web and student-native builds passed. Initial 1,236/1,237 included an obsolete test expecting the branch question. Removed the step at source and verified the direct transition to WhatsApp. Fresh isolated PostgreSQL suite including redesign passed 1,237/1,237. Playwright passed 159 checks across 360/390/1280, including synthetic wrong code, rate limit, reset success, 404, 503 and fallback. Contract reference 9dc9b85. Provider delivery and integrated server verification pending. No production actions.
## QA smoke fixes

22 Dec 2026 · fix/qa-bugs from clean 77180ec. Local Node 20 and loopback PostgreSQL, simulated message providers. No student redesign or student dashboard edits. No production access or execution of repair scripts.

| Item | Implementation and verification |
|---|---|
| BUG-09 dbe52ac | studentConversion.test.mjs and telecallerQueue.db.test.mjs cover missing branch, qualification and caller scope. Conversion persists the lead branch or sole eligible staff branch. Cross-branch assignment cannot implicitly transfer a student. scripts/student-branch-preview.mjs prints student and proposed branch IDs only. Null requires review. |
| BUG-06 a738e16 | qaCatalog.test.mjs covers blanks, quote matching and referenced candidates. scripts/usa-catalog-preview.mjs is read-only. The suggested keeper uses reference count, then ID. Name matches may be distinct campuses. Review before any separate backed-up merge. |
| BUG-07 1089b8e | qaProgramSearch.test.mjs uses temporary tables for programme, course and specialization matches with country and active filters. |
| BUG-12 4809597 | studentOtpFlow.db.test.mjs reproduced a staff account accepted by student password sign-in. Refuse staff sessions on this path and MFA completion. Student localStorage and staff tab sessionStorage already use different keys. The exact reported timed loss after normal staff login was not reproduced. |
| BUG-13 c45130a | qaHandoff.test.mjs checks actual staff responses and recent activity before an automatic handoff. Five minutes is the assumed activity interval. |
| BUG-11 a85328a | qaLeadRecovery.test.ts checks 409 classification and one reload per Admin path within 60 seconds. The refreshed lead uses the existing student redirect. A deployed chunk transition still needs browser verification. |
| BUG-18 07ea276 | erasure.db.test.mjs checks name and email before approval on the Super Admin queue. |
| BUG-01 6ada88b, BUG-02 411088d, BUG-10 5c0d095, BUG-15 fc4f929 | qaStaff01/02/10/15 source assertions cover counselor rate, mobile telecaller identity, attributed call events and responsive status controls. Target screens inferred from the brief. Check actual rendering in browser. Legacy notes without events cannot establish an actor. |

Initial suite reported 1,151 passes and four failures including the file-level failure. A signup connection timeout passed on retry. The alert fixture lacked a branch and the queue fixture expected unconditional rejection of unbranched conversions. Updated both to exercise the new branch rule, preserving rejected wrong callers and incomplete qualification. Focused reruns passed.

Final verification with clean npm ci, Node 20.20.2 and NODE_ENV=test passed 1,154/1,154 with zero skips. Typecheck, build and build:student passed. The original failed file no longer counted separately.


## Word uploads

25 Dec 2026 · fix/word-uploads from clean main f7f4dee · c29a012. The old file check refused a Word signature. An initial integration fixture lacked the setup route. After enabling it the test caught an assumption that every setup item has a pinned row. The corrected local flow passed in both branches.

Admin setup → counselor request → student raw or JSON upload → document save → assigned counselor file retrieval. Synthetic DOC header and DOCX archive fixtures returned identical bytes. Checked normal MIME, octet-stream, unrelated archives, mismatched extensions and prohibited request types. Existing 20 MB cap retained. No desktop Word rendering or production access. Hosted review and client acceptance pending.
Node 20 passed 1,222 suite and 92 student tests with zero skips. Typecheck and both builds passed.


## Admin consolidation

25 Dec 2026 · feat/admin-merge-repeats · 847cceb based on b75ef16. Owner reports b75ef16 live. Verified the following merges from main history.

| PR | Main commit | Delivered |
|---|---|---|
| #77 | 6a39483 | BUG-45 · Unknown student links show Page not found. |
| #78 | 7990f89 | Step 5 · Applications, offer reply dates and one actionable next step. |
| #79 | 6e29af5 | BUG-129 · Document review notices use complete sentences. |
| #80 | 28b8c53 | Word uploads for document types that allow them. |
| #81 | 0514e72 | Removed unused code. |
| #82 | b75ef16 | Collapsible Admin navigation. |

Staff uses the scoped team roster and existing workload records. Assign work keeps both queues with single assignment, bulk counselor assignment and waiting times. The dashboard links to Staff and groups assignment activity with handovers. Super Admin can open Deletion requests in Controls & activity → Approvals. No database, server, profile route or authorization changes.

- Node 20 with isolated local PostgreSQL. Main suite 1,246 passed, student suite 99 passed, zero failed or skipped. Typecheck, build and build:student passed.
- adminMenu and adminMenuLayout verify redirects, role visibility, detail highlights and badge totals. teamStatus uses scoped route fixtures to verify roster and detail access for Super Admin, Admin and Branch Head in both Hyderabad and Vizag.
- Local headless Chrome with synthetic API responses passed all six role and branch combinations. Checked Staff filtering, dual-role links, selected assignment request and switching back to leads. No hosted browser or production writes. Hosted verification and sign-off pending.


## Approvals and messages

25 Dec 2026 · fix/approvals-count-and-error-messages · 244e1bc03c394c41799de0e044f57a287f670b9b from main fda5996. Owner reports #83, #84 and #85 live.

- Controls & activity counts pending transfers and account deletions once per request. Both lists refresh after a decision. A partial read leaves the available queue usable without showing a misleading total. Super Admin access is unchanged.
- Shared server handling keeps intentional messages and HTTP statuses. Unexpected failures retain scrubbed stack and cause diagnostics on the server. No schema, package, student screen or website changes.
- Node 20.20.2 and isolated local PostgreSQL. First main run 1,257/1,258. Catalogue timing was 1,090.3 ms against a 1,000 ms threshold. Rerun with the same threshold and data size passed in 731.9 ms separately, and all remaining main tests passed 1,257/1,257. Student tests 99/99. Total 1,357 passed across runs, none skipped. Typecheck, build and build:student passed.
- approvalCounts.test.mjs and requestErrors.test.mjs cover queue totals, partial failure, pagination, response contracts and diagnostics. Local headless Chrome component check with synthetic responses showed 3 → 2 → 1 → 0 after transfer acceptance, decline and permanent deletion approval. No real account affected.
- Review, hosted verification and acceptance pending. No merge or deployment.

### PR #87 review follow-up · 25 Dec 2026

[PR #87](https://github.com/rajeshvarma-git/FlyMasters-Latest/pull/87) · 8f88c2c375242fbfe2289461763bc43624d3f087. Restored staff-facing explanations for delivery, transfers, catalogue operations, coverage and referral allocation. Delivery receipts and immediate replies use consistent wording. Retry decisions retain their codes.

Local Node 20 and isolated PostgreSQL. The first focused run exposed a missing field in the test query. After including it, 26/26 focused checks passed. Full verification passed with 1,267 main tests plus the separately run catalogue benchmark and 99 student tests (1,368 total, zero skipped). Typecheck and both builds passed. WhatsApp provider responses were simulated. No live sends, merge or deployment. Awaiting re-review.
