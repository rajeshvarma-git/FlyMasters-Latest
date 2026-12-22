# Initial Release Baseline

Task S1-M1.1-01. Facts below were read from the public GitHub history of
`rajeshvarma-git/FlyMasters-Latest` on 2026-11-04. Anything that needs the developer's machine, CI
or staging is marked **UNVERIFIED** with the check that settles it.

## Current state (updated 2026-11-05, after the merge)

Base for this update: `main` at `e03afb9` (GitHub merge of PR #2, `release/initial-mvp` at `60cd9f9`).

### What `main` contains now
- All ACCESS work (01, 02, 03A, 03B) **and** ACCESS-03C-1 (delegation grants, migration `008`). Nothing issues delegation grants yet, so it is dormant.
- Referral tracking (`feat/referral-tracking`) and the telecaller portal (`feat/telecaller-portal`), merged into the release.
- Record deletion (`POST /api/admin/delete/:kind/:id`) is **Super Admin only**: the telecaller branch's Admin delete allowance was reverted (`cdc810c`).
- Telecaller HR follows the single `HR_ENABLED` switch and is off unless it is on (`60cd9f9`). `TELECALLER_HR_ENABLED=true` or `false` overrides it for telecallers only.
- Dependencies: non-breaking `npm audit fix`; `serve` is a devDependency.
- Staff remove and transfer (`/api/{telecallers,counselors}/:id/{remove,transfer}`): Admin and Super Admin (S1-M1.1 step 4c), resolved in favour of the release rule when the telecaller branch was merged.

### Migrations
- Required: `001` to `009` (`server/migrations/`). `008` adds the delegation-grants table; `009` widens the HR id columns to TEXT.
- `008` was edited after its first commit. The runner tracks by file name, so a database that applied the old `008` is not re-migrated; any change to grants later needs a new migration (`010` or later).
- A deployed test environment booted from `main` on 2026-11-04 and logged `Database schema up to date`.

### Changes on this branch (`fix/s1-m1-onboarding-acceptance`, on top of `main` at `e03afb9`)
1. Counselor creation (`POST /api/users`): when a write fails after the login is saved, the cleanup now also removes the `counselor_users` row the request created, and restores a `counselor_users` row that already existed for that email (the request used to overwrite it). Pre-existing records are preserved.
2. Telecaller queue (`GET /api/telecaller/state`): a lead is in the queue only when it is assigned to the telecaller **and** sits in a branch they currently belong to. The queue used to load all leads and filter by assignment alone, so a stale or wrong assignment could show a lead from another branch. A lead with no branch stays out of every branch-scoped queue until an admin assigns one.
3. Telecaller access by direct id (S1-M1.2): one rule for every route that takes a lead, chat or WhatsApp thread id: the lead is assigned to the caller **now** and sits in a branch they belong to **now** (`ownedLead` and `ownedStudentLead` take the caller's `req.scope` and reuse `checkLeadInScope`; the scope argument is required so a new route cannot omit it). Covered: contact, patch, convert, WhatsApp send by lead id, open chat, send chat message, mark chat read, the counselor "convert as telecaller" route, and the shared `/api/whatsapp/*` list, messages, send and read routes for telecallers (`managerSeesConversation` leaves telecallers to assignment alone, so they now also go through `telecallerOwnsThread`). The chat and WhatsApp-thread lists in `GET /api/telecaller/state` and `GET /api/telecaller/whatsapp` follow the same rule. Every check runs before any write, notification or outbound message. Behaviour changes to know about: a WhatsApp thread whose lead cannot be found is refused, not guessed; a telecaller with no branch cannot add a lead (it would have no branch and be invisible to everyone, including them).

### Verification actually run (2026-11-05, local, Linux, Node 22)
| Check | Result |
|---|---|
| `npm run typecheck` | passed |
| `npm run build` | passed |
| `main` at `e03afb9`, full suite against a real PostgreSQL 17.5 | 622 tests, 622 passed, 0 failed, 0 skipped (first run of the 58 database tests) |
| This branch, full suite against PostgreSQL 17.5 | 660 tests, 660 passed, 0 failed, 0 skipped |
| This branch, no database (default `npm test`) | 568 passed, 0 failed, 92 skipped (the database tests) |
| New tests without the telecaller access fix | 16 failed (contact, patch, convert and WhatsApp on a stale cross-branch or no-branch lead; chats after reassignment or a branch move; branch change by direct id; lead creation without a branch; four WhatsApp thread cases), so they detect the defect |
| New tests without the earlier counselor and queue fixes (`ffbe1c5`) | 6 failed |

The database was a throwaway PostgreSQL 17.5 on one machine. CI is configured for `postgres:16`, so a green CI run is still the independent check.

## Step 3 ruling: test executability closed on local evidence, CI gap recorded (2026-11-06)

Step 3 of the plan asks for "isolated staging and executable CI/database tests". Those are two
deliverables and they are in different states, so they are recorded separately rather than closed together.

### Closed: the database tests are executable and have been executed

The 125 opt-in database tests were the real risk in this deliverable, because for weeks nothing had ever
run them. They now run, and they pass, on two machines and two PostgreSQL major versions:

| Run | Database | Result |
|---|---|---|
| `main` at `e03afb9`, another machine | PostgreSQL 17.5 | 622 tests, 622 passed, 0 failed, 0 skipped |
| `fix/s1-m1-onboarding-acceptance` at `caccd4f`, another machine | PostgreSQL 17.5 | 660 tests, 660 passed, 0 failed, 0 skipped |
| `main` at `1b22c70`, this machine | PostgreSQL **16.15** | 660 tests, 660 passed, 0 failed, 0 skipped |
| `main` at `b574b7c` content, this machine | PostgreSQL **16.15** | 693 tests, 693 passed, 0 failed, 0 skipped |

16.15 is the major version the CI workflow is configured for (`postgres:16`), so the suite is green on
both the version CI would use and the version the other machine had. `npm run typecheck` and
`npm run build` pass on the same commits. **Decision (owner, 2026-11-06): Step 3's test-executability
half is closed on this evidence** rather than waiting on GitHub.

### The gap this leaves, stated plainly

**No CI run has ever executed a single step of this workflow.** Runs `#73` and `#74` (`cdc810c`) failed
in 2 to 3 seconds with "The job was not started because your account is locked due to a billing issue",
and no run has been created at all for `14484eb`, `a8716cd`, `b574b7c` or `1273502`: the run count has
been stuck at 74 since 2026-11-04, so Actions is switched off for the repository on top of the account
lock. A billing lock produces failing runs; it does not suppress them.

This repository is public, and GitHub Actions on standard GitHub-hosted runners is free for public
repositories, so this is not a minutes overage on this repository: it is an account-level payment
failure that suspends Actions across the account. Clearing it needs the account's billing page and the
repository's Actions settings, in that order.

So the evidence above is from two developer machines, not from an independent, reproducible environment.
Nobody has verified that the workflow file itself works, including the `postgres:16` service block added
for these tests. `workflow_dispatch` was added to the workflow (`1273502`) so a run can be started from
the Actions tab the moment Actions is re-enabled; that run is still the check that closes this gap
properly, and it should be recorded here when it happens.

### Still open: isolated staging

The other half of Step 3 — an isolated staging environment on the release code with its own database —
does **not** exist. It is not closed by the evidence above, and it is a prerequisite for Step 5
(demonstrate onboarding), so it is tracked there. A further blocker for a clean staging database is
recorded below: nothing in the code or the migrations creates the first Super Admin.

### Not verified (blocked or out of scope here)
- **CI:** see the Step 3 ruling above. No CI run has executed a step; the account is billing-locked and Actions is disabled for the repository. Nothing about the code is proven by CI.
- **First Super Admin on a clean database: solved.** `scripts/bootstrap-super-admin.mjs` creates one (see below). Check any database with `SELECT user_id FROM user_roles WHERE role = 'super_admin';` and run the script only if it returns no rows.

## First Super Admin bootstrap (2026-11-06)

No code path or migration created the first Super Admin: every account-creating route needs a signed-in
Super Admin or Admin, so a brand-new database had nobody who could create an Admin and Step 5 could not
start on it. `scripts/bootstrap-super-admin.mjs` plus `server/lib/bootstrapSuperAdmin.mjs` close that.

    $env:BOOTSTRAP_PASSWORD = "<at least 12 characters>"
    node scripts/bootstrap-super-admin.mjs --email boss@example.com --name "First Boss"

It reads `DATABASE_URL` the way the server does, so it acts on whichever database that names.

Deliberately narrow, so it cannot become a back door:
- It refuses when the database already has a Super Admin (`--allow-additional` overrides).
- It refuses to promote an account that already exists, so it can never escalate an ordinary account;
  role changes belong in the admin screens, where they are audited.
- The password comes from `BOOTSTRAP_PASSWORD`, never an argument, so it stays out of shell history and
  the process list. Minimum 12 characters.
- It writes through `createAccount`, the canonical account writer, so login, role and memberships are
  one transaction exactly as the admin screens do it, and it adds the profile row the portal needs.
- The Super Admin is created with no branch, because the role is global and pinning it to one branch
  would quietly limit what the account can see.
- It records `super_admin.bootstrap` in `audit_log`, without the password.

`hashPassword` and `verifyPassword` moved from `server/routes/core.mjs` to `server/lib/password.mjs`
unchanged, so the bootstrap writes passwords through the same implementation the sign-in route verifies
them with rather than a second copy that could drift. The existing sign-in tests cover the move.

Verification: 6 new real-PostgreSQL tests, including signing the new account in through the
application's own `POST /api/auth/signin` and reading the role back from `GET /api/me`; refusal when a
Super Admin exists; refusal to promote an existing email; refusal of a short password and a malformed
address with nothing written; and the no-branch assertion. The script itself was also run end to end
against a fresh database: it created the account, refused the second run, and refused a short password.
Full suite 699 tests, 699 passed, 0 failed on PostgreSQL 16.15; typecheck and build clean.

Note for staging configuration: `ensureAdminUser()` in `core.mjs` seeds `admin@local.test` with the
password `admin123`, and is skipped when `IS_PRODUCTION` is true (`NODE_ENV=production` **or** any
Railway environment). On Railway it therefore never runs. Anywhere else, set `NODE_ENV=production` or
that account exists with a known password.
- **Staging acceptance:** Super Admin creates Admin; Admin creates Telecaller and Counselor in their branch; each logs in to the correct portal; unauthorized creation and cross-branch access fail; disabled employees lose access. **Blocked**: it needs a signed-in session on the deployed environment.
- **Deployed commit:** the hosting dashboard shows a deployment id, not the git SHA served. Confirm it matches `e03afb9`.
- **Configuration:** `ADMIN_ALL_BRANCHES=false`, `IDENTITY_STRICT`, public staff sign-up closed, `HR_ENABLED` off: values on the deployed environment are not recorded here and are **UNVERIFIED**.
- **Test data warnings** logged at startup of the deployed environment: some accounts with no role row (treated as students) and some leads with no branch (invisible to branch-scoped staff). Assign roles and branches from the admin screens.

### Changes on branch `fix/s1-m1-2-counselor-conversation-scope` (on top of `main` at `1b22c70`)

Stream 1, Milestone 1.2. Closes the first known open defect below: counselor conversation, message, WhatsApp
and attachment access used assignment alone, with no branch check. One rule now, the same one the telecaller
routes already follow: the student's lead must be assigned to the counselor **now** and sit in a branch they
belong to **now**.

- `myAssignedLeads(counselorId, scope)` takes the caller's scope and passes it to `jsonTable("student_leads", { scope })`,
  filtering the legacy SQL `student_leads` rows by `branch_id` as well. A lead with no branch stays out of every
  branch-limited view. Called without a scope it behaves exactly as before, so no other call site changed meaning.
- `counselorOwnsStudent(counselorId, studentRef, scope)` **requires** the scope (it throws when it is omitted,
  as `leadInCallerScope` does for telecallers), so a new counselor route cannot quietly fall back to assignment alone.
- New `counselorOwnsConversation()` applies the same rule to a chat thread by its id.
- Routes covered: `POST /api/counselor/conversations`, `POST /api/counselor/messages`,
  `PATCH /api/counselor/messages/:id` (own message is no longer enough), `POST /api/counselor/conversations/:id/read`
  (checked before any write), `GET /api/counselor/state` (thread and message lists), `GET /api/counselor/documents/:id/file`
  and `PATCH /api/counselor/documents/:id` (attachments), plus document targeting in `documentSetup.mjs`.
- WhatsApp: new `counselorOwnsThread()` in `core.mjs`, mirroring `telecallerOwnsThread`, on the list, messages,
  send and read routes. `staffCanViewConversation` still checks assignment; this adds the branch half. A thread
  whose lead cannot be found is refused rather than guessed.
- Admin and Super Admin access is unchanged: an all-branches scope short-circuits every check, and a test asserts
  a Super Admin still reads a thread in any branch.
- Consequence worth knowing: because the counselor's lead list comes from the same helper, it is now branch-scoped
  too. That is the counselor counterpart of the telecaller queue fix in `ffbe1c5`.

### Verification actually run (2026-11-05, Linux, Node 22) — automated checks only

This section records **automated verification**. It is not release acceptance; see "Release acceptance" below.
### Changes on branch `fix/s1-m1-2-delete-audit-atomic` (on top of `main` at `1b22c70`)

Stream 1, Milestone 1.2. Closes the recorded defect "permanent deletion commits before its audit entry is
written". Nothing in a delete is soft-deleted, so `audit_log` holds the only copy of what was removed, and
`deletion.mjs` says so in its own design note. The audit row was nevertheless written after `COMMIT` by
`audit()`, which logs and swallows every failure, so a lost audit write left a permanent, unrecoverable
delete and a 200 response.

- New `auditOn(db, req, ...)` in `auth.mjs` writes the audit row on a caller-supplied client and lets a
  failure through. `audit()` is now a thin best-effort wrapper around it (log and swallow), unchanged for
  the ~90 other call sites where the action has already happened and a lost audit row must not fail the request.
- `runDelete(pool, kind, id, { actorId, writeAudit })` calls `writeAudit(db, result)` with the transaction
  client after the rows are gone and **before** `COMMIT`. Throwing rolls the whole delete back.
- `POST /api/admin/delete/:kind/:id` passes `writeAudit`, so the snapshot, the removed counts and the reason
  commit with the delete or not at all. A failed audit write now answers 500 ("Nothing was changed") and the
  record is still there to delete again.

### Verification actually run (2026-11-06, Linux, Node 22) — automated checks only

Automated verification, not release acceptance.

| Check | Result |
|---|---|
| `npm run typecheck` | passed |
| `npm run build` | passed |
| This branch, full suite against a real PostgreSQL **16.15** | 679 tests, 679 passed, 0 failed, 0 skipped |
| This branch, no database (default `npm test`) | 679 tests, 568 passed, 0 failed, 111 skipped |
| `main` at `1b22c70`, full suite against PostgreSQL 16.15 (independent re-run of the figures recorded above) | 660 tests, 660 passed, 0 failed, 0 skipped |
| The 19 new tests **without** the fix | 10 failed (chat open and message send on a cross-branch or unbranched lead; the state thread and message list; an attachment after the lead moved branch; branch change; WhatsApp history, list, send and read by direct id), so they detect the defect |

Both the `main` figures and this branch's were produced on PostgreSQL 16.15, the major version CI is configured for;
the earlier `main` run was on 17.5, so the suite is now green on both. This is a second machine, not CI.

### Release acceptance (separate from the automated checks above)

**Still pending.** No commit is accepted for release until the deployed walkthrough passes. Outstanding:
Super Admin creates Admin; Admin creates Telecaller and Counselor in their branch; each signs in to the correct
portal; unauthorized creation and cross-branch access fail; disabled employees lose access. Also pending: the SHA
actually served by the deployed environment, and its values for `ADMIN_ALL_BRANCHES`, `IDENTITY_STRICT` and `HR_ENABLED`.
| This branch, full suite against a real PostgreSQL **16.15** | 666 tests, 666 passed, 0 failed, 0 skipped |
| This branch, no database (default `npm test`) | 666 tests, 568 passed, 0 failed, 98 skipped |
| The 6 new tests **without** the fix | 4 failed (a blocked audit write left the lead deleted and reported success; the retry case; and both `runDelete` contract cases), so they detect the defect |

### Referral attribution and recovery (on top of `main` at `a8716cd`)

Stream 1, Milestone 1.2. Closes the recorded defect "referral attachment errors are logged after signup
commits, so attribution can be lost". A referral decides whether a partner is paid.

Sign-up attributes the code after the account commits, and that ordering is deliberate: a bad or expired
code must never block a sign-up. The gap was what happened when attribution failed for an infrastructure
reason instead of a bad code — the code existed only in the request, so the referral was gone for good
with nothing but a log line.

- The sign-up transaction now stores the submitted code on the lead as `referral_code_submitted`, so the
  code is durable before anything can fail. Sign-up behaviour is unchanged: a bad code still does not block it.
- `attachReferral` writes the attribution and its `referral_events` row in ONE transaction, and clears the
  marker as it captures. An attribution with no event row would be a claim with no trail; an event row with
  no attribution would be a trail to nothing. A failed event write now rolls the attribution back and throws.
- The attribution UPDATE requires `referred_by_partner_id IS NULL` and checks `rowCount`, so two attempts at
  once cannot both believe they won; the loser is reported as `rejected_duplicate` instead of silently
  overwriting. (Concurrency is argued from the SQL, not covered by a test.)
- New `recoverPendingReferrals({ limit })` walks leads that still carry a marker and have no referral, and
  tries again with `source: "recovery"`. It skips any lead that already has a referral, so it never
  overwrites an attribution a person made by hand, and it is safe to re-run. A lead whose retry throws keeps
  its marker for the next run.
- New `POST /api/referrals/recover` (Super Admin only, audited as `referral.recover`) runs it. Super Admin
  because recovery moves leads between branches and decides who is paid.

### Verification actually run (2026-11-06, Linux, Node 22) — automated checks only

Automated verification, not release acceptance.

| Check | Result |
|---|---|
| `npm run typecheck` | passed |
| `npm run build` | passed |
| Full suite against a real PostgreSQL **16.15** | 693 tests, 693 passed, 0 failed, 0 skipped |
| No database (default `npm test`) | 693 tests, 568 passed, 0 failed, 125 skipped |
| The 8 new tests **without** the fix | 5 failed (the code was not kept; recovery did not exist; and a captured attribution stood with no event row), so they detect the defect |

## Executable acceptance, and a defect it found (2026-11-06)

`scripts/acceptance-onboarding.mjs` is the Step 5 acceptance criteria as a runnable script against a
deployed environment. It creates two branches and four accounts, exercises the chain, and deletes the
accounts it made.

    $env:ACCEPTANCE_URL = "https://<staging-host>"
    $env:SUPER_EMAIL = "boss@example.com"; $env:SUPER_PASSWORD = "..."
    node scripts/acceptance-onboarding.mjs --allow-writes

It writes data, so it refuses to start without `--allow-writes`. `--keep` leaves what it created in
place. Everything it makes is named with the run timestamp. Exit code 0 means every check passed.

### First run: 34 passed, 2 failed (local instance, 2026-11-06)

Run against the application started locally on PostgreSQL 16.15 with a Super Admin created by
`scripts/bootstrap-super-admin.mjs`. Not a deployed environment, and `NODE_ENV` was not `production`
(the production boot guard refuses a localhost database), so the deployed run is still required.

Passed: health; no token, forged token and wrong password refused; public counselor sign-up closed; HR
off; Super Admin sign-in and role; branch creation; **Super Admin creates an Admin scoped to one
branch; that Admin signs in with that branch only; that Admin creates a Telecaller and a Counselor in
it; both sign in and resolve to their own role**; an Admin cannot create an Admin, Super Admin or
Branch Head; an Admin cannot create staff in a branch they do not hold; duplicate email refused; a
Telecaller and a Counselor cannot create accounts; a second Admin in another branch cannot remove or
change the role of the first branch's staff; an Admin cannot delete an account.

### DEFECT (now fixed, see below): removing a staff member did not revoke their access

Both failures are the same defect, and it is not a script bug:

- `POST /api/counselors/:id/remove` returns `{ ok: true }`, and the removed Counselor then signs in
  successfully and is issued a token with role `counselor` and their branch intact.
- `POST /api/telecallers/:id/remove` behaves the same way.

Mechanism, read from the database after a removal: `auth_users` has **no** `is_active` column. The
`is_active` that `resolveAccountIdentity` honours (`ACCOUNT_DISABLED`, 403) is `user_roles.is_active`,
and a removal leaves that row untouched — role `counselor`, `is_active = true`, branch still set. The
removal path unassigns leads and marks some JSON records inactive, and `deactivateCounselor` calls
`jsonDelete` on what it believes is a role record, but roles are read from SQL (`readUserRoles()` is
special-cased in `db.mjs`), so that delete removes nothing that governs sign-in.

Effect: an employee removed from the company keeps a working login, their role and their branch scope
until someone deletes the account outright. This breaks the frozen Step 5 criterion "disabled employees
lose access", and no route anywhere in the codebase sets `user_roles.is_active = false`, so there is no
way to suspend an account at all today.

### FIXED, with suspend and restore (owner decision: disable the login, keep the record)

- Removing a Counselor or a Telecaller now sets `user_roles.is_active = false` as part of the removal,
  so sign-in answers 403 `ACCOUNT_DISABLED` and every later request is refused. The account, its
  history and its audit trail stay.
- New `POST /api/users/:id/suspend` and `POST /api/users/:id/restore`: Admin and Super Admin, inside
  their own branches (rule 6, the same class of action as removing or transferring staff). Restore also
  undoes a removal. Both are audited as `staff.suspend` / `staff.restore` with an optional reason.
- Refusals: you cannot suspend yourself, a Super Admin account cannot be suspended through this path,
  an unknown account answers 404, and an Admin cannot reach staff outside their branches.
- `routeAccessMatrix.mjs` names the two new actions, so the launch-contract drift guard covers them.

Verification: 9 new real-PostgreSQL tests, including removal-then-sign-in for both roles, the
suspend/restore round trip with its audit rows, branch scope, the self and Super Admin refusals, and a
guard-level check that only Admin and Super Admin reach the routes. The acceptance runner was then
re-run against a local instance: **36 passed, 0 failed**, the two previously failing checks among them.
Full suite 708 tests, 708 passed on PostgreSQL 16.15; typecheck and build clean.

## Accountant included in Team Status (2026-11-09)

Recorded defect, now closed. `TEAM_ROLES` listed Counselor, Telecaller, Branch Head and Admin, and a
test asserted Accountants were excluded, so an Accountant appeared on no team screen at all.

Accountant is an ordinary branch-scoped employee: it is in `SCOPED_ROLES` (it cannot work without a
branch) and in `ORDINARY_STAFF` (an Admin may create one), and its portal home is `/admin/finance`.
So it belongs in Team Status beside the rest. Super Admin and Student remain excluded, for the reasons
now written next to the list: the first is global rather than branch staff, the second is not an employee.

Accountants have no detail screen of their own, so their row has no "Open full profile" link; the
client already guarded that link, so nothing else changed. Server, screen and the role tab were updated
together, and the three team-status tests that encoded the old exclusion were updated to require the
Accountant instead.

## Independent verification of the database suite (2026-11-09)

The owner ran the full suite against their own PostgreSQL, on the tree now on `main`:
**708 tests, 708 passed, 0 failed, 0 skipped**. That reproduces the figures recorded above on a third
machine and a third database, independent of the two developer machines that produced them. A run
without `TEST_DATABASE_URL` reports 568 passed and 140 skipped; those 140 are the opt-in database tests,
not failures.

## Acceptance widened, and a validation gap it found (2026-11-09)

`scripts/acceptance-onboarding.mjs` now also covers the parts of the M1.2 acceptance list that HTTP can
reach, and reports **52 passed, 0 failed** against a local instance.

Added:
- **Invalid submissions:** a malformed email, a branch-scoped role with no branch, and a missing password.
- **Password reset:** an Admin resets a staff password in their own branch, the old password then fails
  and the new one works. (`PUT /api/users/:id/password` already rewrites the counselor-portal password
  too, so the two stores do not diverge.)
- **Existing sessions, which was the open question.** A token lasts days, so what matters is whether a
  request made with an already-issued token is still honoured after the account changes. Verified: the
  same token is refused as soon as the account is suspended, works again after restore, and reports the
  NEW role after a role change — because `session` re-reads role and branches from SQL on every request.

### DEFECT found and fixed: staff creation accepted any string as an email

`POST /api/users` accepted `not-an-email`, created a working account, and that account signed in. There
was no email validation on any creation path.

Effect: an account nobody can be reached at cannot have its password reset or be notified, and duplicate
detection keys on email, so a typo quietly creates a second parallel account for the same person. The
Super Admin bootstrap validated the address while the main route did not.

Fixed in `createAccount`, the one writer every creation path goes through, so the admin screens, both
sign-up routes and the bootstrap now share the rule. Pragmatic rather than RFC-exact: a local part, an
@, and a domain with a dot, none containing spaces. Covered by `tests/accountWrites.test.mjs`.

### Still not covered by the runner (covered by the database suite instead)

Lead reassignment between counselors, student-portal isolation, and the counselor and telecaller
cross-branch rules are exercised by the opt-in PostgreSQL tests
(`counselorConversationScope.db.test.mjs`, `telecallerQueue.db.test.mjs`, `staffSuspend.db.test.mjs`),
not by the HTTP runner. The deployed run should still include a browser pass for logout, reload and
direct navigation per role, which HTTP cannot show.

### Storage note for staging

Uploaded files are **not** on disk and not in object storage: `app_storage (path, data_url)` keeps them
in PostgreSQL as base64 data URLs. So staging needs no bucket or volume — its database *is* the file
store — but documents uploaded during testing will grow that database.

## M1.3 groundwork: the mobile layer was never wired up (2026-11-09)

M1.3 reads as a verification task ("test login/logout and protected navigation on both platforms"), but
there was nothing to verify. Capacitor is in `package.json` — core, android, ios, CLI and four plugins —
and the code was never connected:

- **No native projects.** No `capacitor.config.ts`, no `android/`, no `ios/`. `npx cap add` had never run.
- **`initCapacitor()` was never called by anything.** The splash screen would never hide and Android's
  back button was unhandled.
- **Three different env names for the backend URL** across the portals: `VITE_API_BASE_URL` (telecaller),
  `VITE_API_URL` (student), `VITE_API_TARGET` (declared, unused).

Two of those would have broken a device build in ways that look like server faults:

**Relative requests cannot reach the backend from a WebView.** Admin, counselor and partner built
`fetch("/api/...")`. There is no server origin in the shell, so that resolves against
`capacitor://localhost` (iOS) or `http://localhost` (Android) and never leaves the device.

**`sessionStorage` is emptied when the operating system reclaims the app.** Staff tokens were in
`sessionStorage`, so a staff user would be signed out every time they left the app long enough for the
WebView to be destroyed.

### What is now in place

- `capacitor.config.ts` (appId `com.flymasters.app`, webDir `dist`), with the `npx cap add` steps and the
  build-time URL requirement written in it. The native project folders are **not** committed: generating
  them needs the platform tools, and whether to commit them is a decision for whoever does.
- `src/shared/lib/native.ts` — one answer to "is this the shell", plus `initNative()`, now actually
  called from `src/main.tsx`.
- `src/shared/lib/apiBase.ts` — one resolver for every portal. On the web it returns `""`, so relative
  requests behave exactly as before. On a native platform it returns the configured absolute URL,
  accepting all three env names, and when nothing is configured it **says so** instead of guessing an
  emulator address. The old student resolver returned `http://10.0.2.2:8087` on Android and
  `http://localhost:8087` on iOS, which is right on an emulator and wrong on a phone. All five API
  clients (admin, counselor, telecaller, partner, student) now go through it.
- `src/shared/lib/tokenStore.ts` — `localStorage` on a device, `sessionStorage` in a browser. The web
  rule is unchanged and deliberate: a staff token should not outlive the tab on a shared machine.

Verified: 10 new tests in `tests/nativeShell.test.mjs`, written as pure rules taking `native` as an
argument so they need no device — the web base stays empty, a configured base wins, all three names are
accepted in order, a native build with nothing configured reports it, a web build stays quiet, storage
follows the platform, every API client uses the shared base and none builds a relative `/api` URL, no
emulator address survives in the source, and the entry point starts the shell. A production build was
checked for the emulator addresses: gone. 719/719 on PostgreSQL 16.15; typecheck and build clean.

### Still open for M1.3, and needing a decision

- ~~**Token storage is not secure storage.**~~ **Decided and built (2026-11-10):** short access tokens
  with refresh-token rotation, and the refresh token in encrypted storage where the platform offers it.
  See the section below.
- **The native projects still have to be generated** on a machine with Android Studio, and with Xcode
  and CocoaPods for iOS, then `npx cap sync` after each web build.
- **Deep links and the hardware back button beyond the top level** are unhandled apart from
  `App.exitApp()` at the root.
- Nothing has been run on a device or emulator. The authentication checks M1.3 asks for are the last
  step, after the above.

## M1.3 token decision: short access tokens with refresh rotation (2026-11-10)

The decision left open above, taken by the owner: **short-lived access tokens, refresh-token rotation,
and encrypted storage for the refresh token.** What that is, as built:

**Before.** One JWT per sign-in, `expiresIn: "7d"`, no server-side revocation of any kind. Signing out
cleared the browser and nothing else, so a token copied off a device kept working for a week and no
admin action could stop it. `auth_sessions` already did this properly for students; staff did not.

**Now.**

- `ACCESS_TOKEN_TTL` (default `15m`) in `server/lib/auth.mjs`. A copied access token is worth minutes.
  The value is configurable because staging may want to watch one expire; it is not meant to be raised.
- `server/lib/refreshTokens.mjs` + migration `010_refresh_tokens.sql`. A refresh token is 32 random
  bytes, shown once, and stored only as its SHA-256, so a leaked database row is not a live session.
  Each one is good for exactly ONE use and rotation issues the next in the same `family_id`.
- **Reuse detection.** Presenting an already-used token means two parties hold it. There is no way to
  tell the thief from the owner, so the whole family is revoked and both must sign in again. The
  revocation is written outside the deciding transaction, or the throw would roll it back — found by
  test, not by reading.
- **Rotation is atomic.** The token is claimed and marked used in one `UPDATE ... RETURNING`, so two
  requests arriving together cannot both succeed.
- `POST /api/auth/refresh`, `POST /api/auth/signout`, `POST /api/auth/signout-everywhere`. The first two
  are unauthenticated by design — the access token is exactly what the caller cannot present — and are
  recorded as such in the known-public allowlist in `tests/routeMatrix.test.mjs` with the reason.
  Sign-out answers `ok` for an unknown token rather than confirming whether one is real.
- **A refresh is treated as a sign-in.** It re-resolves role, branches and enabled state from SQL
  through `resolveAccountIdentity`, the same check `session` makes. An account suspended, demoted or
  deleted since sign-in cannot refresh, and its family is revoked on the spot. A counselor token is
  signed with the `counselor_users` id, so that path resolves back to the `auth_users` row by email and
  judges that row — a leftover portal row is not an account.
- **Client.** `src/shared/lib/authClient.ts` refreshes on 401 and retries the request once, and the
  refresh is single-flight: ten requests failing together cause one refresh, not ten. Ten would end the
  session, because rotation would read the extras as theft. All four staff portals (admin, counselor,
  telecaller, partner) go through it, and sign-out now calls the server instead of only clearing the
  browser.
- **Storage.** `src/shared/lib/secureStore.ts` puts the refresh token in the iOS Keychain or Android
  Keystore when a secure-storage plugin is present, falls back to native preferences, then to browser
  storage. Plugins are looked up on `window.Capacitor.Plugins` at run time rather than imported, so a
  native build that adds one picks it up with no code change and the web build is unaffected.
  `refreshStoreKind()` reports which of the three is actually in use.

### Verified (automated, this machine)

- `tests/sessionExpiry.db.test.mjs` (4) — an expired token is refused 401 on every portal, through the
  real middleware stack; a live short token passes; a token signed with another secret and one with an
  edited `exp` are both refused.
- `tests/refreshRotation.db.test.mjs` (11) — the raw token is never stored; tokens never repeat;
  rotation keeps the family and spends the old token; a chain of rotations works; reuse revokes the
  family and records why; one device's reuse does not touch another device; sign-out and sign-out-
  everywhere revoke; an expired token is refused; unknown and empty tokens are refused without saying
  which; housekeeping deletes only long-expired rows.
- `tests/refreshRoutes.db.test.mjs` (10) — sign-in returns a short access token plus a refresh token;
  the refresh token is opaque, not a JWT; refreshing returns a working token with the right role; the
  refresh token is single-use and reuse ends the session; a made-up token gives 401 and not 500; after
  sign-out the token no longer refreshes; signing out everywhere ends every device; **a suspended
  account cannot refresh and keeps no usable token**; a deleted account cannot refresh.
- `tests/authClient.test.ts` (11) — the retry-once behaviour, the single-flight refresh under ten
  parallel 401s, a refused refresh clearing the session, a network failure NOT clearing it, no refresh
  without a refresh token, no refresh on an unauthenticated request, sign-out online and offline, and
  the storage choice for each platform (nothing claims encryption that has none).
- Whole suite: **775/775 on PostgreSQL 16.15** (739 before this change), typecheck and build clean.

### Still not verified, and what it needs

- **On a device.** The Keychain/Keystore path cannot run here: no native project exists and no
  secure-storage plugin is in `package.json`. On a device today the chosen store would be
  `browser-storage`, which `refreshStoreKind()` reports honestly. Generating the native projects and
  adding the plugin is a machine-with-Android-Studio task, and the sign-in / sign-out / protected-
  navigation walkthrough M1.3 asks for comes after it.
- **Existing sessions.** A staff member signed in before this deploys holds a seven-day token and no
  refresh token: they keep working until that token expires, then sign in once more. Nothing to do,
  but worth saying before the deploy rather than after.

## Telecaller HR missing after deploy: configuration, and a switch nobody could see (2026-11-10)

Reported: Attendance, Leave and Salary appear in the telecaller sidebar on a local run and not on the
deployed one.

**Not a code defect.** The telecaller sidebar asks the server (`GET /api/telecaller/me/features`), and
the server answers `false` unless it runs with `TELECALLER_HR_ENABLED=true`, or `HR_ENABLED=true`.
Local has one of them set; the deployed environment has neither. The menu is behaving as rule 8 of the
permission matrix says it should.

**What was wrong is that this could not be seen.** Two states looked identical from a browser: "the
server has HR switched off" and "the portal never managed to ask". The sidebar caught every failure and
set the flag to false, so a cold start, a dropped request or an old build all presented as "HR is off".
Fixed:

- `GET /api/version` now reports `features: { hr, telecallerHr }`. Switch STATE only, no values and no
  secrets, on the route that is already public for exactly this purpose. Checking a deployed host is
  now one unauthenticated request instead of a sign-in and a guess.
- `telecallerHrEnabled()` moved into `server/lib/hrSwitch.mjs` beside `hrEnabled()`, since the routes
  and `/api/version` both answer this question and two copies could disagree.
- The telecaller sidebar now holds three states, not two — `on`, `off`, `unknown` — retries once for a
  cold start, and says in the console which of the two it hit, naming `/api/version` as the way to
  settle it. The items stay hidden when unknown, because the server would refuse the routes anyway.

Verified: 6 new assertions in `tests/hrSwitch.test.mjs` (the override truth table, `/api/version`
reporting both switches and no secrets, and the sidebar not calling a failed request an answer);
`tests/launchContract.test.mjs` rule 8 follows the switch to its new home. Checked at run time against a
local server: `features.telecallerHr` is `false` with nothing set and `true` with
`TELECALLER_HR_ENABLED=true`. 778/778 on PostgreSQL 16.15, typecheck and build clean.

**To turn the three screens on for telecallers in a deployed environment:** set
`TELECALLER_HR_ENABLED=true` on the server and restart. No rebuild is needed — that portal asks the
server. The counselor and admin HR screens are hidden at BUILD time by `VITE_HR_ENABLED`, so those need
a rebuild as well, and the server still needs `HR_ENABLED=true`.

## The three release journeys, driven through a browser (2026-11-11)

The 19-step acceptance checklist for milestone 3.3 is now a command rather than an afternoon:
`scripts/acceptance-walkthrough.mjs` signs in as each role in its own browser context - which is what
the checklist means by separate browser profiles - carries out every step through the real screens, and
prints the report in the shape the checklist asks for, Pass / Fail / Blocked per step. Fail means the
product did the wrong thing; Blocked means a control was not there to use. The two never merge.

    npx playwright install chromium
    $env:SUPER_PASSWORD = "<the Super Admin password>"
    node scripts/acceptance-walkthrough.mjs --url <staging url> --super <super admin email>

Run against a local server on this commit, with its own database, PostgreSQL 16.15:

    Journey 1: 1.1 Pass, 1.2 Pass, 1.3 Pass, 1.4 Pass, 1.5 Pass, 1.6 Pass        PASSED (6/6)
    Journey 2: 2.1 Pass, 2.2 Pass, 2.3 Pass, 2.4 Pass, 2.5 Pass, 2.6 Pass        PASSED (6/6)
    Journey 3: 3.1 Pass, 3.2 Pass, 3.3 Pass, 3.4 Pass, 3.5 Pass, 3.6 Pass, 3.7 Pass   PASSED (7/7)
    Failed/blocked step: none

**This is not the release sign-off.** It is the same check, run somewhere that is not staging. Step 7
stays pending until it passes on the deployed environment, on the commit being released.

### What the run established about the product, beyond pass or fail

- **An Admin cannot be created directly.** The create form offers no Admin role: a Super Admin creates
  the account as a Branch Head and then changes its role. 1.1 does exactly that and says so.
- **The handoff in Journey 2 is two moves, not one.** The telecaller converts the qualified lead, and
  only then can an Admin give it a counselor: the assign screen lists converted students waiting for a
  counselor and nothing else. `bulk-assign` silently skips anything unconverted - it answers `ok` with
  `count: 0` - so an assignment that looks accepted can do nothing. 2.3 checks the count, not the status.
- **Nothing in any portal changes a lead's branch.** `POST /api/leads/:id/branch` exists and works;
  no screen calls it. 2.5 therefore goes through the API as Super Admin and records that in its result
  rather than quietly passing. Worth a decision before release: either a control, or a documented
  support action.
- **Someone who signs up on the student portal arrives as a lead with no branch**, not as a student,
  and branch-scoped staff cannot see a record that belongs to no branch. Journey 3's prerequisite puts
  Student A through the same road as any other student - branch, telecaller, convert, assign - because
  setting it up any other way would prove something the product does not do.
- **A counselor's checklist panel was calling routes that do not exist.** `/config/reasons`,
  `/students/:id/checklists` and `/students/:id/progress` are shared routes, but the counselor portal
  prefixes everything with `/api/counselor` by default, so those three returned "API route not found"
  on the screen. Fixed in `src/portals/counselor/lib/api.ts`, with `tests/counselorApiPrefix.test.ts`
  checking the shared list against the routes the server actually registers - the singular
  `/checklist` and `/document-requests` ARE counselor routes and must keep the prefix, which is exactly
  the confusion that caused it.

### What the walkthrough does not cover

Step 2.5 goes through the API, as above. Everything else is driven through the screens. The run needs a
Super Admin to start from (`scripts/bootstrap-super-admin.mjs` on a clean database) and two branches
named by `--branch-a` and `--branch-b`.

## Journeys 4-6, and three defects they found (2026-11-14)

Three more journeys were added to `scripts/acceptance-walkthrough.mjs`, driven the same way: signup and
branch placement (4), conversion before counselor assignment (5), and reassignment then deactivation (6).
38 steps now, run on this commit against a local server with its own PostgreSQL 16.15:

    Journey 1 PASSED (6/6)   Journey 2 PASSED (6/6)   Journey 3 PASSED (7/7)
    Journey 4 NOT PASSED (5/6, 4.3 Blocked)
    Journey 5 PASSED (6/6)   Journey 6 NOT PASSED (6/7, 6.2 Blocked)

Still not the release sign-off: a local server is not staging.

### Fixed here

- **`bulk-assign` reported success for work it had not done** (found by 5.2). An unconverted lead was
  dropped by a bare `continue`, and the route answered `200 {"ok":true,"count":0}`. A caller was told
  the assignment had happened, with nothing to say conversion was what was missing. It now names every
  skip with a reason, answers **409** when it assigned nobody, and carries the skipped list when a
  mixed batch does part of the work. `tests/bulkAssign.db.test.mjs`, 6 checks.
- **The staff list called a suspended employee active** (found by 6.5). Access removal was correct -
  6.6 and 6.7 pass, the session dies at once and sign-in is refused - but the one screen an admin would
  look at read `profiles.is_active`, while suspension writes `user_roles.is_active`, the flag
  `resolveAccountIdentity` honours. Both flags are written by different paths, so the read now treats
  either as disabling. The admin staff list shows a **Deactivated** badge and a **Restore access**
  button. `tests/staffSuspend.db.test.mjs`, 2 new checks.
- **The telecaller's call history disappears on conversion** (found by 5.3). The note survives on the
  record and the admin's student page shows it, so the step passes, but the telecaller who wrote it
  loses sight of it the moment they convert, and the counselor receiving the student has no view of it
  at all. Recorded, not changed: who should see the history after a handoff is a product decision.

### Blocked, and why it matters

- **4.3 - nothing places a branch-less signup.** Someone who signs up on the student portal arrives as
  a lead with no branch, and branch-scoped staff cannot see a record that belongs to no branch. No
  screen in the admin portal sets a lead's branch: no picker on `/admin/leads` or on the lead's own
  page. `POST /api/leads/:id/branch` exists and works, so the walkthrough used it to continue, but in
  the product such a signup cannot be placed by anyone without API access. Same gap as 2.5.
- **6.2 - nothing reassigns a lead that already has a telecaller.** `/admin/alerts` lists only leads
  with no owner, and the lead's own page shows the telecaller as read-only text. `PATCH /api/leads/:id`
  works and was used to continue. Reassignment is an everyday office action; it cannot be done from a
  screen.

Both are one control each, on screens that already exist. They are listed here rather than built
because who may move a record between branches, and who may take work off a colleague, are decisions
for the people running the office, not for the test harness.

## The two missing controls, built (2026-11-14)

Journeys 4.3 and 6.2 were Blocked on controls the product did not have, with working routes behind
them. Built to the permission rules the owner set:

**Branch assignment - Super Admin only.** A `Branch` picker on the admin lead page
(`/admin/leads/:id`). A branch Admin sees the branch as read-only text with "Only a Super Admin can
change this." Enforced twice on the server: `requireRole([SUPER_ADMIN])` on the route, and the same
check again inside the handler, because this one rule is otherwise a single mounting mistake away from
being no rule. A record with no branch carries a plain warning on that screen: *nobody but a Super
Admin can see this record until it has a branch*, which is what made a portal signup disappear.

**Telecaller reassignment - Super Admin anywhere, branch Admin within their own branch.** The
`Telecaller` row on the same page is now a picker rather than a label. A branch Admin is offered only
their own branch's telecallers, and `checkStaffInScope` refuses anyone else with 403 regardless of what
the screen shows. One rule applies to everybody, Super Admin included: **a telecaller must work in the
record's branch**, answered with 403 `CROSS_BRANCH`. Scope alone would have let a Super Admin put a
Vizag telecaller on a Hyderabad lead.

**Audit.** `lead.branch` records `from`, `to` and `wasUnplaced`; `lead.telecaller` records `from` and
`to` and is written only when the assignee actually changes. A refused attempt writes nothing.

**Conversion notes.** The note already survived conversion; the problem was who could see it. The
telecaller's own workspace now keeps the call history visible after they convert, and the counselor
receiving the student sees it on their profile. Neither widens access: a counselor gets only their own
students, scoped by branch, and the admin view is unchanged.

### Verified

- `tests/leadAssignmentAuthz.db.test.mjs`, 13 checks: a Super Admin places a branch-less signup and
  moves a record between branches, with both ends on the audit entry; a branch Admin is refused in
  their own branch and refused when reaching into another, writing nothing either time; a telecaller is
  refused; an unknown branch is refused before any write; a branch Admin reassigns inside their branch
  and it is audited; cross-branch reassignment is 403 for a branch Admin AND for a Super Admin;
  a branch Admin cannot touch a lead outside their branches; a telecaller cannot reassign at all;
  unassigning is audited and a no-op writes nothing.
- `tests/scopeGuards.test.mjs` rule changed deliberately: an Admin holding two branches used to be
  allowed to move a lead between them and no longer is. Recorded in the test itself.
- The walkthrough now passes all **38 steps** end to end, 4.3 and 6.2 through the new screens.
- **804/804** on PostgreSQL 16.15, typecheck and build clean.

Still local, not staging. These milestones stay unsigned until the same run passes on Railway.

## Counselor HR: the same split, found a second time (2026-11-18)

Reported: no Attendance tab in the counselor portal.

Nothing was broken on the server. The table, the routes and the data were all there and all gated by
the HR switch - `/api/counselor/state` was returning attendance rows to a portal that had no screen to
show them on. The TAB was gated by `VITE_HR_ENABLED`, compiled into the bundle. A flag in the bundle
cannot be checked against the server that holds the data, so the two drifted apart, and nothing
anywhere said which of them was wrong. Exactly the telecaller fault of 10 November, in a second portal.

Fixed the same way:

- `counselorHrEnabled()` joins `hrEnabled()` and `telecallerHrEnabled()` in `server/lib/hrSwitch.mjs`:
  follows `HR_ENABLED`, overridden per portal by `COUNSELOR_HR_ENABLED`. Every counselor HR read and
  write now goes through it, so the data, the writes and the tab answer to one switch.
- `GET /api/counselor/me/features` answers it, and the sidebar asks on load.
- `GET /api/version` now reports `features: { hr, telecallerHr, counselorHr }`.
- The three HR routes are gated by `HrRoute`, which uses the same single answer as the sidebar and
  renders nothing while the request is in flight - redirecting early would look exactly like "off".
- Three states again, not two: `unknown` is a question that could not be asked, says so in the console,
  and names `/api/version` as the way to settle it.

Verified on a local server, signed in as a counselor:

| `COUNSELOR_HR_ENABLED` | `/api/version` | Sidebar | `/counselor/attendance` |
|---|---|---|---|
| unset | `counselorHr: false` | no HR tabs | redirects to `/counselor` |
| `true` | `counselorHr: true` | Leave, Attendance, Salary | opens, Clock in works |

Clock-in was exercised end to end: the button wrote a `counselor_attendance` row
(`2026-11-18 present`), and the card read "still on shift" after a reload.

808/808 on PostgreSQL 16.15, typecheck and build clean. `tests/hrSwitch.test.mjs` gained 4 checks
including one that fails if any counselor HR read drifts back to the global switch; rule 8 of the
launch contract now pins the counselor gate and its fallback.

**To turn it on:** set `COUNSELOR_HR_ENABLED=true` (or `HR_ENABLED=true` for every portal) and
restart. No rebuild - the portal asks the server.

## Dashboard tiles that led nowhere useful (2026-11-19)

Reported: on the admin dashboard, "Leads" and "Hot leads" open the same page.

They did. Both pointed at `/leads`, so clicking the 4 hot leads gave the whole list with nothing
marking which were hot. Worse, the lead list opens on its Telecaller tab, which hides any lead that
already has a counselor - so even the plain "Leads" tile showed a different set than the number on it.
Two more tiles had the same fault: "With a counselor" and "Converted this month" both opened the
unfiltered student list.

A tile is a question - *which 4?* - and the answer has to be on the page it opens.

- The lead list's status filter now lives in the URL (`?status=hot`) exactly as the owner filter
  already did, and the drop-down writes back to it, so any view can be linked to or shared.
- An **All** tab joins Telecaller and Counselor, because both lead tiles count every open lead
  regardless of who holds it.
- The student list reads `?counselor=assigned` and `?converted=month`, shows a badge naming the
  narrowing, and offers **Show all students** - a filtered list that looks like the full list is how
  someone concludes their students have vanished.
- An unrecognised `?status=` value falls back to "all" rather than filtering everything away.

Checked in a browser against a database with 51 leads: every tile's number now equals the rows on the
page it opens.

| Tile | Count | Opens | Rows shown |
|---|---|---|---|
| Leads | 51 | `/admin/leads?owner=all` | 51 |
| Hot leads | 28 | `/admin/leads?owner=all&status=hot` | 28 |
| With a counselor | 50 | `/admin/students?counselor=assigned` | 50 |
| Converted this month | 51 | `/admin/students?converted=month` | 51 |

`tests/dashboardTiles.test.mjs` (6 checks) parses the tile list out of the dashboard and fails if two
tiles counting different things ever share a destination again, plus pins the filters the screens must
understand. 814/814 on PostgreSQL 16.15, typecheck and build clean.

## Business journey acceptance, Stream 2 (2026-11-09)

`scripts/acceptance-journey.mjs` runs milestones 2.1 and 2.2 end to end against a deployed environment,
the same shape as the onboarding runner. **31 passed, 0 failed** against a local instance.

The point is not whether each route works alone — the suite covers that — but whether ownership and
history survive every step, and whether the branch next door stays out. The sequence:

1. An Admin captures a lead with the details conversion needs.
2. The Admin assigns it to a telecaller; it appears in that telecaller's own queue.
3. The telecaller records two follow-ups. Checked: the status moved (`warm` then `hot`), **both** notes
   are still on the lead so call history accumulates rather than overwriting, and the lead still belongs
   to the same telecaller afterwards.
4. The telecaller converts it.
5. The Admin hands it to a counselor; the student appears for that counselor. Checked: the telecaller's
   id is **still on the record**, so the work that produced the conversion is not lost in the handoff.
6. The counselor requests a document and reads the student's checklist.

Isolation, at every point: a counselor in the other branch cannot request a document from this student,
cannot read the checklist, never sees the student in their own list, and the lead cannot be assigned to a
counselor outside the Admin's branches.

Cleanup deletes the lead before the staff, because an account that still holds leads cannot be deleted —
the right refusal, which would otherwise leave the run's accounts behind. Branches remain: there is no
branch delete route.

### The student's own half, added the same day: 47 passed, 0 failed

Milestone 2.2's gate ends at "document upload/review", which needs a signed-in student, so the script now
carries a second person all the way through:

7. A student **registers** through `POST /__auth`, which is how the student journey actually starts.
8. The Super Admin places that lead in branch One; the telecaller takes it, fills in the details
   conversion needs, and converts it; the Admin hands it to the counselor.
9. The counselor requests a passport. The student **uploads the file** to their own folder and records
   the document row through the student data API.
10. The counselor **opens the file and approves it**, and the approval shows on the student's checklist,
    so the next step is visible.

Refusals at each point: the student cannot upload into another student's folder, and the other branch's
counselor can neither open nor review the document.

### Four behaviours this exercise established, worth knowing

- **A registered person is a lead, not a student.** `bulk-assign` skips anything not converted
  (`if (!converted) continue`), so a self-registered student cannot be handed to a counselor until a
  telecaller converts them. The script follows that real path rather than short-cutting it.
- **`bulk-assign` answers `ok: true` with `count: 0` when it assigns nothing.** A caller checking only the
  status would believe an assignment happened. Every assignment check here asserts `count`.
- **A student may set `status` only to `"uploaded"`.** Anything else is refused with "Document review is
  controlled by staff", which is correct and worth knowing before writing an upload client.
- **An employee holding leads cannot be deleted** (409, "Transfer or reassign them first"), so cleanup
  deletes the lead and the student before the staff.

## Milestone 2.3: delivery outcomes, and a defect in the webhook (2026-11-09)

2.3's gate has two halves. "Assigned participants share the correct conversation" was closed by the
counselor and telecaller scope work above. This is the other half: "enabled channels show delivery
outcomes".

### DEFECT: the staff webhook could move a message's status backwards

There are two WhatsApp paths. The case path (`server/student/whatsapp.ts`) applies
`deliveryStatusPatch`, the ordering rule `waDelivery.test.mjs` pins. The staff-portal webhook
(`server/lib/whatsappRoutes.mjs`) did not: it wrote whatever status arrived straight onto the message.

Meta does not guarantee the order of status webhooks, so a late `sent` arriving after `delivered` moved
the message backwards and showed staff an outcome it had already passed. A `failed` receipt arriving
after a real delivery did the same. The rule existed and was tested; it simply was not wired into this
path — the same class of defect as the counselor scope and the Capacitor layer.

Fixed by applying `deliveryStatusPatch` in the webhook. The row keeps `delivery_status` for the staff
screens that read it, and now also carries `wa_status` and `wa_status_at`, which is what the ordering
rule reads on the next receipt.

### Verified with real webhook payloads

`tests/waWebhookDelivery.db.test.mjs` posts Meta-shaped payloads at the actual route and reads the row
back, so it covers the wiring rather than the rule in isolation. **6 of its 7 tests fail without the
fix.** Covered: the normal advance through sent → delivered → read; a late `sent` after `delivered`
refused; `read` holding against a later `delivered`; a `failed` after delivery ignored because the
message did arrive; a `failed` before delivery recorded with the provider's reason, which is what staff
need to act on; an unknown message id changing nothing while still answering 200, as a webhook must; and
malformed receipts (zero, NaN, unknown status) ignored rather than written.

726/726 on PostgreSQL 16.15; typecheck and build clean.

### What 2.3 still needs, and only a provider can give

Nothing here proves Meta actually sends these payloads to this endpoint, or that credentials, templates
and the business phone id are right. That needs one live send and one real receipt against the deployed
environment. Everything between the payload arriving and staff seeing the outcome is now covered.

### What is still NOT covered
- **Commission on conversion.** `commissionOnConvert` runs on the conversion path and is not asserted here.
- (The application step is now covered end to end — see below.)

### The application step, the middle of 2.2's gate: 59 passed, 0 failed

2.2's gate reads "counselor handoff → **application** → document upload/review → next step". The
document half was covered; the application itself was only unit-tested. The journey now runs it:

11. The counselor shortlists a university for the student.
12. Starting an application **before the student accepts is refused (409)** — checked before the
    acceptance rather than assumed after it.
13. The student accepts the university from their own portal.
14. The counselor starts the application; **starting it twice reuses the same one** rather than creating
    a duplicate, which is the behaviour `applicationWorkflow.test.mjs` pins at unit level.
15. The counselor submits it to the university, then records an offer.
16. The student sees **their own** application at `offer_received` — the "next step" in the gate — and a
    second registered student cannot see it.

Refusals throughout: the other branch's counselor cannot start an application for this student and
cannot change one.

One correction worth recording: the student portal reads its applications through the data API
(`GET /__local_db?table=applications`), which filters rows to the signed-in student;
`/api/case/me/shortlist-details` returns university catalogue detail, not application status.

## Stream 3 begun: deployed commit and schema visibility (2026-11-09)

Milestone 3.1 asks for "isolated staging, CI, migrations and deployed commit visibility". Staging and CI
need infrastructure. The visibility half did not exist at all and is now built.

Until now a deployed environment reported nothing about itself — `/api/health` answered ok, service and
time — so the only way to know what a host was running was to trust whoever deployed it. That is the
question every acceptance run has to answer first: **a green run against an unknown commit proves
nothing**, and "confirm the SHA the deployed environment serves" has been an open item since the baseline.

- `GET /api/version` reports the commit, the short commit, the branch, the environment name and the
  schema version (`{applied, latest}` from `schema_migrations`). Open on purpose: confirming which commit
  a host serves is something anyone on the team does without an account, and for a public repository the
  commit is public anyway. No configuration values, no secrets. A null commit is reported as null rather
  than guessed, because "nobody can say what this host runs" is the finding.
- `GET /api/health` now carries the short commit too, since that is the first call every acceptance run
  makes.
- `server/lib/buildInfo.mjs` resolves the commit from whichever variable the platform sets — Railway's
  `RAILWAY_GIT_COMMIT_SHA` and `RAILWAY_GIT_BRANCH` first, then the Vercel, Heroku and generic names — so
  this keeps working if the host changes. Nothing is read from the repository at runtime: a deployed
  container usually has no `.git`.
- **Both acceptance scripts now print the commit, branch, environment and schema version before any
  check**, and fail if the environment cannot say which commit it is. So an acceptance run is now
  self-documenting evidence rather than a bare pass count.

The launch-contract drift guard flagged `/api/version` as a new unauthenticated route, which is the guard
working; it is now in the known-public list in `tests/routeMatrix.test.mjs` with the reason beside it.

Verified: 6 new tests in `tests/buildInfo.test.mjs` over the pure resolver (Railway's names, the other
platforms', precedence, blank values, and the null case), and the route exercised against a running
instance with `RAILWAY_GIT_COMMIT_SHA` set — it reported `2ed40d9` on `main` with 9 migrations applied,
latest `009_staff_hr_text_ids.sql`, and the journey run printed it. 732/732 on PostgreSQL 16.15;
typecheck and build clean.

### What 3.1 still needs

Staging and CI, both infrastructure. When staging exists, `GET /api/version` answers the two questions
that were previously unanswerable from outside: which commit it serves, and whether all nine migrations
applied.

## Milestone 3.3: recovery checks, and two defects they found (2026-11-09)

3.3 asks that "recovery checks pass". Nothing tested recovery, and `deletion.mjs` makes a specific
promise in its own design note: nothing is soft-deleted, so the audit row is the only copy, and "a
delete is recoverable by hand from audit_log". Testing that promise broke it twice.

### DEFECT 1: the snapshot could not put the person back

The delete removed everything belonging to a student — profile, documents, applications, conversations,
messages, shortlists, notifications and the portal login — while the snapshot held only
`{ lead, email, userId }`. So of all that, exactly one row was recoverable. Worse, uploaded files live in
`app_storage` keyed by path, and the `documents` rows naming those paths were deleted too, leaving the
files as orphaned blobs with nothing to match them to a person.

The snapshot now carries the rows themselves: every matching `app_records` row with its `table_name` and
`branch_id`, the `auth_users` row, and the role rows. Capped at 2000 rows so one very chatty student
cannot write an unbounded audit row, with `truncated: true` when the cap is hit — a partial snapshot says
so rather than looking complete.

### DEFECT 2: a "permanent" delete left the message bodies behind

A `whatsapp_messages` row reaches its person only through `conversation_id`; it carries no lead, student
or user id. The delete matched on those three only, so **the message bodies survived**. A deleted
student's WhatsApp history stayed in the database, orphaned and unreachable through the app but fully
present — a data-retention problem as much as a correctness one. The delete now follows
`conversation_id` into `whatsapp_conversations`, `private_conversations` and `conversations`.

### The check itself

`tests/deleteRecovery.db.test.mjs` builds a student with the history a real one accumulates — profile,
document with a stored file, application, conversation, message — then:

1. asserts the delete removes all of it, message bodies included;
2. asserts the snapshot contains a row for each table, the message body, the document's `file_path` and
   the login;
3. **rebuilds the student from the snapshot alone** and asserts the result is the same size as the
   original, the conversation history is back, the login works and the restored document still points at
   a file that exists in storage;
4. asserts a snapshot forced past the cap reports `truncated`.

All four fail before the fix. 736/736 on PostgreSQL 16.15; typecheck and build clean.

### What 3.3 still needs

- **A database-level restore drill.** Files live in PostgreSQL (`app_storage`), so a database restore is
  also the file restore; a `pg_dump`/`pg_restore` rehearsal against staging has not been done.
- (Staff deletion now carries the same guarantee — see below.)

### Staff deletion made recoverable too

The staff snapshot held `email`, `role` and `metadata`: enough to say who was deleted, not enough to put
them back. Same asymmetry, same reasoning — `audit_log` is the only copy.

It now carries the profile and counselor/telecaller cards, the `auth_users` row, the role rows with their
`is_active`, the branch memberships and the counselor-portal login, all captured before the deletes run.
`payrollKept: true` records that attendance, leave and salary are deliberately **not** deleted and so are
deliberately absent from the snapshot, rather than leaving that ambiguous.

Three more tests: the snapshot contains each of those; an employee **rebuilt from the snapshot alone** has
their login, role, branch membership and cards back and can sign in; and payroll history is confirmed to
survive the delete. Two of the three fail before the fix; the payroll one already held and is now pinned
so it keeps holding.
- Web acceptance and the mobile device checks, which the rest of this document covers.

## Milestone 3.2: responsive screens checked at phone width (2026-11-09)

The mobile shell wraps this same web app, so a screen that overflows in a 390px browser overflows on the
device. That half of 3.2 is checkable without a device, and it is where mobile layout actually breaks.

`scripts/responsive-audit.mjs` signs in, renders every portal screen at 390x844 and reports page-level
horizontal overflow, blank renders, and controls too small to hit with a thumb.

    npx playwright install chromium
    $env:AUDIT_PASSWORD = "..."
    node scripts/responsive-audit.mjs --url http://localhost:8788 --email boss@example.com

Playwright is deliberately **not** a project dependency: nothing in the build uses it, and this is a
check you run. The script says so if it is missing, and `PLAYWRIGHT_MODULE` points it at a global install.
Read-only — it signs in, looks, and writes nothing. It prints the deployed commit first, like the
acceptance scripts.

### Result: 18 of 18 screens fit, which is the good news

Every admin, counselor, telecaller and sign-in screen renders at 390px with **no page-level horizontal
overflow and no blank screens**. The app was already responsive; this records it rather than assuming it.

Two small-target findings, both fixed: a 13px checkbox on Universities (now 20px inside a 36px label
row), and a 20px block link on the Dashboard (now padded to 28px, which costs nothing on a desktop).

### Two refinements the first run needed, so the report can be trusted

- **A tab strip inside a deliberately scrollable box** was flagged as overflow. It is meant to be wider
  than the screen — the person swipes it — so an element is only a problem when no scrollable ancestor
  explains it.
- **A link inside a sentence**, and a checkbox inside a label, were flagged as small targets. Text is
  the height of text, and a checkbox is tapped by its label. Both are now judged correctly; a bare count
  of "small controls" was not actionable, so each is named with its height and label.

### What 3.2 still needs

A device or emulator: file handling (the picker, the camera, downloads), navigation including the
hardware back button beyond the top level, and session transport under a real network. The native
projects have to be generated first — see the M1.3 groundwork section.

### Known open defects (not fixed on this branch)
- Student-portal side of the same threads (`server/routes/student.mjs`, `/__auth` and the student chat routes) was not read or changed here.
- Not exercised against a real WhatsApp provider: the "no outbound message on refusal" check stubs the network and asserts nothing is sent; the allowed send path stops at its own phone validation in tests.
- (Resolved: the deletion/audit ordering, referral attribution, staff access revocation and Team Status Accountant defects are all fixed above.)
- Referral recovery is manual: `POST /api/referrals/recover` has no schedule and no admin screen, so someone has to run it after an outage. A count of pending markers is not surfaced anywhere.

---

> Everything below is the historical baseline recorded on 2026-11-04, before the merge. It is kept for traceability. Where it conflicts with the section above, the section above is current.

## Selected baseline
- Integration branch: `release/initial-mvp` (created in worktree `../FlyMasters-release`)
- Starting commit: `2bccf0942a9fdf262c8b953f54c319a470152b55` (ACCESS-03B, tip of `feat/access-03-scoped-admin-delegation`)
- Reason for selection: newest commit that contains ACCESS-01, 02, 03A and 03B and contains no 03C.
  `main` (`97d42af`) is an ancestor of this commit with no commits of its own beyond it, so nothing on
  `main` is left out. `main` itself lacks all ACCESS work and must not be used.

## Starting checkout state (Task 1, run 2026-11-04)
- Checkout: `D:\flymaster_latest_update\FlyMasters-Latest`, branch `feat/telecaller-portal` at `99b3b15`, identical to `origin/feat/telecaller-portal`.
- Uncommitted: `package-lock.json` only (saved as `..\pre-baseline-package-lock.patch`). No stashes, one worktree, one local branch.
- Commits on no remote: none. Reflog mentions of 03C: none.
- Release worktree created: `D:\flymaster_latest_update\FlyMasters-Release`, branch `release/initial-mvp`, `HEAD` equals `2bccf0942a9fdf262c8b953f54c319a470152b55` (checked).

## Included ACCESS work
- ACCESS-01: 2 commits (`649ff20`, `cbf9209`). Branch `fix/access-01a-role-grant-authz` tip `f81c186` is in the baseline.
- ACCESS-02: 11 commits (`ec72d8d` to `fe18c8b`). Branches `feat/access-02a-account-audit` (`41f2b29`) and `feat/access-02cd-identity-and-writes` (`fe18c8b`) are in the baseline.
- ACCESS-03A: 3 commits (`3721bc2`, `e1fba78` and one more). Route inventory and matrix: `scripts/access-route-inventory.mjs`, `server/lib/routeAccessMatrix.mjs`, `tests/routeMatrix.test.mjs`.
- ACCESS-03B: 7 commits (`8622edb` to `2bccf09`). Account policy: `server/lib/accessPolicy.mjs`, scope: `server/lib/accessScope.mjs`.
- Evidence for inclusion: `git log 2bccf09 --grep="ACCESS-0x"` returns every commit of 01, 02, 03A and 03B
  (counts 2, 11, 3, 7 equal the counts across all branches). Re-run the ancestor loop in Task 2 to confirm.

## Preserved/deferred work
- ACCESS-03C-1 branch and commit: `feat/access-03c-delegation-grants`, commits `d12ce47` and `de0f3ad`
  (tip `de0f3ad`). Adds `server/migrations/008_delegation_grants.sql` and `server/lib/delegationPolicy.mjs`.
  Not in the baseline (`git merge-base --is-ancestor de0f3ad 2bccf09` returned exit code 1). Preserved by tag
  `preserve/access-03c-1`, which already existed locally and on origin when this task ran (push reported up-to-date).
  Tag target verified 2026-11-04: `git rev-parse preserve/access-03c-1^{commit}` and `git rev-parse de0f3ad` both print
  `de0f3ad4d421a8b1a5ca0b604b730537e44445ae`.
- ACCESS-03C-2 location or availability: not found in the checkout above (no local-only commits, no stashes, no reflog
  mention, one worktree) and not on origin. Treated as UNAVAILABLE here. Any other clone or machine is UNVERIFIED.
- Other excluded changes:
  - `feat/telecaller-portal` (`99b3b15`): 30 commits on top of the baseline. It also contains 03C-1, migration 009 and
    a delete rule that lets Admin delete students and staff (`9594c38`), which conflicts with the launch rule.
    Selected commits are taken later as lanes.
  - `feat/referral-tracking` (`02b6bec`): not in the baseline. Check separately.

## Release boundaries
- HR excluded. (Open decision: telecaller clock-in, leave and salary. See telecaller commits `a6e120b`, `cd14683`, `d150e04`, which need migration 009.)
- Delegation deferred.
- Branch Head employee creation disabled. Today this holds only because no delegation grants are loaded; the contract test in Step 2 makes it explicit.
- Web first; shared backend for future Android/iOS.

## Migration and configuration prerequisites
- Required migrations: `001` to `010` (`server/migrations/`). Applied once, tracked by file name in table `schema_migrations`.
  `010_refresh_tokens.sql` (2026-11-10) adds `auth_refresh_tokens` for the M1.3 token decision above.
- Existing migration 008 upgrade condition (historical, written at the baseline; `008` and `009` are on `main` now): the baseline has no 008. 008 exists only on the 03C and telecaller branches, and was
  edited after first commit (`d12ce47` created it, `de0f3ad` changed it). The runner tracks by file name, so an edited 008 is
  never re-applied. If any database already applied the old 008, enabling 03C later needs a new migration (`011` or later, since `010` is taken), not an edit of 008.
- Required configuration names (values never recorded here):
  - `ADMIN_ALL_BRANCHES`: **leave off after rollout.** When explicitly enabled Admin sees every branch, so the launch rule
    "Admin works only in assigned branches" is not enforced. Missing from `.env.example`.
  - `IDENTITY_STRICT`: rollout switch for strict role and branch checks. Decision needed before staging. Missing from `.env.example`.
  - `ADMIN_SIGNUP_CODE` unset and `ADMIN_SIGNUP_OPEN` not `true` in production, so public admin sign-up stays closed.
  - `TELECALLER_SIGNUP_CODE`, `COUNSELOR_SIGNUP_CODE`: decide whether self sign-up stays on.
  - `ACCESS_TOKEN_TTL` (default `15m`) and `REFRESH_TOKEN_TTL_DAYS` (default `30`): leave at the defaults unless
    there is a reason. Raising `ACCESS_TOKEN_TTL` gives back exactly the exposure the short token removes.
  - `JWT_SECRET`, `DATABASE_URL`, `ALLOWED_ORIGINS`, `PUBLIC_APP_URL`, `NODE_ENV`, email and WhatsApp settings (see `.env.example`).
- Staging applied migrations: **UNVERIFIED.** Settle with `SELECT name FROM schema_migrations ORDER BY name;` on staging.
  Also record whether `ADMIN_ALL_BRANCHES` and `IDENTITY_STRICT` are set there.

## Verification
- CI run and result: **UNVERIFIED.** Workflow runs install, typecheck, test, build (`.github/workflows/ci.yml`).
  Record the run id for `2bccf09` or `release/initial-mvp`, and the step count. A run with zero executed steps is not a pass.
- Checks actually executed (2026-11-04, local checkout): ancestry loop found 2, 11, 3 and 7 commits for ACCESS-01, 02, 03A and 03B,
  with none missing from `2bccf09`; 03C-1 confirmed excluded (exit code 1); worktree `HEAD` matches the baseline SHA. Tests were not run.
- Staging verification: **UNVERIFIED.**
- Remaining blockers: CI result for the baseline, staging migrations and flags, 03C-2 on any other machine, and the open scope decisions
  (HR, telecaller self sign-up, `IDENTITY_STRICT`).

## Next task
Map employee onboarding and freeze the launch permission contract.
