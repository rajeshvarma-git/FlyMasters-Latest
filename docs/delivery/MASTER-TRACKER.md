# FlyMasters — Master Tracker (single source of truth)

**Last updated:** 23 Dec 2026 00:45 IST, Delivery Lead sync (production `77180ec`) · **Maintained by:** Claude (review/merge/QA) · **Update rule:** every batch report, merge, deploy, decision or deviation adds a line here in the same PR.

Read this file first. Detailed history stays in [README.md](README.md) (changelog) and [evidence.md](evidence.md) (test proof).

---

## 1. Snapshot

| Item | Value |
|---|---|
| Production URL | https://flymasters-latest-production.up.railway.app |
| Production (main) | `77180ec` — live and verified 23 Dec 00:31 IST (`/api/version`), 27 migrations. Contains #62 LAUNCH-A, #61 Documents v2, #64 UI-1, #63 Super Admin switches, #65 LAUNCH-B, #66 prelaunch-cleanup guards, #67 UI-1 student launch (Android 1.0.2), #68 UI-2 public site |
| In review | `fix/qa-bugs` `3fc1d2c` (BUG-01, 02, 06, 07, 10, 11, 12, 13, 15, 18; BUG-09 default-branch redesign in progress) → then `fix/student-qa` `c70ea8e` (student BUG-03, 04, 05, 07, 08, 14, 18 + Nearest branch picker) |
| Android | Release key created and backed up by Shiva; 4 GitHub Actions secrets set 22 Dec 23:51; signed APK from main in progress (Codex Main) |
| Launch | **26 Dec 2026** — web portals + signed Android APK download link (moved from 25 Dec; 25 Dec is freeze) |
| Not in this launch | Google Play / App Store listing, iOS app (January) |
| Catalogue in production | 11 countries · 2,475 universities · 189,899 programs |
| Database | 3.5 GB of 4.7 GB volume (76%) — **action needed** |
| Backups | **Not on** — Railway Hobby plan; needs Pro upgrade (client) |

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

## 4. Launch plan (re-planned 22 Dec)

| Day | Build | QA | Exit gate |
|---|---|---|---|
| 23 Dec | Merge `fix/qa-bugs` (after BUG-09 default-branch work + Delivery Lead review), then `fix/student-qa` | QA retest on production | QA list closed or deferred with reason |
| 24 Dec | Blocker fixes only | Full regression · signed APK on a real phone · backup · documents-reconcile and prelaunch-cleanup (dry run first, then apply with Shiva's yes) | 0 Blocker/High |
| 25 Dec | **Freeze** | Go/no-go checks | Go/no-go |
| **26 Dec** | **Release: web + APK** | Live checks; Sentry + uptime watched 48 h | — |
| January | Play Store, App Store, iOS | — | — |

**Go/no-go (25 Dec):** 0 Blocker/High · tests + builds green · branch isolation proven for every staff role · k6 p95 < 1 s, errors < 1% · production smoke passes · client UAT signed · **backups on + manual backup taken** · Sentry test event received · uptime monitor active · privacy/terms final · QA data cleaned · real staff accounts · rollback steps ready. Backups or branch isolation failing = no launch.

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
| JOURNEY-2 (merged #58) | Phone sign-in, OTP limits/lockout, onboarding resume, referral, reviewer limit, Sentry test button, DB report, purge preview, catalogue normaliser | Reviewed 21 Dec — OK (limits 30/IP, login credit, no per-row cleanup) | `49afb43`…`fbb31c0` | — |
| JOURNEY-2b | AI country/subject, token out of URL, universities pagination, CSP, duplicate fetch, profile scroll | CSP correction built and tested locally. Re-review and 24-hour live observation pending | `b4e26ed`, `a8a0d41`, `4585afd` | — |
| LAUNCH-B | D10, BUG-17, Admin loading, QA cleanup, auth worker | Merged · [1,144/1,144](evidence.md#launch-b) | #65 | Live in `77180ec` |
| LAUNCH-A | J6 + J7 + J8, dashboard performance and [server fixes](evidence.md#launch-a-server-fixes) | Task 2 through 73494bb passed 1,138/1,138. D12 and D13 off pending approval.  Task 1 passed · 0/13,278 errors · max p95 889.91 ms · [evidence](evidence.md#22-dec--launch-a-idle-host-gate-passed) | Dev | Browser pending |
| SUPER-SWITCHES | Admin all-branch access, student WhatsApp reset and student email code become Super Admin switches (Controls & activity → Switches); Railway variables only seed the first value | Branch feat/super-switches. superSwitches.db.test.mjs passes; full suite 1,138 pass, 1 skip; typecheck and both builds pass · [evidence](evidence.md#super-switches) | #63 | Merged 22 Dec (Shiva yes 18:28) |
| REDESIGN R1–R6 | Original 30 student references | Reviewed at f107387, advisor labels updated | feat/student-redesign | Seven review findings passed at 390 and 1280 per reviewer |
| REDESIGN-2 / UI-1 | 22 Dec · Batch 2 D3 unified document rows and locks, D6 fit groups, D7 filters, D9 ranked choices and consent, D10 profile, D14 editable summary, P3 student polish | Node 20 + isolated PostgreSQL 1,218/1,218 D3 and 1,221/1,221 combined. Final student + advisor rerun 116/116. Typecheck, web and student-native builds passed. Synthetic Chrome 390/1280, 46 captures. | Design d77c1bc · Batch 1 f73fecd · D3 a9f4063 · D6 13cab56 · D7 d7f4005 · D9 d77410f · D10 824ecdf · D14 30f07d5 | Merged #64 `b530270`, live 22 Dec (self-hosted font, 0 Google Fonts calls). Fit requires an explicit rating. Filters say Show results and omit partial counts. Number change verification and approved-file enforcement belong to the server lane. |
| UI-2 | Public site · integrated b530270 | 1,231/1,231 · 30 browser cases · [Services Lighthouse median 72](evidence.md#ui-2-services-mobile-performance) | 203c766 → 4d2c74e | Merged #68. Client content approval pending. |
| UI-1 launch | Student 1.0.2 (3) · filter copy, mobile targets, Documents V2 | 1,231/1,231 · 141 browser checks · [QA APK evidence](evidence.md#ui-1-student-launch-qa) | ed131d0 | Merged #67. Release-signed APK build in progress; real-phone check 24 Dec. |
| OPS-B | Restore rehearsal, rollback runbook, env checks, npm audit, source-map alignment | Not started (parts pulled into launch night) | — | — |
| DOCS-V2 (Claude) | One source of truth for document status: checklist items derived from the student's files (+ Admin waiver); approved files counted at checklist activation (BUG-16/D16); deleting one file no longer resets an approved type; students cannot replace or delete approved files (D3 server); history script `scripts/documents-reconcile.mjs` (dry run default) | Merged · Delivery Lead 1,139/1,139 at 8aba3c8 | #61 `ca09284` | Script run on production only after a backup and Shiva's yes, dry run first. Plan: docs/delivery/DOCUMENTS-V2.md |
| JOURNEY-9 | Release candidate, UAT script, cleanup script | Cleanup guards merged (#66); UAT script not started | #66 | — |
| QA-BUGS | BUG-01, 02, 06, 07, 10, 11, 12, 13, 15, 18 + BUG-09 default branch (Head Office, `branch_source`, To-route list, change-branch rights, same-branch counselor, backfill dry run) | In progress · BUG-09 being redone | `fix/qa-bugs` `3fc1d2c` | Delivery Lead review after BUG-09 push |
| STUDENT-QA | Student BUG-03, 04, 05, 07, 08, 14, 18 + Nearest branch picker at sign-up | Pushed · merges after QA-BUGS | `fix/student-qa` `c70ea8e` | Review after QA-BUGS |

## 6. Pending — by owner

**Merge order:** `fix/qa-bugs` (after BUG-09) → `fix/student-qa`. Each needs the Delivery Lead review (clean npm ci, NODE_ENV=test suite, typecheck, both builds, browser checks) and Shiva's yes by exact SHA. Codex never merges or deploys.

**Codex (Main):** BUG-09 default-branch work on `fix/qa-bugs`; signed APK from main.
**Codex (UI-1):** `fix/student-qa` — hold for review after QA-BUGS.
**Codex (UI-2):** client feedback on the public site when it arrives.

**Claude (Delivery Lead):** review `fix/qa-bugs` then `fix/student-qa`; live check after each deploy; QA chat retest list after each merge; APK install check on 24 Dec.

**Shiva:**
1. Production backup method: Railway Pro or Cloudflare R2. Then documents-reconcile dry run and prelaunch-cleanup preview.
2. Assign every Admin's branches on the coverage page, then turn off the `admin_all_branches` switch; mark the Head Office branch.
3. Set `WHATSAPP_APP_SECRET` before launch.
4. Uptime monitor on `/ready`; AI FAQ content.

**Client (Rajesh):**
1. Backups (Railway Pro) and database size (76% full): resize or approve the raw-import purge.
2. Privacy Policy and Terms approval (Sentry US named as a processor).
3. WhatsApp password reset and email code: on or off (Super Admin switches).
4. Public site feedback ([claims, contacts and sections](public-site-client-review.md)); keep Travel page?
5. Real staff list; UAT person.
6. Stores (January): D-U-N-S, Play organisation account, Apple Developer.

**Before launch (with Shiva's yes):** delete 2 Nepal test universities; QA checklists ("QA test - Dasari only", "QA test - Germany only", "QA Canada - Masters", "QA Nepal - All levels", "QA publish test - Italy"); QA students' data (e.g. Dasari budget "30 lakhs total (QA test)"); delete `ADMIN_SIGNUP_CODE`; set `WHATSAPP_APP_SECRET`; delete old EU database "Postgres-TST_" once off-site backups run.

## 7. Decisions log (with why)

| Date | Decision | Why | By |
|---|---|---|---|
| 22 Dec | Release moves to 26 Dec (web + APK); 25 Dec is freeze; Play Store and App Store in January | Time for QA-BUGS, real-phone APK, backup and data cleanup | Shiva |
| 22 Dec | `admin_all_branches`, `student_whatsapp_reset`, `student_email_code` become Super Admin switches (#63); Railway variables only seed the first value | Turn the Admin bridge off without a deploy; client decisions without a deploy | Shiva |
| 22 Dec | BUG-09 redesigned as default-branch routing: Super Admin marks a real branch as Head Office; `branch_source` on every lead/student; only `default` goes to To route (Keep in HO or Move, 24 h alert); change-branch rights by role; counselor assignment same branch only | Unrouted leads must not sit invisible or leak across branches | Shiva |
| 20 Dec | Codex develops only; Claude reviews/merges; merges need Shiva's yes | Separation of duties after an unreviewed commit reached main | Shiva |
| 20 Dec | Release 1 ends at **Offer accepted**; visa/enrolment/payroll/commissions = Phase 2 ("coming soon") | Scope control | Shiva |
| 20 Dec | Deletion: in-app DELETE + public /delete-account (OTP) + Super Admin queue, 30 days; keep anonymised applications, invoices, audit entry | Store rules + DPDP; retention marked CLIENT TO CONFIRM | Shiva (client to confirm) |
| 20 Dec | Catalogue priority Nexus 30 > Courses K 20 > Courses-Data/Other 10 | Most reliable source wins | Shiva |
| 21 Dec | Ops stack: Railway + Postgres + Sentry + Pino + uptime monitor. **No Redis, no Better Stack logs, no Slack, no new analytics** in Release 1 | One instance; Redis only helps with 2+ instances. Pages answer in 85–250 ms | Shiva/Claude |
| 21 Dec | Rate limits stored in Postgres; per-IP limits generous (shared Wi-Fi/CGNAT), per-number/account strict | Branch offices and mobile carriers share IPs | Claude review |
| 21 Dec | Default web CSP to reporting. Claude enables enforcement after 24 clean hours | Verify working reports and daily workflows first | Shiva/Claude |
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
| 21 Dec | JOURNEY-2b CSP too strict: frame-src 'self' blob: blocks data:application/pdf previews (counselor Documents), YouTube iframes (public pages) and Finance print window | Policy written without an inventory of embeds | Blob previews with cleanup, normalized YouTube embeds, report-only default. [Inventory and rollout](observability.md#csp). No data frames. |
| 21 Dec | LAUNCH-A review · student reads failed at the local connection limit | Staff pool 10 plus student pool 25 could exceed 20 connections | Limit the student pool to 5, bound connection waits and repeat the local test. Review Admin branch coverage before retiring the temporary global override. Final run still failed acquisition and latency thresholds. Profile dashboard query fan-out on representative hardware before merge. |
| 21 Dec | LAUNCH-A default Admin scope changed | Old fixture assumed an unassigned global Admin | Assign a branch. ADMIN_ALL_BRANCHES defaults false. Check existing memberships before release. |
| 21 Dec | PostgreSQL refused connections in concurrent QA. First k6 missed two error thresholds | Local connection capacity was implicit | Suite rerun at 160 connections. k6 rerun at 100. See evidence for limits. |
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
| GitHub | Repo `rajeshvarma-git/FlyMasters-Latest`. Secrets: SENTRY_AUTH_TOKEN, VITE_SENTRY_DSN_WEB, VITE_SENTRY_DSN_ANDROID (+ 4 AAB signing secrets pending). Variables: SENTRY_ORG, SENTRY_PROJECT_WEB, SENTRY_PROJECT_ANDROID |
| Cloudflare | Account created (owner: Shiva) — R2 bucket pending (card needed) |
| Uptime | Not set up yet |

## 12. Student design — one source

**The design is `docs/design/student-redesign/` (30 screens) in GitHub.** The design canvas artifact and the mockups zip are identical copies of it (checked 21 Dec, all 31 files match) — use the canvas only to view. Screenshots of the running app are progress checks, never a design; where they differ from the mockups, the app is wrong.

## 13. Where things are

| Need | File |
|---|---|
| Changelog per batch | [README.md](README.md) |
| Old plans and snapshots (do not plan from these) | [../archive/README.md](../archive/README.md) |
| Test proof | [evidence.md](evidence.md) |
| Requirements / feature status | [requirements.md](requirements.md), [feature-status.md](feature-status.md) |
| Client guide / admin guide | [client-guide.md](client-guide.md), [admin-features-guide.md](admin-features-guide.md) |
| Ops | [production-architecture.md](production-architecture.md), [observability.md](observability.md), [operations-runbook.md](operations-runbook.md), [backup-recovery.md](backup-recovery.md), [environments.md](environments.md) |
| Student redesign mockups | `docs/design/student-redesign/` (Lane B adds) |
| Roles and flows | [../ROLES-AND-FLOWS.md](../ROLES-AND-FLOWS.md) |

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
