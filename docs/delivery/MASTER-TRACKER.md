# FlyMasters — Master Tracker (single source of truth)

**Last updated:** 21 Dec 2026, 21:30 IST, Delivery Lead check of all 3 lanes · **Maintained by:** Claude (review/merge/QA) · **Update rule:** every batch report, merge, deploy, decision or deviation adds a line here in the same PR.

Read this file first. Detailed history stays in [README.md](README.md) (changelog) and [evidence.md](evidence.md) (test proof).

---

## 1. Snapshot

| Item | Value |
|---|---|
| Production URL | https://flymasters-latest-production.up.railway.app |
| Production (main) | `ea0b6ae` — #58 JOURNEY-2 + 2b (`73ef452`) + #59 docs. Live checks after the #58 deploy pending |
| Main/server lane (`fix/student-atomic-intake`) | LAUNCH-A `c1abdde` · HOLD: k6 load gate failed (Codex run) · load fix prompt sent 21 Dec |
| UI-1 student app (`feat/student-redesign`) | REDESIGN-2 `b9565a3` · HOLD: P1 defects D1–D3 · fix prompt sent 21 Dec, target merge 22 Dec AM |
| UI-2 public site (`feat/public-redesign`) | Not created yet · kickoff prompt sent 21 Dec (branch from `3bf9db7`) |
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
| JOURNEY-2 | Phone sign-in, OTP limits/lockout, onboarding resume, referral, reviewer limit, Sentry test button, DB report, purge preview, catalogue normaliser | Merged | #58 `73ef452` | Pending |
| JOURNEY-2b | AI country/subject, token out of URL, universities pagination, CSP, duplicate fetch, profile scroll | Merged · CSP report-only, 24 clean hours before enforcing | #58 `73ef452` | Pending |
| LAUNCH-A | J6 core (alerts, reminders, dead links) + J7 core (branch isolation on API) + J8 core (360 px, speed, APK) + k6 | **HOLD** · Admin coverage page, pool limits (10 staff + 5 student), fixture guards done · Codex k6 failed: 17/2,275 errors, p95 5–18.5 s (20-slot local DB) · Claude re-check 21 Dec at 100 connections: suite 1,134 pass / 0 fail / 1 skip, typecheck + both builds OK, k6 **0/11,439 errors**, p95 over 1 s only on Admin 1.27 s, Branch Head 1.22 s, Caller leads 1.10 s ([evidence](evidence.md#launch-a)) · load fix next, then D12–D16 · merge needs the [Admin bridge](#admin-branch-bridge) | `d078e2c`…`c1abdde` | — |
| REDESIGN-2 (UI-1) | Student app new design (49-screen source `d77c1bc`) | **HOLD** · QA done · P1: D1 Google Fonts @import crashes app, D2 chat box under tab bar, D3 Documents progress/duplicates/Delete on approved · then P2 list | `b9565a3` | — |
| DOCS-V2 (Documents lane, main Claude chat) | One source of truth for document status: item status derived from the student's files, including at activation; `documents-reconcile.mjs` for production history | Built · merges after LAUNCH-A, rebased (resolve evidence.md, regenerate history.md) · Delivery Lead re-runs `documentsV2.db.test.mjs` with the suite · reconcile script only after a backup, dry run first, Shiva's yes | #61 `15acbc1` | — |
| PUBLIC (UI-2) | Public site redesign: Landing, CountryGuide, ServiceDetail, PublicUniversities, PublicChat, Travel, PublicInfo, PublicDelete, NotFound | Kickoff sent 21 Dec | `feat/public-redesign` from `3bf9db7` | — |
| OPS-B | Restore rehearsal, rollback runbook, env checks, npm audit, source-map alignment | Not started (parts pulled into launch night) | — | — |
| JOURNEY-9 | Release candidate, UAT script, cleanup script | Not started | — | — |

## 6. Pending — by owner

**Codex (Main/server):** LAUNCH-A load fix (pool wait vs query cost, k6 at max_connections=100) → (numbers from FlyMasters-Redesign-Defects.md) D16 request approval satisfies checklist · D15 AI routes doc/process questions to FAQ · D12 WhatsApp password reset and D13 email verification behind flags, off until client confirms · catalogue programmes/fees/intakes on the University page when no info is published · student API refuses deleting an approved document · new-number verification (flag, off) · status updates save intake_term.
**Merge order:** LAUNCH-A → #61 DOCS-V2 → UI-1 → UI-2 (UI-2 branch contains UI-1 commits). Codex's D16 (`2ce7eda`) does not fix items reviewed before checklist activation; #61 does.
**Next server prompt:** D10 new-number flow (WhatsApp code to the new number, old number kept until verified).
**Codex (UI-1):** D1 → D2 (push together) → D3 → P2 list.
**Codex (UI-2):** create `feat/public-redesign` from `3bf9db7`; full rebuild keeping all content (every home section, claims listed for client confirmation, real contacts in footer, plain hero); Lighthouse mobile before/after; 360 px checks; no edits to student.css, App.tsx routes or package.json; rebase on main after UI-1 merges.

<a id="admin-branch-bridge"></a>**LAUNCH-A Admin bridge (decided 21 Dec).** Code default stays branch-scoped. Each step needs Shiva's yes:
1. Claude re-reviews LAUNCH-A green (own npm ci, suite, builds, k6).
2. Shiva sets `ADMIN_ALL_BRANCHES=true` on the Railway app service.
3. Merge LAUNCH-A by exact SHA; Railway deploys; Claude checks every Admin still sees all branches.
4. Super Admin → Users → Admin branch coverage: give every Admin their branches until missing = 0; Rajesh confirms the list.
5. Shiva removes `ADMIN_ALL_BRANCHES`; restart; Claude verifies each Admin sees only their branches and Super Admin sees all.
6. Must be done before the 24 Dec go/no-go (branch isolation is a launch gate).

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

| Date | Decision | Why | By |
|---|---|---|---|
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
| 21 Dec | Admin stays branch-scoped in code. `ADMIN_ALL_BRANCHES=true` only as a temporary Railway bridge around the LAUNCH-A merge, removed after coverage is assigned ([sequence](#admin-branch-bridge)) | J7 isolation is a Release 1 requirement; the bridge stops Admins losing access at deploy | Shiva |
| 21 Dec | Three Codex lanes: UI-1 `feat/student-redesign`, UI-2 `feat/public-redesign` (from `3bf9db7`), Main/server `fix/student-atomic-intake`. Claude Delivery Lead reviews all three | Parallel work without file conflicts | Shiva |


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
| 21 Dec | Database 76% full | Raw import files + base64 documents in Postgres | DB report + purge preview built; resize/purge decision pending |
| 21 Dec | LAUNCH-A k6 went from green (d078e2c, 100 DB connections, p95 52–228 ms) to failing (c1abdde, 20-slot local DB, 10+5 pools, p95 5–18.5 s) | Test environment changed along with the pool sizes; pool waiting vs query cost not separated | Claude rerun at 100 connections: 0 errors, ≤5 of 15 pool connections active, host CPU-bound (2 cores, load 3.9, 1.5 GB served in 5 min). Errors = setup; remaining latency = heavy Admin/Branch/leads responses. Production max_connections to confirm |
| 21 Dec | REDESIGN-2 crashes all student routes when Google Fonts can't load | @import in a lazily loaded CSS chunk makes Vite's preload reject | D1: self-host with @fontsource + blocked-fonts Playwright test |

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

## 12. Where things are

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
