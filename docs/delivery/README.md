# FlyMasters · Delivery record

**17 December 2026 · Development review · Release on hold**

The student journey is the active scope. Complete the existing journey and its shared handoffs in the order below. Keep new ideas in the decision log until the current scope has been accepted.

| Reader | Start here |
|---|---|
| Client or trainer | [Six workflow diagrams and role-by-role walkthrough](client-guide.md) |
| Project lead | [28 tasks, 14 scenarios and decisions](requirements.md) · [Cross-portal checklist](cross-portal-checklist.md) |
| Engineer or new AI session | [Architecture, contracts and handoff](engineering.md) · [Student baseline](../student-architecture-baseline.md) · [Student progress](../student-progress.md) |
| Reviewer | [Dated evidence and approvals](evidence.md) · [Commit and PR index](history.md) · [Live branch comparison](https://github.com/rajeshvarma-git/FlyMasters-Latest/compare/main...fix/student-atomic-intake) |

## Where development stands

The snapshot before this documentation update was [6e1fb39](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6e1fb39), 12 commits ahead of [main 7c510a1](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/7c510a1), zero behind. The latest recorded implementation was a79c60e. The isolated PostgreSQL run passed 959 tests with zero skipped, then 44 focused checks passed. Typecheck and build passed with a bundle size warning. These are recorded development results. A browser walkthrough, real provider delivery, client approval and deployment each require separate evidence.

## Work order

The status groups follow the original 12 stages. “Built” covers the named behavior only. Use the gate in the last column to decide whether to proceed. Keep the current stage open if a dependency is unavailable.

| Stage | Implemented or checked locally | Remaining acceptance or development |
|---|---|---|
| 01 · Entry | Direct signup opens the advisor. Referral capture and recovery exist | Compare direct, referred and manual entry, including source labels and partner isolation. T01–02 |
| 02 · WhatsApp | Server gate, retry limits, expiry, rollback and simulated signed callbacks | **First external gate.** One real code, signed receipt linked to the send, wrong-code and resend checks, locked pages and APIs until confirmation. T01–02, T04 |
| 03 · Guided intake | Distinct completed and desired degrees, ordered questions and editable summary | Resume at each question, change number, edit and reconfirm on mobile. T03–05 |
| 04 · Profile and CRM | Transactional profile and lead updates, scoped readers and branch choice | Concurrent edits, interrupted saves, one identity across stores, historical ambiguity and international inputs. T06, T13 |
| 05 · Matches | Active courses ordered by degree and subject | Check country, real eligibility, budget, intake and custom choices. Never promise eligibility from a catalogue match |
| 06 · Preferences | Save, reorder and display rankings to authorized staff | Rank three and compare readers after refresh. No application created. T08 |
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
