> **Closed on 26 Dec 2026.** Kept for history. Current: [tracker](MASTER-TRACKER.md) · [issues](ISSUES.md) · [test log](TEST-LOG.md) · [architecture](../ARCHITECTURE.md).

# FlyMasters — Handoff for a new Codex / AI session

**Admin rollout · LAUNCH-A.** Admin access defaults to assigned branches. Super Admin stays global. Before deploying to an environment with global Admin access, set `ADMIN_ALL_BRANCHES=true` on the application service to preserve that access temporarily. Leave it off in already scoped environments. In Super Admin → Users → Admin branch coverage, review every account, assign explicit memberships and confirm zero missing with the owner. After approval remove the override, restart and verify both branches. An unassigned scoped Admin can lose access. The former enforcement setting has no effect.


**19 December 2026 · Tabs and student mobile follow-up.** [T1–T2 and M1–M7](evidence.md#tabs-and-mobile) on development. Staff logins are independent per tab. Android retest, authenticated browser verification and client sign-off remain pending.


**19 December 2026 · AUTH A1–A13 on development.** [Identity and access evidence](evidence.md#auth-validation) covers registration, contact ownership, sign-in limits and staff name visibility. Production verification and client acceptance remain pending. Production baseline is PR #48 at cb4cb21. Keep AUTH off main pending review.


Read `docs/delivery/MASTER-TRACKER.md` first, then this file, then `AGENTS.md`, then `docs/delivery/README.md` (changelog).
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
See **[MASTER-TRACKER.md](MASTER-TRACKER.md)**: snapshot, launch plan, batch tracker, pending by owner, decisions and deviations. Do not keep a second status table here.

## Key references
- Client decisions Q1–Q19: `docs/delivery/requirements.md`.
- Admin features, document sources, permissions, status tracker: `docs/delivery/admin-features-guide.md`.
- Roles and lead-to-student flow: `docs/ROLES-AND-FLOWS.md`, `docs/delivery/client-guide.md`.
- Evidence and history: `docs/delivery/evidence.md`, `docs/delivery/history.md`.
- QA accounts (no passwords in git): `docs/delivery/qa-account-register.md`.

## Rules that do not change
- Release 1 scope only. HR, Finance, Associates, visa, student WhatsApp updates = Phase 2.
- Do not change `ADMIN_ALL_BRANCHES` or other production settings.
- No secrets in git. No real messages to real people.
