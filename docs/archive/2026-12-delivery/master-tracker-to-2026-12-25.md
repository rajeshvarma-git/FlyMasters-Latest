> Archived 26 Dec 2026. Kept for history. The current tracker is [MASTER-TRACKER.md](../../delivery/MASTER-TRACKER.md).

# FlyMasters — Master Tracker (single source of truth)

25 Dec 2026 · [Launch checks and owners](../../delivery/GO-NO-GO.md) · Update on each batch, merge, release or decision.


Read this file first. Detailed history stays in [README.md](../../delivery/README.md) (changelog) and [evidence.md](../../delivery/evidence.md) (test proof).

---

## 1. Snapshot

| Item | Value |
|---|---|
| Production URL | https://flymasters-latest-production.up.railway.app |
| Main | fda5996 · PRs #83–#85 merged. Owner reports live. |
| Development | fix/approvals-count-and-error-messages · 244e1bc · [Approvals and messages](../../delivery/evidence.md#approvals-and-messages) pending review |
| Student and public redesign | Merged in #64, #67, #68 and #71 |
| Launch | **HOLD** · prior target 25 Dec 2026, 10:00 IST — web portals + signed Android APK download link |
| Not in this launch | Google Play / App Store listing, iOS app (January) |
| Catalogue in production | 11 countries · 2,475 universities · 189,899 programs |
| Database | 3.5 GB of 4.7 GB volume (76%) — **action needed** |
| Backups | Unverified. Hold cleanup, repairs and sign-off until a restore is verified. |

### Merged through 25 Dec 2026

| PR | Main commit | Delivered |
|---|---|---|
| #77 | 6a39483 | BUG-45 · Unknown student links show Page not found. |
| #78 | 7990f89 | Step 5 · Applications, offer reply dates and one actionable next step. |
| #79 | 6e29af5 | BUG-129 · Document review notices use complete sentences. |
| #80 | 28b8c53 | Word uploads for document types that allow them. |
| #81 | 0514e72 | Removed unused code. |
| #82 | b75ef16 | Collapsible Admin navigation. |
| #83 | fda5996 | Original public site. |
| #84 | e76e166 | Admin consolidation. |
| #85 | 83fcf0b | Removed unused packages. |

25 Dec · Count all pending requests, including transfers beyond the visible page. Suppress incomplete totals. Existing authorization and status codes remain in force. The catalogue timing check was rerun independently. Next check both approval queues on the hosted service after review.

## 2. Team, roles and chats

| Who | Role | Rules |
|---|---|---|
| Codex (ChatGPT) | Develops | Pushes only to `fix/student-atomic-intake` (Lane A) or `feat/student-redesign` (Lane B). Never merges, never deploys. |
| Claude — main engineering chat | Reviews, merges, deploys, live QA | Merges to `main` only after Shiva's explicit yes. Railway auto-deploys `main`. |
| Shiva (CEO, MG³ Verse) | Decisions, manual QA, client | Approves merges, production data/setting changes, spending. |
| Vivek Joshi | QA tester | Staff-side regression, bug reports. |
| Client — Fly Masters (Rajesh) | Approvals | Privacy/terms, retention, Railway Pro, staff list, UAT sign-off. |
| Claude — "Fly Masters QA testing" chat | QA lead | Test cases A–O, results file, bug batches at 13:00 and 20:00. |
| Claude — "Fly Masters store launch" chat | Store prep | Paused for this launch (stores in January); keeps privacy/terms drafting. |
| Claude — "Fly Masters Control Tower" chat | Programme tracking | Mirrors this file daily. |

## 3. Release flow

```mermaid
flowchart LR
  P[Prompt from Claude/Shiva] --> C[Codex builds on dev branch + tests]
  C --> R{Claude review<br/>clean install, Node 20 tests, build, code read}
  R -- changes needed --> C
  R -- ok --> Y{Shiva says yes}
  Y --> M[Merge PR to main]
  M --> D[Railway auto-deploy]
  D --> V[Claude live checks /ready, version, portals]
  V -- broken --> RB[Rollback: redeploy previous build]
  V -- ok --> T[Tracker + evidence updated]
```

## 4. Launch plan (decided 21 Dec)

| Day | Build | QA | Exit gate |
|---|---|---|---|
| 21 Dec | Lane A: JOURNEY-2 + 2b · Lane B: R1 | Claude admin probes (needs admin sign-in); smoke test on live | Bug list for live |
| 22 Dec | Lane A: LAUNCH-A (J6+J7+J8 core, k6) · Lane B: R2–R4 | Merge J2/2b + live check; Vivek staff areas A, F, G, J, K, M | Staff flows pass |
| 23 Dec | Lane A: fixes only · Lane B: R5–R6 | Claude merges LAUNCH-A, k6, security re-probe; QA chat student areas B–E, H, I, L on new design | Student flows pass |
| 24 Dec AM | Merge redesign · **code freeze 12:00** | Full quick regression A–O · APK on 2 real phones | 0 Blocker/High |
| 24 Dec PM | Blocker fixes only | Client UAT (25 steps), sign-off by 19:00 | Client signs |
| 24 Dec night | — | QA data cleanup, real staff accounts, manual backup, final deploy, portal checks | Go/no-go 21:00 |
| **25 Dec 10:00** | **Launch** | Hourly live checks; Sentry + uptime watched 48 h | — |

Fallback (decide 23 Dec 14:00 only): if R5/R6 are not solid, ship new design for sign-in, Home, Universities, Chat and keep current Documents/Applications screens for a few days.

**Go/no-go (21:00, 24 Dec):** 0 Blocker/High · tests + builds green · branch isolation proven for every staff role · k6 p95 < 1 s, errors < 1% · production smoke passes · client UAT signed · **backups on + manual backup taken** · Sentry test event received · uptime monitor active · privacy/terms final · QA data cleaned · real staff accounts · rollback steps ready. Backups or branch isolation failing = no launch.

## 5. Batch tracker

| Batch | What | Status | Commit / PR | Live-verified |
|---|---|---|---|---|
| R4, AUTH, Tabs/mobile | Speed, layouts, identity rules, per-tab sessions | Merged | #48–#50 | Partly |
| FIX-C1–C5 + CAT1–6 | Counselor 500 (Node 20), catalogue v2 | Merged | #51 `5134ed3` | Yes (counselor state 200) |
| CAT7 + HIST1–11 | Catalogue reads, history/transfer/conversion credit | Merged | #52 `6cceccd` | Not yet (HIST visible recheck pending) |
| JOURNEY-1 | Documents, checklists, applications to Offer accepted | Merged | #53 `0a4f34a` | Yes (Nepal application flow) |
| JOURNEY-3 | Catalogue import 707 files | Done in production | — | Yes (189,899 programs) |
| AI-1 + STORE-1 | Grounded AI, live chat, SDK 36/AAB, reviewer login, deletion | Merged | #54 `200b2f4` | Yes (chat ≤5 s, delete dialog); AI country bug found |
| OPS-A | Request IDs, Pino, Sentry ×3, /health /ready, backup job, staging guard | Merged | #55 `4d3663a` | Yes (`/ready`, request IDs, server traces in Sentry) |
| JOURNEY-2 and 2b | Authentication, onboarding, search, CSP | Done | #58 73ef452 | Report-only confirmed on privacy page |
| LAUNCH-A | Performance, staff access and alerts | Done | #62 e271cd6 | Recheck staff boundaries |
| Documents V2 | Derived checklist status | Done | #61 ca09284 | Historical repair separate |
| Student redesign and launch | Student journeys and mobile UI | Done | #64 b530270 and #67 70d8d9a | Two-phone test pending |
| Super switches | Scoped Admin and student recovery controls | Done | #63 9301b93 | Check actual settings |
| LAUNCH-B | Number change, alert persistence, Admin loading and cleanup guards | Done | #65 4b78a8a and #66 bab8a97 | Cleanup separate |
| Public redesign | Public website | Done | #68 77180ec | Client content approval pending |
| QA and BUG-09 | Head Office, routing, catalogue search and sessions | Done | #70 18b2a84 | Branch API checked |
| Student QA | Signup picker, city and recovery | Done | #71 fcbfbcd | Delivery pending |
| Step 0 | Monitoring BUG-117 through BUG-122 | Live QA reported | #73 · 11fe259 | Operations to confirm alert recipients |
| Step 1 | Branches and dates · BUG-39, 43, 44, 64, 96, 105, 40 and 134 | Local 1,290/1,290 · both builds | bd5cbea, bf775ac, 9ad0fd7 | Merged #74 · production inventory and live checks tracked separately |
| PR #75 carry-over | Contact review decisions and erasure | 1,303/1,303 · HYD and VZG · both builds | dd9bfce | Merged in PR #75. |
| Step 4 | Documents and checklists · BUG-51, 74, 100, 31, 34, 104 | 1,313/1,313 | f7f4dee | PR #76 merged, owner reports live. |
| Step 5 | Applications · BUG-30, 56, 65, 81, 82 · reply dates and next action | 1,320/1,320 · typecheck and both builds passed | f86c48b | Merged #78. Hosted QA pending. |
| Admin consolidation | Staff, Assign work, dashboard activity and Approvals | 1,345/1,345 · typecheck and both builds passed | 847cceb | Merged #84. |
| Approvals and messages | Combined pending count and shared error handling | 1,357 passed across separate runs, typecheck and both builds passed | 244e1bc | PR review and hosted QA pending. |
| Step 2 | BUG-48, BUG-52, BUG-67, BUG-25 server | Local 1,301/1,301 · Chrome 12/12 · typecheck and both builds | 3b08dfa | PR #75 merged, device and delivery QA pending. Public form wiring belongs to Step 3. |
| FINAL-LAUNCH | Recovery availability and matched programme | Local 1,246/1,246 across two suites, 159 browser checkpoints | Merged #72 · 8ad3760 | [Evidence](../../delivery/evidence.md#final-launch) |
| OPS-B and JOURNEY-9 | Restore, rollback, regression and client acceptance | Open | [Launch gates](../../delivery/GO-NO-GO.md) | Hold |

Earlier test counts and failures remain in [dated evidence](../../delivery/evidence.md). Dated notes below describe their original revisions.

## 6. Pending — by owner

25 Dec · Stop after the Step 2 PR. Keep the launch on hold for review and live QA.

**BUG-135 · Medium · Step 9 · Staff admin · Open · Deferred from Step 2**

In Controls → Approvals and Branch Head → Recent handovers, show the student or lead name linked to their record and the requester's name. Replace the browser decline prompt with an inline reason field. QA should verify both screens with a lead and a student, confirm each link opens the correct record and check that the decline reason is saved.

25 Dec · PR #78 review now requires one actionable task. Locked documents are excluded. Each reply-date edit sends one student alert.

25 Dec · Step 5 includes offer reply dates and next-action ordering by request. No migration or historical edits. Merged #78. Hosted T08 and owner sign-off pending.

25 Dec · Step 4 rebased onto PR #75 after review changes merged. Global checklists still require manual activation. Client lists (BUG-54) and Low items BUG-14 and BUG-85 remain pending.

24 Dec · PR #74 review supersedes the separate-review rule for Super Admin moves. Initial placement is immediate. Confirmed Admin and Branch Head moves still require approval. Step 1 includes BUG-134 for network alerts on navigation. BUG-42 stays deferred until the final step. Stop after the Step 1 PR for review, approval and hosted QA. Do not repair old rows as part of this release step.

[GO-NO-GO](../../delivery/GO-NO-GO.md) tracks launch decisions and human checks. Verify backups first. Confirm the catalogue, public claims, FAQ contacts, fees visibility, legacy data scope and checklist ownership with Rajesh. Store accounts and iOS remain deferred.

## 7. Decisions log (with why)

23 Dec 2026 · UI-1 · Supersedes the matching-only city rule. Send typed home_city. Only manual choice sends branch_id. No post-signup branch changes.

22 Dec 2026 · UI-1 · The optional signup city helps match branches only. Onboarding remains the source for the saved home city. Branch transfers go through counselors.

22 Dec · UI-1 · Favourites without source metadata use neutral wording to avoid assigning authorship.

| Date | Decision | Why | By |
|---|---|---|---|
| 23 Dec | Explicit Head Office and review only unconfirmed defaults | Preserve chosen, city, staff and referral placements across conversion. Only staff may change the branch later. | Shiva |
| 20 Dec | Codex develops only; Claude reviews/merges; merges need Shiva's yes | Separation of duties after an unreviewed commit reached main | Shiva |
| 20 Dec | Release 1 ends at **Offer accepted**; visa/enrolment/payroll/commissions = Phase 2 ("coming soon") | Scope control | Shiva |
| 20 Dec | Deletion: in-app DELETE + public /delete-account (OTP) + Super Admin queue, 30 days; keep anonymised applications, invoices, audit entry | Store rules + DPDP; retention marked CLIENT TO CONFIRM | Shiva (client to confirm) |
| 20 Dec | Catalogue priority Nexus 30 > Courses K 20 > Courses-Data/Other 10 | Most reliable source wins | Shiva |
| 21 Dec | Ops stack: Railway + Postgres + Sentry + Pino + uptime monitor. **No Redis, no Better Stack logs, no Slack, no new analytics** in Release 1 | One instance; Redis only helps with 2+ instances. Pages answer in 85–250 ms | Shiva/Claude |
| 21 Dec | Rate limits stored in Postgres; per-IP limits generous (shared Wi-Fi/CGNAT), per-number/account strict | Branch offices and mobile carriers share IPs | Claude review |
| 21 Dec | Original 24-hour CSP proposal superseded on 23 Dec | Keep reporting for launch | Shiva and operations |
| 24 Dec | One feature per review. Use the resolution register on docs/uat-23dec. | Verify monitoring before workflow changes | Shiva and QA |
| 23 Dec | Keep CSP report-only for launch. Review Sentry CSP reports and server logs for a week, then enforce after checking for breakage and obtaining approval. | Prevent blocked previews and public embeds | Operations |
| 21 Dec | Availability target 99.5% (not 99.9%) | Single instance can't honestly promise more | Claude |
| 21 Dec | Database safety = Railway backups + PITR + nightly encrypted dump off-site (R2) + separate staging DB. **No second live production DB** | A mirrored DB copies mistakes too | Claude |
| 21 Dec | Uploaded documents stay in Postgres for Release 1; move to object storage in v1.1 | Simplest; backups include files | Shiva |
| 21 Dec | Sentry org `fly-masters`, **US region**; projects flymasters-server / -web / -android; no Session Replay; PII scrubbed | Privacy; US is allowed under DPDP — privacy policy must name Sentry (US) | Shiva |
| 21 Dec | Launch **25 Dec 10:00**: web + signed APK link. **Play Store, App Store, iOS deferred** | Store accounts/verification take days–weeks | Shiva |
| 21 Dec | **Full student redesign is mandatory in Release 1**; parent access not in Release 1 | Client experience; built in parallel Lane B | Shiva |
| 21 Dec | J6, J7, J8 core are in Release 1 (staff alerts/reminders, branch isolation, mobile/speed); k6 load test before launch | Branches run daily; isolation is the worst-case bug | Shiva/Claude |


## 8. Deviations and incidents (what went wrong, why, fix)

| Date | What happened | Why | Fix / lesson |
|---|---|---|---|
| 23 Dec | Review caught two possible Head Office flags and missed onboarding city matches | Migration 004 already marks Head Office and most cities arrive after signup | Reuse is_head_office and reconsider only unconfirmed defaults. Android CI installed the SDK tools and verified both signed artifacts on fix/qa-bugs. |
| 23 Dec | Earlier BUG-09 inferred the caller branch at conversion | That could change ownership without review | Preserve placement and require a reason on manual moves. The old chat branch write now refuses changes. |
| 19–20 Dec | `/api/counselor/state` returned 500 | `Object.groupBy` needs Node 21+, Railway runs Node 20 | FIX-C1; all tests now run on Node 20 |
| 20 Dec | Commit `3c8944f` reached main without review (inside #53) | Pushed after review, before merge | Post-review done (safe); Claude now merges by exact SHA |
| 20 Dec | Codex release report was out of date (missed deploy, catalogue, Android API 35) | Codex has no live visibility | Claude corrects status in each prompt |
| 20 Dec | `USA_bachelors.xlsx` skipped mid-import | UI click | Re-uploaded as dataset "Other" and applied |
| 21 Dec | OPS-A v1 would not start in production | Required a DB marker nobody had set | Production starts with warning; staging strict |
| 21 Dec | OPS-A v1 Sentry/logs useless (all text stripped) | Over-scrubbing | Scrub PII, keep stack + route |
| 21 Dec | `npm ci` failed (Sentry Capacitor sibling check) | Version ranges, not exact | Pinned 10.76.2; clean-shell verification required |
| 21 Dec | JOURNEY-2 v1: per-IP OTP limit 5, catalogue clean-up per row (+0.3–1.9 s search), login successes counted | Tight limits, read-time function | Fixed in `51a530e`/`a8a0d41` (to verify) |
| 21 Dec | Live QA: AI answered Australia for a Canada question; session token in URL; 2,093 university cards rendered; no CSP | Profile-first matching; legacy student auth; no pagination | JOURNEY-2b (to verify) |
| 21 Dec | Railway backups can't be enabled | Hobby plan | Client to upgrade to Pro |
| 21 Dec | JOURNEY-2b CSP too strict: frame-src 'self' blob: blocks data:application/pdf previews (counselor Documents), YouTube iframes (public pages) and Finance print window | Policy written without an inventory of embeds | Blob previews with cleanup, normalized YouTube embeds, report-only default. [Inventory and rollout](../../delivery/observability.md#csp). No data frames. |
| 21 Dec | LAUNCH-A review · student reads failed at the local connection limit | Staff pool 10 plus student pool 25 could exceed 20 connections | Limit the student pool to 5, bound connection waits and repeat the local test. Review Admin branch coverage before retiring the temporary global override. Final run still failed acquisition and latency thresholds. Profile dashboard query fan-out on representative hardware before merge. |
| 21 Dec | LAUNCH-A default Admin scope changed | Old fixture assumed an unassigned global Admin | Assign a branch. ADMIN_ALL_BRANCHES defaults false. Check existing memberships before release. |
| 21 Dec | PostgreSQL refused connections in concurrent QA. First k6 missed two error thresholds | Local connection capacity was implicit | Suite rerun at 160 connections. k6 rerun at 100. See evidence for limits. |
| 24 Dec | Failed reads looked empty | Error fallbacks suppressed failures | Required reads fail explicitly and report once per name per five minutes |
| 23 Dec | Recovery displayed disabled methods and search omitted matching names | UI learned availability after errors and query returned school data only | FINAL-LAUNCH checks options first and returns one programme per match |
| 21 Dec | Database 76% full | Raw import files + base64 documents in Postgres | DB report + purge preview built; resize/purge decision pending |

## 9. QA plan and bug rules

Test catalogue: **FlyMasters QA Testing Brief** (areas A–O, ~100 cases) in the QA chat; live results in `qa-account-register.md` / evidence.

| Severity | Examples | Rule |
|---|---|---|
| Blocker | Can't sign in, wrong-branch data, data loss, crash | Fix same day; launch waits |
| High | Key flow broken, workaround exists | Fix before 24 Dec 12:00 freeze |
| Medium | Wrong text, layout | If time allows, else week 1 |
| Low | Cosmetic | v1.1 |

Bug format: `BUG-xx | Test ID | Severity | Role/Branch/Device | Steps | Expected | Actual | Screenshot`. Batches to Codex at 13:00 and 20:00.

Live QA done 21 Dec (production `4d3663a`): signed-out 401 on all protected routes · student only sees own rows; whole-DB, messages, storage refused · counselor 403 on admin/super routes · chat both ways ≤5 s · sender labels correct · delete dialog needs exact "DELETE" · no console errors · student page 141 ms, counselor dashboard 6 calls / 0.5 s.

## 10. Key flows

**Student journey (Release 1)**
```mermaid
flowchart LR
  A[Sign in with WhatsApp number] --> B[OTP] --> C[Onboarding: about you, goals, studies, check] --> D[Home: one next step]
  D --> E[Matches / search universities] --> F[My list ranked] --> G[Counselor recommends / accepts]
  G --> H[Checklist opened by counselor] --> I[Upload documents] --> J{Approved?}
  J -- needs fix --> I
  J -- yes --> K[Application: Preparing → Approved → Submitted ref → Offer received → Offer accepted]
  K --> L[Visa: coming soon]
  D --> M[Chat: AI + counselor]
```

**Lead to student (staff)**
```mermaid
flowchart LR
  L[Lead created / referral] --> T[Telecaller calls, outcome, follow-up] --> V{Converted?}
  V -- no --> T
  V -- yes --> W[Waiting for counselor] --> X[Admin assigns counselor] --> S[Counselor: shortlist, documents, applications]
  T -. read-only history kept .-> S
  S --> TR[Transfer / coverage: history moves with record]
```

**Deploy and rollback**
```mermaid
flowchart TD
  A[Merge to main] --> B[Railway build + /ready health check]
  B -- fails --> C[Old build keeps serving]
  B -- passes --> D[Claude live checks]
  D -- problem --> E[Railway: redeploy previous deployment]
  E --> F{Data affected?}
  F -- yes --> G[Restore: PITR to new service, verify, switch DATABASE_URL]
```

## 11. Infrastructure inventory (no secret values here)

| System | Item |
|---|---|
| Railway | Project `beautiful-bravery`, env `production`, Singapore. Services: FlyMasters-Latest (app), Postgres (live, 4.7 GB volume), Postgres-TST_ (old EU copy — delete later). Plan: Hobby |
| Railway variables (names) | NODE_ENV, JWT_SECRET, DATABASE_URL, GEMINI_API_KEY, WHATSAPP_* , SENTRY_DSN_SERVER, VITE_SENTRY_DSN_WEB, STORE_REVIEW_* (off), ADMIN_SIGNUP_CODE (delete before launch) |
| Sentry | Org `fly-masters` (US). Projects flymasters-server (Express), flymasters-web (React), flymasters-android (Capacitor). |
| GitHub | Repo `rajeshvarma-git/FlyMasters-Latest`. Secrets: SENTRY_AUTH_TOKEN, VITE_SENTRY_DSN_WEB, VITE_SENTRY_DSN_ANDROID (four Android signing secrets verified by main build). Variables: SENTRY_ORG, SENTRY_PROJECT_WEB, SENTRY_PROJECT_ANDROID |
| Cloudflare | Account created (owner: Shiva) — R2 bucket pending (card needed) |
| Uptime | Not set up yet |

## 12. Student design — one source

**The design is `docs/design/student-redesign/` (30 screens) in GitHub.** The design canvas artifact and the mockups zip are identical copies of it (checked 21 Dec, all 31 files match) — use the canvas only to view. Screenshots of the running app are progress checks, never a design; where they differ from the mockups, the app is wrong.

## 13. Where things are

| Need | File |
|---|---|
| Changelog per batch | [README.md](../../delivery/README.md) |
| Old plans and snapshots (do not plan from these) | [../archive/README.md](../README.md) |
| Test proof | [evidence.md](../../delivery/evidence.md) |
| Requirements / feature status | [requirements.md](../../delivery/requirements.md), [feature-status.md](../../delivery/feature-status.md) |
| Client guide / admin guide | [client-guide.md](../../delivery/client-guide.md), [admin-features-guide.md](../../delivery/admin-features-guide.md) |
| Ops | [production-architecture.md](../../delivery/production-architecture.md), [observability.md](../../delivery/observability.md), [operations-runbook.md](../../delivery/operations-runbook.md), [backup-recovery.md](../../delivery/backup-recovery.md), [environments.md](../../delivery/environments.md) |
| Student redesign mockups | `docs/design/student-redesign/` (Lane B adds) |
| Roles and flows | [../ROLES-AND-FLOWS.md](roles-and-flows-2026-11-29.md) |

## REDESIGN-2 implementation notes

**21 Dec 2026 · Student Batch 1.** After rebasing on ea0b6ae, D1 bb2d4c6 and D2 50558e9 passed with Google font hosts blocked. Chat hit tests passed at 390×667, 390×844, 1280×720 and 1280×800. D4 307db34 showed the offer stage after delayed profile, shortlist and application responses. D5 78461c9 retained support and sign-out under Me. The final colour pass covered repeated actions and empty states. Local Playwright used synthetic API responses with service workers blocked for fixture isolation. Evidence includes 8 initial and 31 final screenshots. Document rules, server work, client acceptance and the 14-workflow retest remain separate.

Node 20.20.2 passed 1,212 of 1,212 tests on isolated PostgreSQL, including 48 screen checks. Typecheck, web build and student-native web assets passed. Browser and device acceptance remain pending.

The design has 49 HTML files. UI-1 tracks 39 student and account states. UI-2 owns the nine public screens. DesignSystem supplies tokens in student.css. React render tests check content and controls, including placeholders. They do not establish visual parity.

| Reference | Component | Behaviour |
|---|---|---|
| ReferralLanding, SignIn, SignUp, ResetPassword | ReferralLanding, Auth | Referral link continues to signup. Existing phone, email and student login credentials are preserved. |
| Otp, AboutYou, Welcome, Studies, Summary | WhatsAppVerificationGate, ChatInput, Intake, StudentCaseChat | One accessible six-digit field. The advisor controls the order of questions and edits. |
| Main, Waiting, Journey, Notifications, SearchAll | StudentDashboard, Journey, StudentNotifications, StudentNavigation, GlobalSearch | Saved data drives next actions, recent updates, counselor and tuition. Search covers student links, chat excerpts, documents and paged universities. |
| VerifyEmail | EmailDetails | Read-only saved address with a counselor link. No verification transaction. |
| Matches, Search, University, UniversityDetails, Program | StudentUniversities, UniversityInfoView, Program | Country filter sheet, paged search, inline university page and three tabs. Published courses only. Saving remains university-level. |
| MyList, ConsentList | UniversityShortlists | Counselor picks share the existing per-choice consent actions. |
| Chat, ChatCatalogue, CallRequested | StudentMessages, StudentCaseChat, AdvisorAnswer, CallReceipt | One conversation and callback request. No promised call time. |
| Documents, Upload, DocRejected, DocsLocked | StudentDocuments, FileGuidance | Country and shared requirements use existing permissions and review status. |
| Applications, Application, Offer | StudentApplications, Offer | Active and finished applications share one view. |
| Me, EditProfile, BranchPicker | Me, StudentProfileForm, BranchChange | Branch choices use active branches and report when staff ownership prevents a change. |
| DeleteAccount, DeleteDone, Offline, LoadError | DeleteAccount, DeletionReceipt, Connectivity, ScreenState | Existing deletion request, one offline indicator and retry. |

### Outstanding differences

- Signup still collects email and name before verification. The server requires a valid email. Moving these fields after verification needs an account API change. Returning students keep password login and existing server challenges.
- Recovery uses the existing email reset link. No student WhatsApp recovery or email code verification API was found. Profile contact editing does not verify a new login number.
- Review with populated student data at 390 and 1280. Check data-dependent empty states, filters, consent, branch assignment and uploaded files. Do not infer programme fees, eligibility or counselor availability from mock data.
- Removed unused StudentChatWidget, StudentPrivateChat, StudentTelecallerChat, StudentUnifiedChat and OfflineIndicator. Old chat links redirect to Messages. Matches no longer uses a detail dialog.

### LAUNCH-B follow-up · 22 Dec

Pending review includes real WhatsApp delivery, browser checks for one popup across devices, Admin transitions with a slow connection and the production /auth console. No changes to Documents V2 or PR #63 switches. Cleanup now previews all active Nepal universities. Deactivation requires explicit IDs and a backup ID, plus --confirm-production for remote targets. No production run. Historical signup-code usage is unknown without a dedicated audit event.

### QA smoke follow-up · 22 Dec 2026

Review fix/qa-bugs from 77180ec. Confirm the delayed cross-tab logout and stale deployment scenario in a browser, the counselor zero-student rate, call history and status menus at 766 px. Branch and USA merge proposals are read-only. No automatic branch choice when several memberships qualify. No production changes.


## Word upload repair · 25 Dec 2026

Separate branch fix/word-uploads from f7f4dee. [c29a012 evidence](../../delivery/evidence.md#word-uploads). Word formats remain opt-in. No review policy change. Merged #80. Hosted T09 pending.
