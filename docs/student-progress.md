# FlyMasters student journey

Blue shows the plan. Green ticks cover only the named implementation. Amber means partial work. Grey means review pending. No tick grants release approval.

```mermaid
flowchart TD
  A0["01 · Entry and signup"]:::plan --> B0["✓ Chat entry"]:::done
  B0 --> A1
  A1["02 · WhatsApp"]:::plan --> B1["Local pass · live OTP pending"]:::partial
  B1 --> A2
  A2["03 · Guided chat"]:::plan --> B2["✓ Separate degrees"]:::done
  B2 --> A3
  A3["04 · Profile and CRM"]:::plan --> B3["✓ Atomic save"]:::done
  B3 --> A4
  A4["05 · Course matches"]:::plan --> B4["✓ Degree + field"]:::done
  B4 --> A5
  A5["06 · My preferences"]:::plan --> B5["✓ Add and rank"]:::done
  B5 --> A6
  A6["07 · Conversion"]:::plan --> B6["✓ Conversion and rollback"]:::done
  B6 --> A7
  A7["08 · Assignment"]:::plan --> B7["✓ Standard caller and counselor assignment"]:::done
  B7 --> A8
  A8["09 · Applications"]:::plan --> B8["✓ Consent and atomic start"]:::done
  B8 --> A9
  A9["10 · Documents"]:::plan --> B9["Degree filter only"]:::partial
  B9 --> A10
  A10["11 · Tracking"]:::plan --> B10["Review sync"]:::review
  B10 --> A11
  A11["12 · Release"]:::plan --> B11["QA pending"]:::partial
  classDef plan fill:#1460cb,color:#fff,stroke:#104ea1
  classDef done fill:#dcfce7,color:#14532d,stroke:#16a34a
  classDef partial fill:#fff1ce,color:#78350f,stroke:#d97706
  classDef review fill:#f1f5f9,color:#334155,stroke:#94a3b8
  linkStyle default stroke:#2563eb,stroke-width:3px
```

## How to confirm a change

1. Compare the branch with main. List the changed screen, API, storage and every portal using them.
2. Test one successful action, one denied action and a retry. Check both the sending and receiving portal after refresh. For shared alerts, check Admin, Telecaller and Counselor together.
3. Run the existing suite on disposable PostgreSQL 16, typecheck and build. Record failures and skips. Keep browser, provider and owner approval separate.

## Next verification · 02

On 13 December 2026 the Railway production service reported main cfd1a3a and a successful database health check. Its WhatsApp status reported outbound settings present, appSecretSet false and webhookReady false. The credentials flag only checks configuration. The production handler rejects unsigned or unverifiable callbacks. No live OTP was sent in this check.

Verify the intended environment and revision. Have the operator configure WHATSAPP_APP_SECRET securely, check the webhook verify token and confirm Meta subscribes to messages at /api/whatsapp/webhook. On a test deployment of the student branch, use an approved test account and number. Pass when one real code arrives, the matching provider ID gets a signed delivered or read receipt, verification opens chat once, and refresh retains verification and answers. Measure phone arrival separately from API response time. Check a staff reply in both directions.

## Local timing check · 02–03

Run tests/studentOtpFlow.db.test.mjs with TEST_DATABASE_URL pointing at disposable PostgreSQL 16 and FM_OTP_BENCH=1000. The test uses HTTP and simulated Meta responses. It seeds 1,000 unrelated rows each for profiles, leads and verifications. One warm-up journey is excluded. Median milliseconds over 12 sequential signups compared with 6c7c9e6 follow.

| Request | Before | After |
|---|---:|---:|
| Signup |36.9|38.2|
| Verification status |6.5|2.9|
| Request code |8.9|4.1|
| Verify code |27.7|11.1|
| Chat load or reload |8.2|7.9|
| Chat answer or confirmation |10.7|11.3|

The improvement is concentrated in OTP processing. The sample excludes browser rendering, network and provider latency, concurrent load and real catalogue data. Signup and chat improvements remain unproven. The build still warns about a large App bundle.

### Step 5 · S16–S17 · 17 December 2026 · Browser acceptance pending

- [x] Compared main and fix/student-atomic-intake at 4036752. In server/routes/core.mjs a single assignment could enter both alert_queue and notifications. Three strengthened PostgreSQL cases reproduced two deliveries each before the fix.
- [x] bdbe9ec uses the queued alert when available and keeps the inbox fallback. Super Admin conversion keeps the transactional counselor notice and separate manager notices. No historical records changed.
- [x] tests/leadAssignmentAuthz.db.test.mjs counts both stores for telecaller transfers, counselor calling, regular assignment and same/different counselor preselection. The two-branch tests also check scope, personal history, conversion credit, competing writes and retry. Full PostgreSQL 16 suite passed 952/952 with zero skips. Typecheck and build passed with a bundle size warning.
- [x] Rechecked development d274752 including bdbe9ec against main 4036752. The separate PostgreSQL run passed 952/952 with zero skips, including scope denial, personal caller history, both preselection paths, bulk retry and alert lifecycle. Typecheck, build and diff checks passed. The bundle warning remains.
- [x] Local fixture preparation only. Hyderabad and Vizag each have Admin, Branch Head, Telecaller, two counselors, two students with seeded chat history and two partners. One student per branch has referral attribution. One shared Super Admin brings the total to 19 accounts and 30 leads. Startup checked referral presence and student access state. No actual sign-in or provider delivery was tested here.
- [ ] Both branches still require visible checks for every role above, including badge counts, landing pages, transfers, conversation continuity and partner isolation. Chrome denied the local site before navigation without an approval prompt. The app and both PostgreSQL instances stopped.
- [x] Step 5 automated follow-up at f72a5c1. Hyderabad and Vizag each passed same and different counselor handoffs in leadAssignmentAuthz.db.test.mjs. Both directions checked foreign Admin visibility and denied assignment, a single conversion audit after retry, retained caller credit, picker eligibility, stale writes and recipient delivery across both stores. PostgreSQL 16 suite passed 955/955 with zero skips. Typecheck, build and diff checks passed. The browser denied access before login. All seven portal roles remain unverified on screen in both branches.
- [ ] T07 visible walkthrough. Browser permission denied the isolated site before navigation. No portal received browser sign-off. No live provider test or release approval in this run.

Next, use the patched build with Hyderabad and Vizag test accounts. Repeat with a Telecaller and a Counselor calling, then assign the same or another eligible counselor. Refresh Student, Admin, Branch Head, Super Admin and both staff views. Verify one conversion, one active counselor, one correct alert per recipient across both surfaces, preserved chat and credit, former caller history only and no cross-branch access. Repeat the Super Admin exception and check partner visibility on a referred case.

## Next verification · 08

Run T07 in the browser with two branches. Pass when a scoped Admin can assign a counselor as the caller, the caller logs contact and converts once on retry, and Admin sees the student awaiting assignment after refresh. In separate runs, assign the same employee and another eligible counselor. Both paths must preserve conversion credit and the conversation, and another branch must have no access or writes.

The standard path keeps counselor assignment manual. The same revision introduces a Super Admin exception for explicit counselor preselection or direct conversion. An eligible preselection activates at conversion. If it becomes invalid, the student waits for manual assignment. The baseline and workbook specify manual handoff. Record the owner's decision on this exception separately before release acceptance.

## Checklist follow-up · 10

Trace UK checklist publication from Super Admin through counselor activation to student upload. Confirm that another country and branch remain isolated.

## Staging checks · 08–09

On staging, reorder three universities and refresh staff views. Verify the accepted shortlist shows the same choices and confirm ADMIN_SCOPE_ENFORCED is enabled for branch-limited Admin accounts. Test Open, Dismiss and Snooze across two browser sessions, including a failed save and refresh. Check inbox badges against actual unread rows. Use two branches and a counselor who also calls. Convert once, assign manually and reload both portals. Confirm only the assigned counselor has access and no resolved alert reappears. Accept a shortlist, double-click Start and confirm a single application and history event. Check withdrawal, submission and reassignment across all three portals.

## Staging checks · 05–07

Test a BTech graduate requesting a master's in Computer Science on staging. Confirm the chat and dashboard show the same active matches ahead of country-only options. Change the intended degree and check again. Confirm the completed degree stays unchanged. Then add three universities, reorder, reload and verify the same order on Shortlists. No application or staff alert should exist before a separate explicit request. Convert as the assigned caller, refresh both portals and verify one history event, one admin alert and no automatic counselor.

| Stage | Control | Evidence and remaining checks |
|---|---|---|
|01|S01 S03 S13|0cd5e31 and studentChatVerification tests. Verify social entry and referral attribution through admin.|
|02|S02 S12|server/student/whatsapp.ts and studentOtpFlow.db cover signed simulated receipts, duplicate sends, failures, retry, expiry, attempt limits, rollback and single consumption. Live delivery pending.|
|03|S04–06|studentIntake tests. Verify summary edits and no false resume on mobile.|
|04|S07–11|a9c4684 and studentAtomic tests. Check historic records and concurrent writes against staging.|
|05|S14|studentMatches tests and isolated PGlite query passed for active MSc, inactive, wrong degree and near-match subject. Switching Masters to Bachelors returned MSc then BTech in an isolated database. Staging, eligibility, budget and intake remain unverified.|
|06|S15|StudentUniversities Add saves a favorite. studentRanking tests and isolated PGlite confirmed rank persistence, isolation and stale rejection. Read-only rankings connected to Admin lead/student details, caller and counselor views and accepted shortlist. staffPreferences.db verifies ordering, scoped access, conversion handoff and no application creation. Component checks covered late responses and on-demand loading. Staging pending.|
|07|S17|Both caller screens use shared conversion checks. studentConversion covers stale owner, branch, required fields and retries. Ordinary conversion leaves counselor ownership open. The new Super Admin exception has separate checks and awaits an architecture decision. Verify staff history and handoff in the browser.|
|08|S16|Leadalerts separates the queues. scopeGuards verifies SQL-only caller assignment and branch denial. counselorOpenLead.db and leadAssignmentAuthz.db cover assigning a counselor as caller, conversion, same-person manual counselor assignment, conversion credit and denial outside a branch Admin’s scope. Browser T07 and the exception decision remain open.|
|09|S18|applicationWrites.db verifies current counselor and branch, consent, retries, rollback, course and intake separation, mirrored summaries and stale writes. Admin Applications already renders the counselor name. Live transitions, legacy links and notification delivery still need acceptance.|
|10|S19–20|documentTargeting tests cover degree. Check published country list through upload and review.|
|11|S18 S21–26|Admin, Telecaller and Counselor badges count inbox rows separately from pop-ups. React component checks reproduced and verified retry for failed Open, Dismiss and Snooze. alertLifecycle.db covers ownership, expiry, conversion and later assignment. Earlier converted records were not backfilled. Cross-device QA, submission history, shared chat, privacy, performance and mobile remain open.|
|12|S27–28|15 Dec 2026 reviewed fe73ae6, then the shared head of main and this branch. Local suite without PostgreSQL: 689 passed, 0 failed, 262 skipped. Full disposable PostgreSQL 16 suite with serial test files: 951 passed, 0 failed or skipped. The focused PostgreSQL run also passed all 41 checks across counselorOpenLead, leadAssignmentAuthz, staffPreferences, applicationWrites, studentOtpFlow and alertLifecycle. Typecheck and build passed with a large-chunk warning. No CI runs returned for the reviewed head. Live browser QA, real WhatsApp delivery and owner approval remain pending.|

### Prior verification

14 Dec 2026 focused local review at b372cb5 against main c69a7be (11 ahead, 2 behind). All 14 changed test files plus documentTargeting ran with locally installed dependencies. 54 passed, 0 failed, 6 PostgreSQL checks skipped without TEST_DATABASE_URL. No CI runs returned for either head. Full suite, typecheck and build were not repeated. Live QA and owner approval remain pending.

Earlier isolated PostgreSQL 16 run passed 917 with zero failures or skips, including studentOtpFlow.db, alertLifecycle.db and staffPreferences.db. Project typecheck, focused server typecheck for whatsapp.ts and build passed with bundle warning. Earlier PostgreSQL 16 local comparison on 13 Dec 2026 — main cfd1a3a passed 886, branch 774d23e passed 913, both zero failures and skips. Eight additional local assertions covered course matching, rank isolation, stale order, caller changes, conversion and retry. Typecheck and build passed with bundle warning. An exploratory PG19 run hit concurrent pgcrypto creation. Staging, browser, WhatsApp and owner approval pending.

[Architecture baseline](student-architecture-baseline.md) · Development branch fix/student-atomic-intake supersedes the historical branch reference for this review. Keep main unchanged until acceptance.
