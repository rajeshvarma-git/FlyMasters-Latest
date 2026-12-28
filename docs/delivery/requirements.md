# Scope and acceptance register

25 Dec · [Step 2 local checks](evidence.md#step-2-sign-in-and-sign-up) · Verify staff reload, converted student verification and one case per enquiry. Live delivery and device QA pending.

23 Dec 2026 · BUG-09 supersedes automatic caller-branch placement on conversion. Signup accepts an optional active branch. Unique home city, staff membership and partner attribution determine placement for their respective paths. Unconfirmed defaults enter To route. See [workflow](../archive/2026-12-delivery/client-guide-to-2026-12-26.md#branch-routing--23-dec-2026--development).

**Admin rollout · LAUNCH-A.** Admin access defaults to assigned branches. Super Admin stays global. Before deploying to an environment with global Admin access, set `ADMIN_ALL_BRANCHES=true` on the application service to preserve that access temporarily. Leave it off in already scoped environments. In Super Admin → Users → Admin branch coverage, review every account, assign explicit memberships and confirm zero missing with the owner. After approval remove the override, restart and verify both branches. An unassigned scoped Admin can lose access. The former enforcement setting has no effect.


**21 Dec 2026 · LAUNCH-A (development only).** Branch access, reminders, staff mobile and APK workflow changes. Local Node 20 suite passed 1,134/1,134. Visual 360 px QA, signed artifact and live timings pending. [Evidence](evidence.md#launch-a).

**Review date 18 December 2026 · Development 1dd5204 · Main ee34431 · Release on hold**

The [11 December workbook](https://docs.google.com/spreadsheets/d/1-BvvoYzjuIEPLEvDa83ZH89h2ciw0mHA/edit?usp=drivesdk&ouid=110006050793238486613&rtpof=true&sd=true) names 28 tasks and 14 acceptance scenarios. Its only closed task is S01. This register retains its identifiers and titles and adds the later engineering evidence. The source workbook has not been edited. A built item has implementation evidence for the stated behavior. Partial means additional work or verification remains. Review means coverage has not been established. Only a dated acceptance decision closes a journey.

## Original tasks and current evidence

Test names refer to files in [tests](../../tests). Revision links are indexed in [history](history.md). The [student tracker](../student-progress.md) holds the original dated observations.

| ID | Workbook scope | Engineering status | Evidence | Remaining check |
|---|---|---|---|---|
| S01 | Confirm source baseline | Baseline | cfd1a3a · original workbook | Re-pin candidate before release |
| S02 | WhatsApp verification first | Partial | [JOURNEY-2](evidence.md#journey-2) · [AUTH ownership checks](evidence.md#auth-validation) and 4c93048 · studentOtpFlow.db | Real code, signed receipt, one verification |
| S03 | New signup opens chat | Built | [JOURNEY-2](evidence.md#journey-2) · [AUTH duplicate matching](evidence.md#auth-validation), 2cfe593 and 4c93048 · studentChatVerification | Confirm every signup door, deep link and return |
| S04 | Completed / intended study separation | Built | [JOURNEY-2](evidence.md#journey-2) · [Future intake](evidence.md#tabs-and-mobile) ·  0cd5e31 · studentIntake | Compare BTech and Masters after staff handoff |
| S05 | Question order and intake | Built | [JOURNEY-2](evidence.md#journey-2) · studentIntake | Check order and intake on mobile |
| S06 | Summary confirmation and edits | Built | [JOURNEY-2](evidence.md#journey-2) · 4c93048, studentOtpFlow.db, stale confirmation rejected | Repeat on mobile and in two visible tabs |
| S07 | Resume and profile synchronization | Partial | [JOURNEY-2](evidence.md#journey-2) · 2cfe593 · studentOtpFlow.db | Resume each question and compare web with WhatsApp |
| S08 | Transactional answer / profile saves | Built | f4804e9 · Staff academic edits, stale-save protection and audit. c20a3a3, studentAtomic and studentOtpFlow.db | Verify real disconnect recovery and conflict UI on staging |
| S09 | Reconcile historical mixed fields | Partial | studentHandoff | Dry run historic ambiguous records without guessing a degree |
| S10 | Staff displays and edit permissions | Partial | c20a3a3, caller and student edits in both branches [counselor profile isolation and rollback](evidence.md#dashboard-read-safety) | Caller edits, former caller write denial, [read-only conversion history](evidence.md#lead-history) and [caller credit and alerts](evidence.md#conversion-archive), [chat roles and counts](evidence.md#case-message-roles) and staff refresh |
| S11 | Multi-country and unknown answers | Partial | studentIntake · destination parsing | UK and Canada synchronized locally. Verify custom choices through document targeting |
| S12 | International phone verification | Partial | b372cb5 · simulated verification | Short international formats and provider delivery |
| S13 | Referral persistence / dashboards | Partial | b574b7c · referralAttribution.db | Compare referred and manually entered sources through conversion |
| S14 | Course-level recommendations | Partial | [CAT7 reads](evidence.md#cat7), [Catalogue v2](evidence.md#catalogue-v2), c8748c2, studentMatches and two-branch HTTP | Eligibility, budget and intake need evidence beyond country and subject [AI-1 / STORE-1](evidence.md#ai-1-and-store-1) |
| S15 | Saved and ranked preferences | Built | [Legacy ID continuity](evidence.md#catalogue-v2), c8748c2, staffPreferences.db and studentOtpFlow.db | Repeat rank, remove and stale-tab checks in a visible browser |
| S16 | Counseling request and manual assignment | Partial | [24-hour callback grouping](evidence.md#counselor-and-chat-fixes). Manual assignment and early refusal 409 [cb68cc7](browser-qa-cb68cc7.md). [Three existing destinations confirmed read-only](evidence.md#production-audit) | Request a call in chat, verify queues, browser isolation and exceptional notices |
| S17 | Lead conversion preserves history | Built | f4804e9 · Next degree required including direct conversion. Original note visible to assigned counselor [cb68cc7](browser-qa-cb68cc7.md). [AmeNext retry counts unresolved](evidence.md#production-audit) | Retry after slow response, one conversion, identity and thread intact |
| S18 | Application lifecycle | Development verified, T08 pending | [JOURNEY-1](evidence.md#journey-1) · aed8f1c and fdadcc5 · Evidence and mandatory extras checked. fb20f80 · applicationWrites.db and applicationJourney · Hyderabad and Vizag | Witness consent, start once, approved country documents, submission reference, staff decisions, withdrawal and history [Visible dev checks](evidence.md#journey-1-browser)  · [Step 5 submission and deadline checks](evidence.md#step-5-applications-and-journey) |
| S19 | Document template publication | Development verified, T09 pending | [JOURNEY-1](evidence.md#journey-1) · fdadcc5 · Mapped master, pinned values. e83f162 · Super Admin builder, UK Masters inclusion and Canada/Bachelors exclusions in both branches | Confirm publication and activation separately in browser [Visible dev checks](evidence.md#journey-1-browser) |
| S20 | Document activation / upload / review | Development verified, T09 pending | [JOURNEY-1](evidence.md#journey-1) · 9b48421 · Counselor file evidence and audited waivers. e83f162 · documentWorkflow.db.test.mjs covers permission, history, competing reviews, isolation, revocation and progress | Confirm controls, previews, inbox and progress across all three portals in browser [Visible dev checks](evidence.md#journey-1-browser)  · [Opt-in Word files](evidence.md#word-uploads) |
| S21 | One conversation across channels | Partial | [Response and handoff regression](evidence.md#counselor-and-chat-fixes). 1f49f35 · studentOtpFlow.db preserves seeded history [passive reads preserve chat identity](evidence.md#dashboard-read-safety) | Bidirectional web and WhatsApp continuation with both staff roles [AI-1 / STORE-1](evidence.md#ai-1-and-store-1) |
| S22 | Notifications and snooze state | Partial | bdbe9ec · alertLifecycle.db and leadAssignmentAuthz.db [concurrent unread counts and recipient checks](evidence.md#dashboard-read-safety) | Compare badge, dismiss, snooze, failed save and resolved states across devices |
| S23 | Home next-action rules | Review | StudentDashboard.tsx | One valid next action after every state, no locked upload prompt |
| S24 | Shared updates / performance | Partial | d17fde5 and 4dd1a1d · local timings in tracker [no writes in sampled refreshes](evidence.md#dashboard-read-safety) | Separate server write, refresh, session renewal and mobile render |
| S25 | Account privacy and deletion | Review | deletion.db and deleteAudit.db | [Queue, expiry and erasure](evidence.md#student-erasure) · check delivered confirmation and device sign-out [AI-1 / STORE-1](evidence.md#ai-1-and-store-1) |
| S26 | Responsive student layout | Review | [Phone follow-up](evidence.md#tabs-and-mobile) ·  StudentCaseChat.tsx and StudentDashboard.tsx. [Public mobile check only, authenticated student layout pending](evidence.md#production-audit) | Narrow widths, keyboard, navigation, accessibility and scroll [AI-1 / STORE-1](evidence.md#ai-1-and-store-1) |
| S27 | Full regression / integration / browser tests | Partial | [R4 local 980/980](evidence.md#r4-local-checks), earlier 962 automated checks and 38/38 isolated desktop checks [cb68cc7](browser-qa-cb68cc7.md). [Live 21 passed, 1 failed, 164 blocked](evidence.md#production-audit) | Provider, visible browser, device, migration and failure evidence on one build |
| S28 | Review and release | Hold | Release policy in baseline | Review exact candidate, approve, rehearse rollback, obtain deployment authority |

## Acceptance scenarios

All 14 remain open for candidate-level acceptance. The row order preserves the workbook. Run T04 during the OTP step and T13 before migration or release. Local tests can support a row without closing it.

| ID | Original scenario | Stage | Pass condition |
|---|---|---|---|
| T01 | Direct signup | 01–04 | Direct signup enters advisor. Try dashboard and data endpoints before OTP and before confirmation. After confirmation find exactly one linked case. |
| T02 | Referral signup and interrupted OTP | 01–04, 07 | Interrupt a referred signup. Verify valid code and referrer after reload, conversion and partner login. Second partner sees nothing. |
| T03 | BTech completed / Masters desired | 03–04 | Compare completed BTech with requested Masters in chat, profile and staff after reload. |
| T04 | Wrong/expired OTP and resend | 02 | Fail wrong and expired codes. Resend, change number and verify once. Match the provider message ID with a signed receipt. |
| T05 | Refresh each question and edit summary | 03–04 | Refresh each question and edit the summary. Resume the right unanswered field and persist only the new confirmation. |
| T06 | Save failure / timeout / retry | 04 | Interrupt a save, retry twice and compare profile, lead, message count and visible recovery. |
| T07 | Manual staff handover | 07–08 | Run all six branch and caller combinations in the browser. Inspect both scoped Admins before and after cache expiry. Check exceptional conversion separately. |
| T08 | Preferences to application | 05–06, 09 | Rank three, decline one, accept another. Double start yields one application and timeline event. Check actual submission and withdrawal. [Visible dev checks](evidence.md#journey-1-browser)  · [Step 5 submission and deadline checks](evidence.md#step-5-applications-and-journey) |
| T09 | Country documents | 10 | Publish, activate, separately authorize, upload, return, replace and approve. Confirm blocked controls and all three portal views. [Visible dev checks](evidence.md#journey-1-browser) |
| T10 | Notifications across devices | 11 | Compare two devices and refresh after read, dismiss, failed snooze, successful snooze and resolution. Count per recipient. [isolated recipient tests](evidence.md#dashboard-read-safety) |
| T11 | Data isolation and deletion | 08, 11 | Deny another student, partner, branch and former owner. Verify deletion, retention, file access and recovery on disposable data. [two-branch handler checks](evidence.md#dashboard-read-safety) |
| T12 | Mobile and performance | 03, 11 | Test mobile keyboard, edits, scroll and navigation. Agree response targets and time API, refresh and rendering separately. |
| T13 | Existing records and migration | 04, 11 | Dry-run ambiguous degrees, old links, resolved alerts and suspected duplicates. Compare counts and rehearse restore before any approved repair. |
| T14 | Release candidate | 12 | Freeze the candidate, attach all results, review privacy and rollback and record owner acceptance. Deployment requires separate authority. |

## Client decisions 18 Dec 2026

These decisions supersede earlier assumptions. Recording a decision does not certify delivery. Only the application lifecycle and Q2 are in R2.

| ID | Decision | Delivery |
|---|---|---|
| Q1 | Keep the current behavior for a counselor with no country set. | Unchanged |
| Q2 | A Branch Head may edit or switch off a document added by staff in their own branch. Log the action. | R2 |
| Q3 | Block university submission until all applicable mandatory student documents are approved. | R2 |
| Q4 | The assigned counselor, Admin and Super Admin may record submission, offers and rejection under existing access rules. | R2 |
| Q5 | Students ask their counselor to withdraw. Staff retain withdrawal history. | R2 |
| Q6 | Release 1 tracking ends at offer accepted. Enrollment and visa work belong to Phase 2. | R2 |
| Q7 | No limit on open applications. Distinct courses or intakes may run in parallel. | R2 |
| Q8 | Release 1 student WhatsApp is OTP only. Keep update delivery code behind a flag for Phase 2. | R3 dc93db5 · visible QA pending |
| Q9 | Prioritize staff reminders for uncalled leads after 2 hours (existing rule), documents waiting for review over 1 day, then consent pending over 1 day. | R3 dc93db5 · visible QA pending |
| Q10 | Show Recommended for you first after onboarding, followed by the next-step card. | R3 dc93db5 · visible QA pending |
| Q11 | **Open.** Should Admins be restricted to their branches at launch? | No setting change |
| Q12 | Confirmed 24-hour cross-branch access, 10 searches per minute and same-role leave coverage up to 30 days. | Existing controls |
| Q13 | Partners see only student name and permitted overall stage. | F1 implemented, R4 visible confirmation pending |
| Q14 | Import the client university and course sheet first. Client edits follow in Admin. | R4 |
| Q15 | Earlier blanket retention superseded by STORE-1. Retain only legally required data. | [Student erasure](engineering.md#student-erasure--client-to-confirm) · configurable retention, client review non-blocking. |
| Q16 | Use a fresh database at go-live. | R4 |
| Q17 | **Open.** Confirm the go-live date and sign-off owner. | Client decision |
| Q18 | Release 1 includes the website and Android app. | R4 |
| Q19 | Original scope deferred HR, Finance and Associates. The 18 December owner revision enables attendance, leave and HR administration as Release 1 Beta under existing switches. Salary, Finance and Associates including commissions remain deferred. | [Feature status](feature-status.md) |

### Later batches · backlog only

- **R3** implements Q8–Q10. While uploads are locked, direct a student waiting for a counselor to the shortlist. Once enabled, name the documents to upload. Show a rejection reason and request replacement when needed. Prompt for requested consent, link a running application to tracking and show completion after offer acceptance.
- **R4** verifies Q13–Q16 and Q18, including Android build, login and signup. Move uploads to object storage, verify Railway backups and restore, check logout token expiry, production variables, permanent WhatsApp token, custom domain and error alerts. Run full regression and the QA sheet, then obtain client sign-off.

## Decisions and differences to retain

| Source or issue | Working rule | Record before sign-off |
|---|---|---|
| CRM §§1.1, 2.4 and 2.5 allow configurable distribution, pools and automation | Ordinary flow uses manual assignment and one active counselor per student. Every counselor can call. Preserve the caller’s role and historical work | Retain this owner decision when reviewing any broader CRM wording |
| Workbook S16 and S17 describe the standard manual journey | Owner explicitly allows Super Admin direct conversion and exceptional preselection. A failed selection returns to manual assignment | Demonstrate the alert to the appropriate managers and log the actor and receiver. Record formal exception acceptance separately |
| CRM and owner follow-up discussion | Use supplied outcomes and reasons plus typed Other. No fixed timelines agreed for unreachable or not interested | Future intake rules and split credit stay deferred |
| Roles and branch enforcement | Super Admin is global. Admin isolation applies unless ADMIN_ALL_BRANCHES=true. Branch Head, Counselor, Telecaller and Accountant retain role-specific scope | Confirm enforcement and account coverage on test environment. Global Admin visibility cannot prove isolation |
| Temporary access defaults | 10 valid searches per minute per Admin, 24-hour single-case summary, same-role coverage up to 30 days | Implementation defaults pending client confirmation |
| Original role matrix | Agent and Freelancer use partner access. Associate is absent from the current role list | Confirm whether Associate belongs in contracted scope. Do not create it during student acceptance |
| 11 December handover describes sequential profile writes and India-only validation | Later transactional profile and lead saves and international handling supersede those descriptions | Keep limitations on shorter numbers, cross-channel writes and concurrency visible |
| 14 December checklist describes a blocked counselor-as-caller route | Later assignment and role tests cover the path locally | Keep T07 browser acceptance open |

## Student persona checks from the CRM document

| Original CRM section | Where to verify | Unclosed requirement |
|---|---|---|
| §8.1 profile and assigned team | S07, S10, S16, S23 | Confirm student ID, photo, email, phone, date of birth, assigned branch, contact and counselor. Check student MFA separately from staff MFA |
| §8 country checklist | S19–20, T09 | Check description, required or optional marker, formats, size limit, counselor request, due date and the correct request thread through replacement |
| §§2.7 and 8 support | S21–22, T07 and T10 | Exercise the assigned chat, after-hours response, Report to Admin, escalation to Super Admin and student-visible resolution. Review server/routes/comms.mjs and verify enabled notification channels |
| §§1.4 and 2.8–2.17 governance | Supporting scope, T11 and T14 | Verify integration authority, reporting, advertising source, automation, workforce access, commissions, security, backups, recovery and safeguards separately. Record the approved scope before declaring these complete |

## Other original requirements to retain outside the immediate sequence

The [testing sheet](https://docs.google.com/spreadsheets/d/1BhaAEDH-t4nJx6b09JemafGDmapjfKC7WCgTcK1c1P4/edit?usp=drivesdk), [initial architecture comparison](https://docs.google.com/spreadsheets/d/1iA1e-Y8dRC9vIfu3K0J7_h-s69onyoZJge7A3j-Fik4/edit?usp=drivesdk) and [earlier requirements](../archive/2026-12-handover/02_REQUIREMENTS_AND_GAPS.md) record additional items. These are review questions, not a claim that each reported defect still reproduces.

- **Manager operations.** Check account creation feedback, duplicate navigation, assignment labels, post-conversion actions, batch lead import permissions, recent activity versus actual work, and the reminder schedule.
- **Student and staff views.** Compare country recommendations, document previews and accepted versus rejected files, counselor identity on applications, separate navigation scrolling, mobile chat layout and accidental conversation mixing.
- **Supporting roles.** Reconcile role profiles, clock-in, leave review, salary access, referrals and partner commissions, invoices and payout status against the CRM definitions and feature switches. The student suite does not accept a whole finance or HR module.
- **Legacy records.** Keep repairs separate from code. Existing duplicates, historical alerts and ambiguous education records require review, owner authority and rollback evidence.

No additional product work is scheduled by this register. Follow the [ordered plan](README.md).

LAUNCH-A server update, 22 Dec. D16, D3, D10, D15, D8 and P3 implemented on development. D12 and D13 require client approval before enablement. [Verification limits](evidence.md#launch-a-server-fixes).


22 Dec 2026 · UI-2 (18f13b0). Public chat directs visitors to sign in. Public deletion retains the WhatsApp code flow. Local fixtures only. Existing student acceptance criteria remain unchanged. [QA evidence](evidence.md#ui-2-public-site)
LAUNCH-B · D10 requires verification at the new number before a profile change. BUG-17 requires one popup per recipient and alert, independent of unread state. See [evidence](evidence.md#launch-b).


### Admin consolidation

25 Dec 2026 · 847cceb · Admin consolidation, pending review. Staff combines working status and workload. Assign work includes both queues. Super Admin reviews deletion requests in Controls & activity → Approvals.

The existing role and branch rules apply to each destination, including redirected bookmarks.


**26 Dec 2026 · Step 7 in review.** Check one delivery per recipient, persistent read state, relevant destinations and consistent profile and conversation summaries. Hosted acceptance pending.
