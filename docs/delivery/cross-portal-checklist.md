> **Closed on 26 Dec 2026.** Kept for history. Current: [tracker](MASTER-TRACKER.md) · [issues](ISSUES.md) · [test log](TEST-LOG.md) · [architecture](../ARCHITECTURE.md).

# FlyMasters cross-portal delivery checklist

25 Dec · [Step 5](evidence.md#step-5-applications-and-journey) · S18/T08 local checks passed. Hosted QA pending for course, intake, correction history, accepted offers, reply dates and single-task priority after reload. Verify one alert per date edit and no locked uploads on Home.

25 Dec · [Step 4](evidence.md#step-4-documents-and-checklists) · Verify a requested upload, refusal of unrelated items, receipt after reload, status agreement and publication warnings in both branches. Hosted checks pending. Send an overdue reminder unchanged and verify “2 days late” after reload.

25 Dec · [Step 2 local checks](evidence.md#step-2-sign-in-and-sign-up) · PR #75 carry-over · Check link, dismissal, reload and erasure of website reviews. PR #75 re-review · Check sleep and reload, prior work after verification, repeat enquiries and ambiguous matches. Live delivery and device QA pending.

24 Dec · [Step 1](evidence.md#step-1-branches-and-dates) · Verify first placement, immediate Super Admin transfers, unchanged ownership on pending requests in both directions, a single unread student notice after approval and stable dates across three reloads. Hosted checks pending.

24 Dec · [Monitoring checks](evidence.md#step-0-monitoring) · Check the reference and Reload at 360 px, scoped access after reload, and editing older messages. Confirm normal dated saves trigger no missing-date alert. Step 0 live QA reported complete by the release lead (#73).

23 Dec · [FINAL-LAUNCH](evidence.md#final-launch) · Check recovery with both, either and neither method configured. Verify matching programme labels and country isolation. Live acceptance pending.

23 Dec 2026 · 5fdf1de · Student signup city and dual recovery passed simulated browser checks. Admin status unchanged. Integrated verification pending.

22 Dec 2026 · 791a539 · Student branch picker and read-only assignment passed local browser checks. Server integration and client approval pending. Admin permissions unchanged.

22 Dec 2026 · [UI-1 student QA](evidence.md#student-qa-december-22) · d864f59 · 1237 tests and 141 local browser checks passed. Programme match text awaits the server field.
23 Dec 2026 · BUG-09 development · Check that signup, partner fallback and generic writes use the same Head Office. Verify city placement on onboarding, Head Office selection, default review, branch moves, owner removal, receiving alerts and same-branch counselor assignment in both branches. Browser acceptance pending. [Evidence](evidence.md#bug-09-routing).

22 Dec 2026 · [UI-2 Services mobile performance · 4d2c74e](evidence.md#ui-2-services-mobile-performance). Public Services mobile Lighthouse median 72. Public page layouts and synthetic interactions passed locally. Content review pending.
22 Dec 2026 · [UI-1 student launch QA · ed131d0](evidence.md#ui-1-student-launch-qa). Student filters omit loaded counts. Documents V2, 48 px mobile controls and the QA build passed local checks. Physical device review pending.

**Admin rollout · LAUNCH-A.** Admin access defaults to assigned branches. Super Admin stays global. Before deploying to an environment with global Admin access, set `ADMIN_ALL_BRANCHES=true` on the application service to preserve that access temporarily. Leave it off in already scoped environments. In Super Admin → Users → Admin branch coverage, review every account, assign explicit memberships and confirm zero missing with the owner. After approval remove the override, restart and verify both branches. An unassigned scoped Admin can lose access. The former enforcement setting has no effect.


**21 Dec 2026 · LAUNCH-A (development only).** Branch access, reminders, staff mobile and APK workflow changes. Local Node 20 suite passed 1,134/1,134. Visual 360 px QA, signed artifact and live timings pending. [Evidence](evidence.md#launch-a).

**21 December 2026 · JOURNEY-2b CSP · 4585afd.** Counselor document preview, Finance invoices and public video embeds built. Node 20 focused checks passed 20/20. Visible browser, production reporting and owner approval pending.

**21 December 2026 · JOURNEY-2 review and 2b · 51a530e, b4e26ed, a8a0d41.** Node 20 and PostgreSQL passed 1,127/1,127. Search took 332 ms on 190,000 synthetic rows. Shared connections, login credit, import cleanup, advisor filters, session headers, CSP, university pagination and profile scroll changes built on dev. Browser, device and owner acceptance pending.

**21 December 2026 · JOURNEY-2 · 49afb43.** Phone and email sign-in, WhatsApp verification, guided resume, referral continuity and device sign-out tested locally with synthetic accounts. Super Admin diagnostics and catalogue maintenance built in 69cb6b7, 94ba5b8 and d2cbd98. Real phones, hosted Sentry and client acceptance remain pending.

**21 December 2026 · OPS-A review · fb062f1.** Production accepts missing markers with a warning. Staging and previews require a staging marker. Separate reporting projects, scrubbed errors, endpoint traces and 5xx/network references built. Hosted and device checks pending. [Deployment order](environments.md)

**21 December 2026 · OPS-A · 7617468.** All portals and student Android. Request references, restricted monitoring, readiness, staging checks and encrypted backup job built. Hosted configuration, restore rehearsal, browser/device QA and owner sign-off pending. JOURNEY-3 verified in production per owner report. [Evidence](evidence.md#ops-a)

**20 December 2026 · STORE-1 deletion · 9a9d2ae.** Profile confirmation, public phone OTP, session revocation, Super Admin queue and erasure built and locally tested in both branches. [QA evidence](evidence.md#student-erasure). Browser, device, provider delivery and client acceptance pending. Retention wording review is non-blocking.

**20 December 2026 · AI-1 and STORE-1 · 08fbafe.** Catalogue answers, case chat refresh, Nexus folder filtering, counselor document labels, reviewer demo and deletion requests built and locally tested. [Evidence and release holds](evidence.md#ai-1-and-store-1). Signing secrets, erasure policy, client copy, browser, device and client acceptance pending.

**20 December 2026 · JOURNEY-1 edge checks · 3ed53c0.** [50/50 focused tests](evidence.md#journey-1-edge-checks) passed with Hyderabad and Vizag fixtures. Visible profile and remaining browser checks still open.

**20 December 2026 · JOURNEY-1 browser · 3c8944f.** Hyderabad and Vizag reached offer accepted with one shared document at 100%. Branch employee visibility fixed and retested. Profile retry and full acceptance pending. [Browser evidence](evidence.md#journey-1-browser)

**20 December 2026 · JOURNEY-1 · ece48d7.** Catalogue, Documents setup, Checklist builder, Shortlists and Applications updated. Local checks passed. Browser and client checks pending. [Evidence](evidence.md#journey-1)

**20 December 2026 · HIST10–11 · 0af3317.** Case chat, student records and staff history — acting roles and Messages totals built and tested locally in both branches. Browser verification and client approval pending. [Evidence](evidence.md#case-message-roles)

**20 December 2026 · HIST7–9 · fa326f3.** Counselor conversion archive and rate, calling alerts and notification cleanup built and tested locally. Browser and client checks pending. [Evidence](evidence.md#conversion-archive)

**20 December 2026 · HIST1–6 · de21b39.** Leads, Students, Telecallers and Counselors — actor timelines, caller archive, conversion credit and case chat totals built and tested locally. Browser verification and client approval pending. [Evidence](evidence.md#lead-history)


**20 December 2026 · CAT7 · Development 4ab48dd.** [Local read benchmarks and workbook checks](evidence.md#cat7). Pending full 707-file reconciliation on a local copy, visible browser verification and client approval. Hold production imports.

**20 December 2026 · Catalogue v2 · Development 231f2e9.** Historical import checklist superseded by the 21 December JOURNEY-3 verification.

**20 December 2026 · FIX-C1–C5 · Development only.** [Node 20 and chat regression evidence](evidence.md#counselor-and-chat-fixes). Retest counselor state, consecutive questions, one open callback within 24 hours and Admin labels after review. Browser and client acceptance pending.


**19 December 2026 · Tabs and student mobile follow-up.** [T1–T2 and M1–M7](evidence.md#tabs-and-mobile) on development. Staff logins are independent per tab. Local a2ffbe5 passed 990/990, typecheck and build. Debug APK signature verified. Android retest, authenticated browser verification and client sign-off remain pending.


**19 December 2026 · AUTH A1–A13 on development.** [Identity and access evidence](evidence.md#auth-validation) covers registration, contact ownership, sign-in limits and staff name visibility. Local PostgreSQL 986/986, typecheck and build passed at implementation 3f13dee. Browser verification, real delivery and client acceptance remain pending.


**19 December 2026 · R4 development through 3e90c40.** Local regression 980/980, typecheck and web build passed. Student Android debug package built. Visible phone, cross-tab and live Android journeys pending. Release on hold. See [R4 evidence](evidence.md#r4-local-checks).


- [ ] 19 December 2026 · F1–F3 and D1 · Verify partner name and permitted stage only, library activation, picker identity and the student journey after cleanup in both branches. Visible acceptance pending.

- [ ] S1–S7 · Verify the simplified menus, legacy staff redirects, cold-lead alert removal, conversion names and currency display in both branches. [Status report](feature-status.md).

- [ ] 18 December 2026 · cdc7aca · Check saved academics, required document totals, one initial state request, single-click tabs and [role badges](feature-status.md) with HR on and off. No browser sign-off yet.

- [ ] 18 December 2026 · R3 items 5–21 · dc93db5 · [Development evidence](evidence.md). Run visible T08–T10 in Hyderabad and Vizag. Compare scoped rosters, document review, dashboard actions, reminders and OTP-only delivery.

- [ ] 18 December 2026 · R3 development 9b48421 · Verify T08/T09 visibly in both branches after counselor-only approval, audited waivers, unified progress and academic edits. Confirm Railway timings separately.
- [ ] 18 December 2026 · R2 fb20f80 · T08 · Student, assigned counselor, Admin and Branch Head application history, reassignment and branch document permissions verified locally in Hyderabad and Vizag fixtures. Ready for visible browser check. Acceptance pending.
- [ ] 18 December 2026 · R1 e83f162 · T09 · Super Admin publish, counselor activation and upload grant, student replacement, branch isolation and competing reviews verified in isolated Hyderabad and Vizag tests. Ready for visible browser check. Acceptance pending.
**18 December 2026 · Visible development verification blocked at e3f7bae**

- [x] Local build and fixture checks passed for Hyderabad and Vizag with 19 synthetic accounts and 30 leads. App and database stopped after the attempt.
- [ ] Browser permissions denied the loopback origin before login. Zero visible portal sessions verified. Repeat role routing, profile refresh, notification counts and cross-branch checks after access is allowed. Prior automated evidence remains separate.

**18 December 2026 | [Dashboard read safety](evidence.md#dashboard-read-safety) | [1dd5204](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/1dd5204) | Development only**

- [x] Two concurrent counselors kept their own student records and alerts. Refreshing the tested dashboards left the shared chat profile, accounts, shortlists and WhatsApp routing unchanged.
- [x] A student received one alert per counselor message or shortlist addition. Two concurrent messages to one counselor produced one unread alert with a count of two. Marking alerts read left the other recipient’s alerts unchanged.
- [x] Synthetic Ameerpet and Kompally handler checks and Hyderabad and Vizag regressions passed. The full local suite passed 966/966 with zero skips. Typecheck and build passed.
- [x] Sampled Super Admin, scoped Admin, Branch Head, counselor, telecaller, student, partner and accountant/HR reads. Supplied scopes tested data filtering. Live membership enforcement and full UI navigation remain open.
- [ ] Keep live counselor testing on hold. Verify prior shared profile values against a trusted snapshot and repeat simultaneous refresh, edit and dismissal in isolated visible browsers. Admin branch enforcement remains unchanged.

**17 December 2026 | [Production audit](evidence.md#production-audit) | ee34431 | Release on hold**

- [x] Visible Chrome ran 22 read-only checks. 21 passed, including 12 signed-out redirects. LIVE-22 failed on staff sign-in contrast.
- [x] UX-01 corrected in development at b317a0a. Prompt contrast improved from 3.88:1 to 7.19:1. Seven focused tests passed.
- [ ] Retest the deployed prompt at 390 × 844 and 1280 × 800 with keyboard focus after an authorized release.
- [ ] ENV-01 and AUTH-01 blocked 164 checks (38 original, 120 extended, six persona). Verify isolation and role sessions before any live workflow run.
- [ ] The later read-only review confirmed three [QA174a59 assignments](qa-account-register.md). Five logins verified on 18 December. Still check AmeNext retry history and duplicate counts, KomLead sign-in warning and source labels.

**17 December 2026 | [Isolated browser evidence](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/delivery/browser-qa-cb68cc7.md) | 38/38 passed in one headless desktop run**

- [x] Staff 6/6, handoff 6/6, documents 7/7, signup 6/6, conversion 6/6 and access removal 7/7. Simulated OTP. No failures, blocks or skips in the completed run.
- [ ] Repeat visibly and on mobile. Complete the full Vizag lifecycle, direct Admin creation, transfer UI, partner referrals, multi-branch Admin and counselor calling combinations.
- [ ] Review the post-logout access token window. Verify real OTP delivery separately. Production workflow QA and client acceptance remain open.

**17 December 2026 | Phase 3 | Stages 05 and 06 | [c8748c2](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c8748c2)**

- [x] Hyderabad and Vizag, three synthetic journeys each. The active UK and Canadian Masters programs matching the chosen subject appeared ahead of a country-only suggestion. Excluded an inactive school, an unrelated country and a partial country name. Inactive, wrong-level and wrong-country courses did not qualify as subject matches.
- [x] Simultaneous saves returned one favorite. Rank three, reload, reject stale and duplicate orders, remove and save again. No application or counselor shortlist was created by ranking.
- [x] Home Admin, multi-branch Admin, Super Admin, home Branch Head and assigned caller read the student order. Out-of-scope staff were denied. After conversion the current counselor retained access and the former caller lost it unless also assigned as counselor.
- [ ] Repeat in a visible browser. Confirm eligibility, affordability and intake against verified course information. T08 application starts remain separate. No production changes.

**17 December 2026 | Phase 2 | Stage 04 | [c20a3a3](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c20a3a3)**

- [x] T06 in Hyderabad and Vizag. Each branch exercised a telecaller and counselors making calls, a stale student form, two competing saves, two identical retries, a failed second write and recovery. The student and home Admin saw the winning choice. The other branch's ordinary Admin could not see the case.
- [x] Direct and partner journeys retained one profile and lead per student. Repeated destination entries collapsed to UK and Canada. Completed BTech and intended Masters remained separate. Profile retries added no chat messages.
- [ ] Verify mobile and desktop conflict messages and recovery after an actual lost response. Repeat staff and student refresh on the same candidate. T13 remains open for historical counts, old links and restore rehearsal. No production data was used.

**17 December 2026 | Phase 1 | [4c93048](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/4c93048)**

- [x] Hyderabad and Vizag each passed two direct signups and one partner signup through conversion via local HTTP. Case-insensitive signup retries were rejected. Each journey retained one profile and lead, the same conversation and the expected referral visibility.
- [x] Simulated WhatsApp delivery, failed send, wrong and expired codes, resend and verification retries. Protected student data stayed locked before verification and during intake. Both referred students signed back in at each question, edited UK to Canada and confirmed only the revised summary.
- [x] Admin source label tests preserve manual origin after account linking. Partner checks found one captured referral per referred case and none for direct signup. The unrelated partner saw none of these cases.
- [ ] T01-T05 acceptance remains open. Use an approved test browser and provider to check direct links, interrupted OTP, mobile refresh, two tabs, manual labels across screens and a signed receipt for one real test code. No production or live delivery in this run.

**17 December 2026 · Current order** — [Delivery record](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/delivery/README.md). Resume the original student journey at T01, T02 and T04. The earlier batch below documents the staff handoff and its remaining browser gate. The reusable checkboxes are per-batch prompts. The dated entries record actual results.

**14 December 2026 · First batch: caller assignment, conversion, counselor assignment**

Use this before and after any change that affects more than one portal or a shared record. Review the portals affected by the operation: Student, Admin, Telecaller, Counselor, Super Admin or Branch Head, and Partner or Agent where referrals or visibility are involved.

## 1. Keep the records separate

| Record | What it holds |
|---|---|
| Architecture | States, allowed actions, permissions, data ownership and what survives each handoff. Define shared behavior once and link each portal to it. |
| Progress | Numbered blue flow, green ticks for named implementation with evidence, amber for partial work, grey for review pending. Keep the 12 student stages and S01–S28 IDs stable. |
| Implementation | One bounded change, the affected screens and APIs, storage impact, and any separate data repair. |
| Testing | Commit tested, local passes/failures/skips, PostgreSQL results, browser QA, live provider evidence and owner acceptance. Record each separately. |
| Backlog | What remains, dependencies and one next item with a pass condition. |

**Student precedent.** The architecture baseline defines the journey. The progress tracker ties each stage to code and tests. Existing green ticks cover work such as signup chat entry, separate completed and intended degrees, atomic profile saves, ranking, conversion and application consent. Stage 08 is amber, stage 10 is partial, and stage 11 awaits review. Green ticks carry implementation evidence only. [Architecture baseline](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/student-architecture-baseline.md) · [Student progress](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/student-progress.md)

## 2. Define the shared handoff once

| Transition | Who acts | Expected result |
|---|---|---|
| Open lead → Caller assigned | Authorized Admin | A telecaller or a counselor acting as caller receives the open lead in the calling queue. |
| Caller assigned → Student awaiting counselor | Assigned caller | Logs a call, qualifies and converts once. Admin sees the converted student after refresh. Keep caller credit, referral, profile, ranked preferences and conversation. Counselor ownership stays empty. |
| Student awaiting counselor → Counselor assigned | Authorized Admin | Chooses the same employee or another eligible counselor. The assigned counselor sees the case. Branch access and original conversion history are preserved. |

Track staff ownership, conversion history and application status separately. Application start requires its own consent and status transition. The student diagram should show caller assignment before conversion and counselor assignment after it, with S16 and S17 retained.

## 3. Run this checklist in order

- [ ] **Define.** Confirm the current and intended behavior against the baseline, client role definitions and acceptance workbook where available. Record who can act, required scope and rules for old records. Flag conflicts explicitly.
- [ ] **Map impact.** For this action, record screen → route → stored fields → downstream screens, queues, alerts, reports and history. Include each affected role's read and write permissions. Check who sees the change after refresh and what happens on retry, transfer or failure.
- [ ] **Compare.** Fetch both heads and record the SHAs, local changes and relevant tests. Identify what can be reused and flag overlapping work.
- [ ] **Implement.** Change one bounded behavior. Keep dashboard work and legacy data repair as separate items unless the fix directly requires them.
- [ ] **Verify.** Test success, denied access and retry. Check sending and receiving portals after refresh and compare the stored values and history. Record local tests, PostgreSQL skips, browser QA, live provider checks and owner acceptance separately.
- [ ] **Track.** Update a tick only when its evidence changes. Downgrade regressions. For an authorized tracker write, guard the branch head and verify the saved diff. Record the next single action and its pass condition.

**First batch pass condition.** Use two branches. Admin assigns Counselor A as caller. A logs a call and converts exactly once on retry. Admin reloads and sees the student awaiting a counselor. In separate runs, Admin assigns A and then B. Each path retains A's conversion credit, and unauthorized users cannot assign or open the case. Compare the relevant behavior and tests in [PR #36](https://github.com/rajeshvarma-git/FlyMasters-Latest/pull/36) with the student branch.

### Branch isolation and access review · S16–S17 · ef5954f

- [x] Reproduced the other-branch identity leak before the fix. Scoped staff reads now use actual leads and restrict student directory entries to the visible cases. Global access retains legacy signup recovery. Signup and branch choice invalidate the local staff cache.
- [x] Disposable PostgreSQL, signed-in HTTP journeys with simulated WhatsApp in Hyderabad and Vizag. Telecaller to A, A to A and A to B passed in both directions with cache disabled and with a four-second cache, including expiry. Checked user ID and email, one app case, no extra SQL case, one conversion audit on retry, one owner, preserved chat, denied other-branch assignment and stale retry. Super Admin and a two-branch Admin retained access. Verified removal and restoration using the same Admin session and two audit entries.
- [x] Final PostgreSQL suite 955 passed, zero skipped. Typecheck and build passed with the existing chunk warning.
- [ ] Browser sign-off and production configuration remain unverified. No production reads, backfill, merge or deletion of existing duplicates. Review suspected existing duplicates separately by identity, branch, activity and canonical record before approving any repairs.

**Current controls.** Admins are scoped by default. ADMIN_ALL_BRANCHES=true explicitly grants global branch visibility. Super Admin remains global. Branch Head, Counselor, Telecaller and Accountant are always branch-limited with separate role and ownership checks. Student and partner access use their own identity and referral rules. Super Admin manages Admin and Branch Head memberships. Admin can manage ordinary staff only within permitted scope. Branch Heads cannot change memberships through the staff branch endpoint. Creation records user.create and changes record user.branches in Controls & activity. Continuous monitoring of every read was not established.

**Membership controls and future work**

- [x] Super Admin membership editor (development d39fd7f). Users supports creation, primary branch selection, multi-branch changes and removal with at least one active branch retained. Edits require a reason and record before/after membership in Branch history. Includes enforcement and coverage warnings. Synthetic Hyderabad and Vizag checks passed for Super Admin, Admin, Branch Head, Counselor, Telecaller and Accountant, including conflicting edits and audit rollback. Full suite 956/956, typecheck and build passed.
- [ ] Verify the editor, branch history and role restrictions in a visible browser for both branches. Review Admin coverage before enabling enforcement. Review existing assignments separately because membership changes do not transfer work.
- [x] Development b8617e5 · Leads → Cross-branch search. Branch-scoped Admins can check exact phone, email or student ID outside assigned branches. One masked result, branch and status only. Ambiguous matches require review. Ten valid lookups per minute per account. No case creation or edit. Global users keep ordinary access.
- [x] Case-specific read access with a reason and Super Admin decision. Approval lasts 24 hours, revocable. Only masked identity, stage, status and study preferences are returned. No notes, contact details, documents or reassignment. Audit records lookups, decisions, reads and expiry (recorded on next access check). One inbox entry per affected manager per decision or request. Synthetic Hyderabad and Vizag database checks passed including retries, revocation and expiry.
- [ ] Visible browser acceptance for both branches, including inbox delivery, masked results, approval, denial, expiry and revocation. Review the 24-hour and 10/minute defaults before rollout.
- [x] Formal Admin transfer requests · development d5686fb. Use Transfer work or the employee panel, select one source branch, cases, destination and eligible receiver, and give a reason. Super Admin reviews in Controls → Approvals. Leads go to an active caller (including a counselor calling), students to one active counselor. Existing Super Admin direct authority remains. Decline and resubmit older requests missing explicit branch details.
- [x] Synthetic Hyderabad ↔ Vizag HTTP and database tests cover both directions for leads and students. Checked Admin, multi-branch Admin, Super Admin, Branch Head, Telecaller, Counselor, Student checklist access, Accountant payments and Partner referrals. Checked conflicting approvals, pending duplicates, suspended receivers, audit rollback, linked records and distinct inbox recipients. Full suite 958/958. After final reversal and alert changes, 31/31 focused checks passed including reversal and repeated undo. Typecheck and build passed. No production changes.
- [ ] Visible browser acceptance on both branches for the transfer page, staff panel, approval decisions, history, inbox counts, linked chat and document access, and stale pages after refresh. Verify formal reversal and legacy requests in the UI.
- [x] Temporary branch coverage · development a79c60e. Branch coverage lets an Admin or Branch Head request a same-role substitute. Super Admin can grant, approve, deny or revoke. One non-overlapping period per participant, reason required, maximum 30 days. Admin coverage requires ADMIN_ALL_BRANCHES=false. Coverage applies to dashboard cases, individual lead edits, student checklist reads, documents and applications. Permanent membership, case ownership, HR, finance and formal transfer permissions stay unchanged.
- [x] Controls & activity → Branch coverage records decisions, expiry, covered operation attempts and dashboard access grouped into five-minute windows. Access is checked per request. Expiry processing runs every minute. Synthetic Hyderabad ↔ Vizag tests covered both management roles, other portal denials, concurrent approvals, inactive accounts, expiry and revocation on existing sessions, payment isolation, audit rollback and one notification per recipient per event. Full suite 959/959, focused recheck 44/44, typecheck and build passed.
- [ ] Visible browser acceptance in both branches. Check scheduled start, access banner, expiry while idle, manual revocation, activity filter, notification counts and links across portals. Review the 30-day maximum and same-role coverage rules before rollout.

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

## 4. Student backlog after the first batch

| Stages | Still to verify |
|---|---|
| 01–04 | Referral through Admin, real OTP and signed receipt, mobile resume and summary edits, historic records and concurrent profile saves. OTP can run in parallel when a test environment is available. |
| 05–06 | Ranked preferences across portals after refresh. Eligibility, budget and intake matching. |
| 07–08 | Counselor-as-caller is locally verified. Run T07 visibly in both branches with same and different counselors, delayed refresh, session renewal, source labels and the Super Admin exception. |
| 09–10 | Application consent, retry and transitions. One published country checklist through activation, upload, review and correction. |
| 11–12 | Web/WhatsApp history, submission history, cross-device alerts, privacy, mobile performance and full acceptance on one candidate revision. |

## 5. Call FlyMasters Progress at the right time

Use it **before a batch** to compare the branch, baseline, evidence and affected portals. Use it **after a batch** to rerun checks and reconcile ticks. Use it **when a regression appears** or for a progress review. The skill currently uses the student tracker as its starting point, so name the other portals you want checked. A standalone counselor tracker is outside the current skill scope.

- **Before work:** “Use FlyMasters Progress to review S16–S17 and the checklist. Compare main and fix/student-atomic-intake. Map the impact on Student, Admin, Telecaller and Counselor. Return one next action with a pass condition. Review only.”
- **To implement one batch:** “Use FlyMasters Progress to run the first open student acceptance gate on fix/student-atomic-intake. Keep new enhancements and legacy repair separate.”
- **After work:** “Use FlyMasters Progress to recheck the affected portals and dependent stages. Report passes, failures, skips and live QA gaps. Reconcile both checklists, the affected diagram and delivery evidence with an expected-head guard. No merge or deploy.”

22 Dec 2026 - LAUNCH-A development. Local load gate passed at a9b2301. Server fixes through 73494bb passed 1,138 tests. Browser and device checks pending. [Server evidence](evidence.md#launch-a-server-fixes).

22 Dec 2026 · UI-1 review db8bed6. Student filters, fit chips and document status passed local checks. Rebase and repeat after Documents V2 and LAUNCH-A merge.


22 Dec 2026 · UI-2 (18f13b0). Public chat directs visitors to sign in. Public deletion retains the WhatsApp code flow. Local fixtures only. Existing student acceptance criteria remain unchanged. [QA evidence](evidence.md#ui-2-public-site)


22 Dec 2026 · UI-2 review 359a02a. Services performance still variable. Recheck the 69 target before approval.


22 Dec 2026 · UI-2 at 3b94551. Local Services mobile median 71 over five runs. [Metrics and request sizes](evidence.md#ui-2-services-mobile-verification--22-dec-2026).
22 Dec · LAUNCH-B. Verify one popup per alert across devices, unread count until read, Admin loading and Retry, phone change audit and sign-in without worker registration. [Tests](evidence.md#launch-b).

22 Dec 2026 · [QA smoke fixes](evidence.md#qa-smoke-fixes). Recheck staff sign-in alongside a student, post-conversion navigation, mobile menus, caller attribution and live staff replies in browser.

25 Dec · PR #76 · Counselors can set or clear a request due date in India time. Check the date after reload in Student Documents and staff checklists. Bulk reminders preserve dates. No offer deadline changes.


25 Dec · S20 / T09 · c29a012 · Check opt-in Word uploads, PDF-only refusal and counselor download in both branches. Local checks passed, hosted QA pending.


### Admin consolidation

25 Dec 2026 · 847cceb · Admin consolidation, pending review. Staff combines working status and workload. Assign work includes both queues. Super Admin reviews deletion requests in Controls & activity → Approvals.

Hosted check pending for Hyderabad and Vizag. Follow old bookmarks and verify role filters, profile links, both queues, handovers and Super Admin approvals.


**26 Dec 2026 · Step 7 in review.** [ ] Hosted QA in two branches. Check document links, one popup and sound per recipient, read state after reload, student notes and scores, chat labels, supervision and delivery outcomes.
