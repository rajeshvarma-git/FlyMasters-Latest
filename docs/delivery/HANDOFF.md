# FlyMasters — Handoff for a new Codex / AI session

**19 December 2026 · Tabs and student mobile follow-up.** [T1–T2 and M1–M7](evidence.md#tabs-and-mobile) on development. Staff logins are independent per tab. Android retest, authenticated browser verification and client sign-off remain pending.


**19 December 2026 · AUTH A1–A13 on development.** [Identity and access evidence](evidence.md#auth-validation) covers registration, contact ownership, sign-in limits and staff name visibility. Production verification and client acceptance remain pending. Production baseline is PR #48 at cb4cb21. Keep AUTH off main pending review.


Read this first, then `AGENTS.md`, then `docs/delivery/README.md`.
Historical baseline below was recorded 18 Dec 2026. See the AUTH note above for the current candidate.

## Repo, branches, deploy
- Repo: `rajeshvarma-git/FlyMasters-Latest`.
- Work branch: `fix/student-atomic-intake`. Always `git pull` first. Push only here.
- `main` auto-deploys to Railway (`flymasters-latest-production.up.railway.app`).
  This is pre-launch staging: no real students or real data yet. Test data is allowed.
- Never merge to `main` or deploy yourself. Claude (planner/reviewer) reviews the diff,
  runs the full PostgreSQL suite, merges and verifies the deploy.

## Who does what
- Shiva (owner): decides, talks to the client, does manual QA with the QA sheet.
- Claude: plans batches, writes briefs, reviews diffs, merges, runs browser QA.
- Codex: builds one batch at a time from the brief, tests, updates docs, reports.

## How every batch runs
1. Brief arrives (scope, files to reuse, out-of-scope list, tests, docs, report format).
2. Fix only what the brief lists. Anything else: evidence.md "Found during Rx — not fixed".
3. Full PostgreSQL suite + typecheck + build must pass. Report counts.
4. Docs light: evidence.md section, requirements.md lines, both checklists, and the
   status table in admin-features-guide.md (rule in AGENTS.md).
5. Report per item. Never mark an acceptance test (T01–T14) accepted: say
   "ready for visible browser check". Stop after the batch.

## Where things stand
| Batch | Status |
|---|---|
| Earlier work: signup, WhatsApp OTP, advisor onboarding, profile sync, matching, preferences, conversion, caller/counselor handoff, branch controls | Built, on main |
| R1 Documents (S19, S20) | Merged #39, live. T09 browser check partly done |
| R2 Applications (S18) + client decisions Q1–Q19 | Merged #40, live. T08 browser check pending |
| D1 Admin features guide | On main with this merge |
| **R3 — partial** | Development 9b48421 covers items 3, 1, 2 and 4. Check [evidence](evidence.md) for remaining rollout and acceptance checks.  Brief: `docs/delivery/next-batch-R3.md` (18 browser-QA issues + planned R3 + D1 gaps) |
| R4 Release candidate | Backlog in requirements.md |

## Key references
- Client decisions Q1–Q19: `docs/delivery/requirements.md`.
- Admin features, document sources, permissions, status tracker: `docs/delivery/admin-features-guide.md`.
- Roles and lead-to-student flow: `docs/ROLES-AND-FLOWS.md`, `docs/delivery/client-guide.md`.
- Evidence and history: `docs/delivery/evidence.md`, `docs/delivery/history.md`.
- QA accounts (no passwords in git): `docs/delivery/qa-account-register.md`.

## Rules that do not change
- Release 1 scope only. HR, Finance, Associates, visa, student WhatsApp updates = Phase 2.
- Do not change `ADMIN_SCOPE_ENFORCED` or other production settings.
- No secrets in git. No real messages to real people.
