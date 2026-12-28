# Architecture

One page. Updated 29 Dec 2026 against `4458ecd` (#121). A change to this design needs a decision row in the [tracker](delivery/MASTER-TRACKER.md) and Shiva's yes before anyone builds it.

```mermaid
flowchart TD
  P[Public site and student portal] --> S
  A[Admin portal: Super Admin, Admin, Branch Head] --> S
  C[Counselor portal] --> S
  T[Telecaller portal] --> S
  R[Partner portal] --> S
  M[Student Android app] --> S
  S[One Node 20 server on Railway] --> D[(PostgreSQL)]
  S <--> W[WhatsApp]
  S --> G[Gemini AI]
  S --> E[Sentry]
  D -. not set up yet .-> B[Daily backup]
```

## Parts

| Part | Where | Job |
|---|---|---|
| Portals | `src/portals/*` | Screens only. They never decide who may do what |
| Shared screens and rules | `src/shared` | Anything two portals need |
| Routes | `server/routes` | Read the request, check the role, call the library, answer |
| Library | `server/lib` | The business rules and database writes |
| Student server | `server/student` | Student sign-in, WhatsApp codes, student data |
| Database changes | `server/migrations` | Numbered, forward only |
| Tests | `tests` | Real database, two branches that are not Head Office |

## Rules

1. The server decides access. Account rules live in `accessPolicy.mjs`, branch rules in `scopeGuards.mjs`. A hidden button is never the protection.
2. Every student record has a branch. A missing branch is an error, never a guess.
3. One change that touches several tables is one transaction.
4. Every new route is listed in `routeAccessMatrix.mjs`. A test fails if it is not.
5. A failed read shows an error, never an empty list. A server fault reaches Sentry with its cause, and the person sees plain words with a reference.
6. New rules go in a new small file in `server/lib`, not in `core.mjs`.
7. Something two portals need goes in `src/shared`, not in a copy.
8. No secrets, personal data or private documents in this repository. It is public.

## Known weak points, and when we fix them

| Weak point | Fix | When |
|---|---|---|
| No verified backup | Backup and one tested restore | First |
| `core.mjs` is 280 KB with over 100 routes | Move one area at a time to its own file, no behavior change | Step 11 |
| Many records are stored both in `app_records` and in SQL tables | One owner per record type | Step 11 |
| Each portal has its own copy of the API client, store and bell | One shared portal kit | Step 11 |
| Uploaded files are stored in the database | Object storage | After launch |

Details: [how the business works, step by step](delivery/client-guide.md), [engineering notes](delivery/engineering.md), [monitoring](delivery/observability.md), [recovery](delivery/backup-recovery.md), [access by route](access-03a-matrix.md).
