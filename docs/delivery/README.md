# FlyMasters · Delivery record

**21 December 2026 · JOURNEY-2 review and 2b · 51a530e, b4e26ed, a8a0d41.** Node 20 and PostgreSQL passed 1,127/1,127. Search took 332 ms on 190,000 synthetic rows. Shared connections, login credit, import cleanup, advisor filters, session headers, CSP, university pagination and profile scroll changes built on dev. Browser, device and owner acceptance pending.

**21 December 2026 · JOURNEY-2 · 49afb43.** Phone and email sign-in, WhatsApp verification, guided resume, referral continuity and device sign-out tested locally with synthetic accounts. Super Admin diagnostics and catalogue maintenance built in 69cb6b7, 94ba5b8 and d2cbd98. Real phones, hosted Sentry and client acceptance remain pending.

**21 December 2026 · OPS-A review · fb062f1.** Production accepts missing markers with a warning. Staging and previews require a staging marker. Separate reporting projects, scrubbed errors, endpoint traces and 5xx/network references built. Hosted and device checks pending. [Deployment order](environments.md)

**21 December 2026 · OPS-A · 7617468.** All portals and student Android. Request references, restricted monitoring, readiness, staging checks and encrypted backup job built. Hosted configuration, restore rehearsal, browser/device QA and owner sign-off pending. JOURNEY-3 verified in production per owner report.

[Architecture](production-architecture.md) · [Operations](operations-runbook.md) · [Staging](environments.md) · [Monitoring](observability.md) · [Recovery](backup-recovery.md) · [Evidence](evidence.md#ops-a)

## Current Release 1 order

This order supersedes earlier open lists. Review each batch before starting the next.

1. OPS-A live at 4d3663a per owner. Server transactions reported. Backup and staging verification remain open. Availability target 99.5%.
2. JOURNEY-2 awaits review. Hold the next batch until requested.
3. JOURNEY-4 and 5 cover conversion, transfers, history, documents and applications.
4. JOURNEY-6 and 7 cover notifications, AI, chat, permissions, deletion and limits for AI, search, uploads, exports and imports.
5. JOURNEY-8 and IOS-1 cover mobile, measured performance and iOS.
6. REDESIGN R1–R6 covers the student app.
7. OPS-B covers 50-user k6, timed recovery, rollback, environment checks, shutdown and PR checks for dependencies and migrations. Upload private web source maps from the exact build Railway deploys or inject Sentry debug IDs so a separately built CI bundle cannot cause mismatched stack traces. Verify with a symbolicated test error.
8. JOURNEY-9 is the release candidate.

Use one instance and PostgreSQL including app_storage. Defer Redis until scaling or measurements warrant it. No new analytics or log platform, queues, Slack or bundle gate in this release.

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


**19 December 2026 · F1–F3 and D1** · [Partner privacy, library activation, picker and legacy cleanup evidence](evidence.md). Visible acceptance remains pending.

**19 December 2026 · S1–S7** · [Portal feature status](feature-status.md) records working features, known issues, Phase 2 scope and retired routes. Browser checks remain pending.

**18 December 2026 · Development review · Release on hold**

[Complete project status · 18 December 2026](project-status-2026-12-18.md) covers all portals, shared workflows, test results and the Phase 1 and Phase 2 plans. This snapshot preserves the original 17-section update at [c1cfb29](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c1cfb29c3f1724b8f79222fbd18b1e7655f6a4ba).

The student journey is the active scope. Complete the existing journey and its shared handoffs in the order below. Keep new ideas in the decision log until the current scope has been accepted.

| Reader | Start here |
|---|---|
| Client or trainer | [Admin menu, document workflows, permissions and status tracker](admin-features-guide.md) · [Role-by-role walkthrough](client-guide.md) |
| Project lead | [28 tasks, 14 scenarios and decisions](requirements.md) · [Cross-portal checklist](cross-portal-checklist.md) |
| Engineer or new AI session | [Architecture, contracts and handoff](engineering.md) · [Student baseline](../student-architecture-baseline.md) · [Student progress](../student-progress.md) |
| Reviewer | [Dated evidence and approvals](evidence.md) · [Commit and PR index](history.md) · [Live branch comparison](https://github.com/rajeshvarma-git/FlyMasters-Latest/compare/main...fix/student-atomic-intake) |

## Where development stands

**18 December 2026 | [Dashboard read safety](evidence.md#dashboard-read-safety) | [1dd5204](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/1dd5204) | Development only**

- [x] Two concurrent counselors kept their own student records and alerts. Refreshing the tested dashboards left the shared chat profile, accounts, shortlists and WhatsApp routing unchanged.
- [x] A student received one alert per counselor message or shortlist addition. Two concurrent messages to one counselor produced one unread alert with a count of two. Marking alerts read left the other recipient’s alerts unchanged.
- [x] Synthetic Ameerpet and Kompally handler checks and Hyderabad and Vizag regressions passed. The full local suite passed 966/966 with zero skips. Typecheck and build passed.
- [ ] Keep live counselor testing on hold. Verify prior shared profile values against a trusted snapshot and repeat simultaneous refresh, edit and dismissal in isolated visible browsers. Admin branch enforcement remains unchanged.

**17 December 2026 | [Production audit](evidence.md#production-audit) | ee34431 | Release on hold**

- [x] Visible Chrome ran 22 read-only checks. 21 passed, including 12 signed-out redirects. LIVE-22 failed on staff sign-in contrast.
- [x] UX-01 corrected in development at b317a0a. Prompt contrast improved from 3.88:1 to 7.19:1. Seven focused tests passed.
- [ ] Retest the deployed prompt at 390 × 844 and 1280 × 800 with keyboard focus after an authorized release.
- [ ] ENV-01 and AUTH-01 blocked 164 checks (38 original, 120 extended, six persona). Verify isolation and role sessions before any live workflow run.
- [ ] The later read-only review confirmed three [QA174a59 assignments](qa-account-register.md). Five logins verified on 18 December. Still check AmeNext retry history and duplicate counts, KomLead sign-in warning and source labels.

[Phase 3 implementation](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c8748c2) covers stages 05 and 06. The final local suite passed 962 tests with zero skipped. Typecheck and build passed with the existing bundle warning. Railway production was subsequently verified at ee34431. The following evidence covers the same application code with a corrected test runner. Release sign-off remains open.

**17 December 2026 | [Isolated browser evidence](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/delivery/browser-qa-cb68cc7.md) | 38/38 passed in one headless desktop run**

- [x] Staff 6/6, handoff 6/6, documents 7/7, signup 6/6, conversion 6/6 and access removal 7/7. Simulated OTP. No failures, blocks or skips in the completed run.
- [ ] Repeat visibly and on mobile. Complete the full Vizag lifecycle, direct Admin creation, transfer UI, partner referrals, multi-branch Admin and counselor calling combinations.
- [ ] Review the post-logout access token window. Verify real OTP delivery separately. Production workflow QA and client acceptance remain open.

## Work order

The status groups follow the original 12 stages. “Built” covers the named behavior only. Use the gate in the last column to decide whether to proceed. Keep the current stage open if a dependency is unavailable.

| Stage | Implemented or checked locally | Remaining acceptance or development |
|---|---|---|
| 01 · Entry | Direct and referred HTTP journeys passed in both branches. Manual origin label fixed | Compare direct, referred and manual entry, including source labels and partner isolation. T01–02 |
| 02 · WhatsApp | Server gate, retry limits, expiry, rollback and simulated signed callbacks | **First external gate.** One real code, signed receipt linked to the send, wrong-code and resend checks, locked pages and APIs until confirmation. T01–02, T04 |
| 03 · Guided intake | Distinct completed and desired degrees, ordered questions and version-checked summary | Resume at each question, change number, edit and reconfirm on mobile. T03–05 |
| 04 · Profile and CRM | Two-branch rollback, stale edit, retry and scoped readback checks passed locally | Visible recovery after network loss, historical reconciliation, restore rehearsal and international inputs. T06, T13 |
| 05 · Matches | Destination, intended degree, program title and subject checked locally | Check country, real eligibility, budget, intake and custom choices. Never promise eligibility from a catalogue match |
| 06 · Preferences | Save, reorder and display rankings to authorized staff | Three ranks and scoped handoffs passed locally. Repeat visibly and verify the separate T08 application journey |
| 07 · Conversion | Scoped checks, atomic conversion, retry safety and retained credit | Test caller assignment first, both caller roles and the Super Admin exception. T07 |
| 08 · Assignment | Single counselor, history, duplicate alert and scoped identity fixes | **Browser gate.** Six signups, two scoped Admins, before and after cache expiry. Reproduce delayed saves, stale queues and session warning. T07 |
| 09 · Applications | Consent, current counselor, single start, rollback and history | Compare all views for double start, withdrawal, reassignment and actual submission. T08 |
| 10 · Documents | Country and degree rules, checklist activation and per-type authorization | Publish UK Masters rule, upload, preview, review, return, replace, approve and revoke. T09 |
| 11 · Tracking | Shared thread and alert controls have partial evidence | Verify channel continuity, next action, status history, two devices, privacy, deletion, mobile and performance. T10–13 |
| 12 · Release | Automated regression evidence available | Freeze one candidate, resolve failures, attach all T01–T14 results, rehearse recovery, obtain review and owner decision. T14 |

### First action

Run one direct and one referred signup on the same approved test revision. Use a permitted test number and provider account. Before verification and again before summary confirmation, attempt dashboard, universities and a protected data request. Reload mid-chat. Match the provider receipt to the send, compare the user ID, lead ID and referral across the two scoped Admin views, and confirm no duplicate on retry. Record T01, T02 and T04 together. If provider access is unavailable, record it as blocked and continue the simulated negative cases. Keep the real-delivery gate open.

### Cross-portal work already developed

- Case assignment, conversion and branch isolation share one operational journey. The four branch controls are supporting work, tracked in [the branch guide](client-guide.md#4-choosing-the-right-branch-action).
- Membership editing, masked search, single-case access, approved transfer and temporary cover have isolated checks. Include their visible acceptance in the existing T07 and T11 work. No new enhancement phase is scheduled.
- The role document also describes HR, finance, partner, Associate and reporting needs. See [remaining scope](requirements.md#other-original-requirements-to-retain-outside-the-immediate-sequence) before promising completion of those modules.

## Keeping the record useful

After each bounded implementation, update the affected flow and evidence row in the same development branch. Keep the earlier dated results. A new failure reopens the affected stage. Use the [change entry](evidence.md#new-entry-template) and [refresh procedure](engineering.md#after-each-batch). The Git history is automatic. Human decisions, hours and test results need explicit entries.
