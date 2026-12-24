# Architecture: current causes and target

Most open bugs come from a few shared parts, so each part is fixed once and reused. There is no rewrite before launch.

## Now

```mermaid
flowchart LR
  P[5 portals] --> R[Express routes]
  R -->|branch often left out| U[jsonUpsert]
  U -->|guesses Head Office| J[(app_records)]
  R --> S[(SQL tables)]
  J -->|date and branch dropped| P
  R -->|failed read becomes an empty list| P
```

## Target

```mermaid
flowchart LR
  P[5 portals] --> V[Shared field checks]
  V --> R[Express routes]
  R --> W[saveOwned: branch required]
  R --> Q[readOr: failure is visible]
  R --> X[fail: cause to Sentry, plain words to people]
  W --> D[(Postgres)]
  Q --> D
  I[Integrity check, every 15 min] --> D
  I --> M[Sentry alerts]
  Q --> M
  X --> M
  P -->|one error screen| M
```

## Shared parts

| Part | Rule | Replaces | Bugs |
|---|---|---|---|
| `saveOwned(table, row, {studentId or branchId})` | Finds the student's branch. Refuses to save without one | Guessing in `jsonUpsert` | 39, 64, 96 |
| `readRecords()` for students | Always returns `created_at` and `branch_id` | Data-only reads in `server/student/postgres.ts` | 44 |
| `readOr(name, query, fallback)` | Logs and reports a failure. The page can tell failed from empty | 78 silent catches | 119 |
| `fail(res, status, code, error)` | Cause to Sentry, plain words and a reference to the person | About 128 hand-written 500 answers | 118 |
| `fields.mjs` | One check each for name, phone, date, country and degree, used by page and server | Checks that differ per screen | 47, 49, 59, 111 |
| `moveCase()` | One transaction moves the student and everything that belongs to them | Two move paths | 39, 105 |
| Catalogue search service | One search for student, counselor, adviser and public pages | Four searches | 38, 86 to 89, 127 |
| Portal error screen | One component, reports with the portal name | Three silent screens | 117 |

Names are suggestions. Reuse an existing helper where one fits.

## Keeping it flexible

- New work uses the shared part. A test fails if a route calls `jsonUpsert` on a branch-owned table directly, or adds a new silent catch.
- One fact has one owner. Remove the second copy in the PR that adds the first.
- Behaviour that changes often is a setting: statuses, checklists, templates and alert limits.
- Risky changes sit behind an existing Super Admin switch and start off.
- TypeScript strict mode is turned on folder by folder, starting with public pages.

## Exceptions

- A new lead with no branch goes to Head Office ("To route"). Student work never does.
- Published country checklists are global and never get a branch.
- A student's activated checklist follows the student.
