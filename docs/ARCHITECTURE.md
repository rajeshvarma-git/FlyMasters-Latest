# Architecture

One page. Updated 2 Jan 2027, with #134 and #135. A change to this design needs a decision row in the [tracker](delivery/MASTER-TRACKER.md) and Shiva's yes before anyone builds it.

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

## Where each main part lives

| Part | File | In one line |
|---|---|---|
| Lead calls and profile | `lib/leadProfile.mjs`, `shared/leadAdvice.mjs` | One call result, one next date, one history |
| Transfers | `lib/transferFlow.mjs`, `shared/transferReasons.mjs` | Ask, reason, answer, move, tell. Same rules for a person, a branch and a student's own request |
| Alerts by the clock | `lib/reminderClock.mjs`, `lib/urgentWork.mjs` | The server makes them every minute. A lock in the database stops two of the same |
| University matching | `shared/match.mjs`, `lib/catalog/courseRules.mjs`, `lib/catalog/matching.mjs` | One list for the student and the staff. Met, not met or not known, never a guess |
| Test scores | `shared/testScores.mjs` | Parts and limits of every test |
| Demo | `lib/demoAccess.mjs` | Its own branch with made-up people. A list of what may be saved, everything else is refused |

The matching keeps the requirements of each course in memory until the catalogue changes. So it needs one server, like the course search. With a second server each one builds its own copy, which is safe but uses more memory.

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
| No verified backup | Backup and one tested restore | First, before any real student |
| Who may do what is written in many route files | One table of rights that the server reads. Proposed, waits for a decision | Before new roles (S1, S2) |
| `core.mjs` has 6,100 lines | No new rules in it. Move one area at a time to its own file, no behavior change | The rights area with S2, the rest after launch |
| Many records are stored both in `app_records` and in SQL tables | One owner per record type | Step 11 |
| Each portal has its own copy of the API client, store and bell | One shared portal kit | Step 11 |
| Uploaded files are stored in the database | Object storage | After launch |

Details: [how the business works, step by step](delivery/client-guide.md), [engineering notes](delivery/engineering.md), [monitoring](delivery/observability.md), [recovery](delivery/backup-recovery.md), [access by route](access-03a-matrix.md).
