# FlyMasters student journey

Blue shows the plan. Green ticks cover only the named implementation. Amber means partial work. Grey means review pending. No tick grants release approval.

```mermaid
flowchart TD
  A0["01 · Entry and signup"]:::plan --> B0["✓ Chat entry"]:::done
  B0 --> A1
  A1["02 · WhatsApp"]:::plan --> B1["✓ Verify once"]:::done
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
  A7["08 · Assignment"]:::plan --> B7["Queues split · QA open"]:::partial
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

## Next development action · 10

Trace UK checklist publication from Super Admin through counselor activation to student upload. Confirm that another country and branch remain isolated.

## Staging checks · 08–09

On staging, reorder three universities and refresh staff views. Verify the accepted shortlist shows the same choices and confirm ADMIN_SCOPE_ENFORCED is enabled for branch-limited Admin accounts. Test Open, Dismiss and Snooze across two browser sessions, including a failed save and refresh. Check inbox badges against actual unread rows. Use two branches and a counselor who also calls. Convert once, assign manually and reload both portals. Confirm only the assigned counselor has access and no resolved alert reappears. Accept a shortlist, double-click Start and confirm a single application and history event. Check withdrawal, submission and reassignment across all three portals.

## Staging checks · 05–07

Test a BTech graduate requesting a master's in Computer Science on staging. Confirm the chat and dashboard show the same active matches ahead of country-only options. Change the intended degree and check again. Confirm the completed degree stays unchanged. Then add three universities, reorder, reload and verify the same order on Shortlists. No application or staff alert should exist before a separate explicit request. Convert as the assigned caller, refresh both portals and verify one history event, one admin alert and no automatic counselor.

| Stage | Control | Evidence and remaining checks |
|---|---|---|
|01|S01 S03 S13|0cd5e31 and studentChatVerification tests. Verify social entry and referral attribution through admin.|
|02|S02 S12|studentIdentity and studentChatVerification tests. Check real international OTP, retries and returning sessions.|
|03|S04–06|studentIntake tests. Verify summary edits and no false resume on mobile.|
|04|S07–11|a9c4684 and studentAtomic tests. Check historic records and concurrent writes against staging.|
|05|S14|studentMatches tests and isolated PGlite query passed for active MSc, inactive, wrong degree and near-match subject. Switching Masters to Bachelors returned MSc then BTech in an isolated database. Staging, eligibility, budget and intake remain unverified.|
|06|S15|StudentUniversities Add saves a favorite. studentRanking tests and isolated PGlite confirmed rank persistence, isolation and stale rejection. Read-only rankings connected to Admin lead/student details, caller and counselor views and accepted shortlist. staffPreferences.db verifies ordering, scoped access, conversion handoff and no application creation. Component checks covered late responses and on-demand loading. Staging pending.|
|07|S17|Both caller screens and core.mjs use shared conversion checks. studentConversion tests cover stale owner, branch, required fields and retries. Isolated PGlite confirmed rollback and international phone preservation. Verify staff history, alerts and cross-branch handoff on staging.|
|08|S16|Leadalerts separates the two queues. scopeGuards covers converted-student rejection in PATCH and bulk, plus branch isolation with simulated data. Scheduled unassigned digests removed. Verify live dual roles, concurrent saves and persistent alert dismissal.|
|09|S18|applicationWrites.db verifies current counselor and branch, consent, retries, rollback, course and intake separation, mirrored summaries and stale writes. Admin Applications already renders the counselor name. Live transitions, legacy links and notification delivery still need acceptance.|
|10|S19–20|documentTargeting tests cover degree. Check published country list through upload and review.|
|11|S18 S21–26|Admin, Telecaller and Counselor badges count inbox rows separately from pop-ups. React component checks reproduced and verified retry for failed Open, Dismiss and Snooze. alertLifecycle.db covers ownership, expiry, conversion and later assignment. Earlier converted records were not backfilled. Cross-device QA, submission history, shared chat, privacy, performance and mobile remain open.|
|12|S27–28|Latest PostgreSQL 16 run passed 916 with zero failures or skips, including alertLifecycle.db and staffPreferences.db. Typecheck and build passed with bundle warning. Earlier PostgreSQL 16 local comparison on 13 Dec 2026 — main cfd1a3a passed 886, branch 774d23e passed 913, both zero failures and skips. Eight additional local assertions covered course matching, rank isolation, stale order, caller changes, conversion and retry. Typecheck and build passed with bundle warning. An exploratory PG19 run hit concurrent pgcrypto creation. Staging, browser, WhatsApp and owner approval pending.|

[Architecture baseline](student-architecture-baseline.md) · Development branch fix/student-atomic-intake supersedes the historical branch reference for this review. Keep main unchanged until acceptance.
