# FlyMasters — Master Tracker (single source of truth)

**Last updated:** 22 Dec 2026, public UI review · **Maintained by:** Claude (review/merge/QA) · **Update rule:** every batch report, merge, deploy, decision or deviation adds a line here in the same PR.
**Last updated:** 22 Dec 2026, LAUNCH-B server verification · **Maintained by:** Claude (review/merge/QA) · **Update rule:** every batch report, merge, deploy, decision or deviation adds a line here in the same PR.

Read this file first. Detailed history stays in [README.md](README.md) (changelog) and [evidence.md](evidence.md) (test proof).

---

## 1. Snapshot

| Item | Value |
|---|---|
| Production URL | https://flymasters-latest-production.up.railway.app |
| Production (main) | `73ef452` — PR #58 JOURNEY-2 + 2b, deployed 21 Dec (live checks pending: needs side panel) |
| Development head (`fix/student-atomic-intake`) | LAUNCH-A · development verification · review pending |
| Redesign branch (`feat/student-redesign`) | Lane B — R1–R6 built (`4e98033`); Claude visual review: 7 fixes requested; must rebase on main |
| Launch | **25 Dec 2026, 10:00 IST** — web portals + signed Android APK download link |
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
| JOURNEY-2 (merged #58) | Phone sign-in, OTP limits/lockout, onboarding resume, referral, reviewer limit, Sentry test button, DB report, purge preview, catalogue normaliser | Reviewed 21 Dec — OK (limits 30/IP, login credit, no per-row cleanup) | `49afb43`…`fbb31c0` | — |
| JOURNEY-2b | AI country/subject, token out of URL, universities pagination, CSP, duplicate fetch, profile scroll | CSP correction built and tested locally. Re-review and 24-hour live observation pending | `b4e26ed`, `a8a0d41`, `4585afd` | — |
| BUG-09 replacement | Head Office, signup placement, To route and audited moves | [2827f99 · 1,154/1,154, types and builds passed](evidence.md#bug-09-review) | Dev | UI-1 picker and browser acceptance pending |
| QA smoke fixes | Branch handling, catalogue, student login, handoff, Admin and staff UI | [1,154/1,154, types and builds passed](evidence.md#qa-smoke-fixes) | Dev | Cross-tab, redeploy and visual checks pending |
| LAUNCH-B | D10, BUG-17, Admin loading, QA cleanup, auth worker | [1,144/1,144, typecheck and both builds](evidence.md#launch-b) through 4506ace | Dev | Pending device and browser review |
| LAUNCH-A | J6 + J7 + J8, dashboard performance and [server fixes](evidence.md#launch-a-server-fixes) | Task 2 through 73494bb passed 1,138/1,138. D12 and D13 off pending approval.  Task 1 passed · 0/13,278 errors · max p95 889.91 ms · [evidence](evidence.md#22-dec--launch-a-idle-host-gate-passed) | Dev | Browser pending |
| SUPER-SWITCHES | Admin all-branch access, student WhatsApp reset and student email code become Super Admin switches (Controls & activity → Switches); Railway variables only seed the first value | Branch feat/super-switches. superSwitches.db.test.mjs passes; full suite 1,138 pass, 1 skip; typecheck and both builds pass · [evidence](evidence.md#super-switches) | Claude | Merged 22 Dec (Shiva yes 18:28) |
| REDESIGN R1–R6 | Student app new design (30 screens) | Not started | Lane B | — |
| REDESIGN R1–R6 | Original 30 student references | Reviewed at f107387, advisor labels updated | feat/student-redesign | Seven review findings passed at 390 and 1280 per reviewer |
| REDESIGN-2 / UI-1 | 22 Dec · Batch 2 D3 unified document rows and locks, D6 fit groups, D7 filters, D9 ranked choices and consent, D10 profile, D14 editable summary, P3 student polish | Node 20 + isolated PostgreSQL 1,218/1,218 D3 and 1,221/1,221 combined. Final student + advisor rerun 116/116. Typecheck, web and student-native builds passed. Synthetic Chrome 390/1280, 46 captures. | Design d77c1bc · Batch 1 f73fecd · D3 a9f4063 · D6 13cab56 · D7 d7f4005 · D9 d77410f · D10 824ecdf · D14 30f07d5 | Review pending. Fit requires an explicit rating. Filters say Show results and omit partial counts. Number change verification and approved-file enforcement belong to the server lane. |
| UI-2 | Public site · integrated b530270 | 1,231/1,231 · 30 browser cases · [Services Lighthouse median 72](evidence.md#ui-2-services-mobile-performance) | 203c766 → 4d2c74e | Local target met. Content approval and review pending. |
| UI-1 launch | Student 1.0.2 (3) · filter copy, mobile targets, Documents V2 | 1,231/1,231 · 141 browser checks · [QA APK evidence](evidence.md#ui-1-student-launch-qa) | ed131d0 | Internal debug build only. Physical phone review and release signing pending. |
| UI-1 student QA | BUG-03/04, 05, 07, 08, 14, 18 | 1237 tests, 141 browser checks | [d864f59](evidence.md#student-qa-december-22) | BUG-07 API integration pending |
| UI-1 nearest branch | Optional signup selection and read-only assignment | 1,237 tests and 147 synthetic browser cases | [791a539](evidence.md#student-branch-picker) | Real API pending |
| UI-1 recovery | City and explicit signup choice, read-only assignment, dual reset | 1,237 tests, 159 browser checks | [5fdf1de](evidence.md#student-recovery) | Integrated API QA pending |
| OPS-B | Restore rehearsal, rollback runbook, env checks, npm audit, source-map alignment | Not started (parts pulled into launch night) | — | — |
| DOCS-V2 (Claude) | One source of truth for document status: checklist items derived from the student's files (+ Admin waiver); approved files counted at checklist activation (BUG-16/D16); deleting one file no longer resets an approved type; students cannot replace or delete approved files (D3 server); history script `scripts/documents-reconcile.mjs` (dry run default) | Built and tested locally, PR open, not merged. Release target 26 Dec | `feat/documents-v2` (see PR) | Script run on production only after a backup and Shiva's yes, dry run first. Plan: docs/delivery/DOCUMENTS-V2.md |
| JOURNEY-9 | Release candidate, UAT script, cleanup script | Not started | — | — |

## 6. Pending — by owner

23 Dec 2026 · UI-1 · Verify recovery switches, delivery and signup persistence on an isolated integrated server after server review.

22 Dec 2026 · UI-1 · After the branch API merges, rebase fix/student-qa and verify signup, fallback routing and assigned branch against an isolated real server.

22 Dec · Server lane · BUG-07 return matched_program for programme matches, then verify in integrated search.
23 Dec 2026 · UI-1 connects the signup branch picker and retires student self-service changes. Super Admin checks the existing Head Office designation and chooses an active branch only if needed. The operator reviews a backup and preview before any separate data operation. No live cleanup ran.

**Codex (Lane A):** LAUNCH-A review → QA bug batches.
22 Dec 2026 · UI-1 review db8bed6. Student filters, fit chips and document status passed local checks. Superseded by the UI-1 launch checks on b530270.

22 Dec 2026 · UI-2 at 3b94551. Local Services mobile median 71 over five runs. [Metrics and request sizes](evidence.md#ui-2-services-mobile-verification--22-dec-2026).

**Public site** · Client to verify [claims, contacts and sections](public-site-client-review.md). After integration, repeat the browser checks with approved content.
**Codex (Lane B):** start `feat/student-redesign` R1–R6 from mockups (`docs/design/student-redesign/`).

**Claude:**
1. Re-review CSP correction, including counselor PDF, Finance print and all public embeds. After deploy verify reports and wait for 24 clean hours before CSP_ENFORCE=1.
2. After Shiva's yes: merge, deploy, live re-check (OTP, AI Canada query, universities payload, CSP, no token in URL).
3. Admin-side live probes (branch isolation, Super Admin screens) — needs admin tab signed in.
4. With separate yes: run DB size report and catalogue normaliser on production.
5. Lane B reviews at each checkpoint; k6 run; go/no-go checklist.

**Shiva:**
1. Send Lane B redesign prompt to a new Codex thread (attach mockups zip).
2. Sign in to admin tab → "admin test".
3. Uptime monitor on `/ready` (1 min, email alerts).
4. Admin › AI FAQs: office timings, branch addresses, contact.
5. Cloudflare R2: add card, then Claude creates the backup bucket.
6. Message Rajesh (below).

**Client (Rajesh):**
1. **Railway Pro upgrade** ($20/month) — backups + PITR. **Launch blocker.**
2. Database volume: resize (76% full) or approve raw-import purge.
3. Final Privacy Policy + Terms (drafts from store chat); retention rules confirmation; privacy@flymasters.in.
4. Real staff list (name, role, branch, email, phone).
5. UAT person and slot: 24 Dec afternoon.
6. Business rules: Release 1 ends at Offer accepted; checklist owner; Super Admins; fees visible to students?; old data migration?
7. Stores (January): D-U-N-S, Play organisation account, Apple Developer.

**Before launch (with Shiva's yes):** delete 2 Nepal test universities; QA checklists ("QA test - Dasari only", "QA test - Germany only", "QA Canada - Masters", "QA Nepal - All levels", "QA publish test - Italy"); QA students' data (e.g. Dasari budget "30 lakhs total (QA test)"); delete `ADMIN_SIGNUP_CODE`; set `WHATSAPP_APP_SECRET`; delete old EU database "Postgres-TST_" once off-site backups run.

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

### QA smoke follow-up · 22 Dec 2026

Review fix/qa-bugs from 77180ec. Confirm the delayed cross-tab logout and stale deployment scenario in a browser, the counselor zero-student rate, call history and status menus at 766 px. Branch and USA merge proposals are read-only. No automatic branch choice when several memberships qualify. No production changes.
