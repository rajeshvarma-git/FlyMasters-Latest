# Monitoring: what we record and what we miss

Checked 24 Dec 2026 on `8ad3760`: code reading, a local copy with a stand-in Sentry receiver, and one live crash. The Sentry project itself was not opened. Setup steps are in [observability.md](../observability.md).

## Result

Sentry is connected on the live website, and a live crash was accepted. Of the 119 bugs not yet passed, Sentry sees or probably sees 3. After step 0 it should see about 30 more. The other 86 need tests, because nothing fails: the app does the wrong thing and answers OK.

| What goes wrong | Recorded today | State |
|---|---|---|
| Unhandled server fault | Sentry, with cause | Works |
| Handled server fault (about 128 places) | Sentry, route only, no cause | Weak, BUG-118 |
| Failed read turned into an empty list (78 places) | Nowhere | Missing, BUG-119 |
| Student or public page crash | Sentry | Works |
| Admin, Counselor or Telecaller crash | Nowhere | Missing, BUG-117 |
| Refused requests, 4xx | Railway log, with reference | Partly |
| Slow request | Sentry, if over 5% of all requests pass 3 s | Weak, BUG-121 |
| Failed WhatsApp code | Sentry | Works, also fires on ordinary refusals |
| Other failed messages, scheduled jobs | Delivery log or Railway log | Missing, BUG-120 |
| Wrong data, no error | Nowhere | Missing, BUG-122 |
| Uptime, backup, alert reaching a person | Not proved | Missing, BUG-123 |

Local proof: three tables were made unreadable in turn. Each time the Admin data answered 200, and Sentry received nothing. When a different read failed, Sentry received `api_failure` with no cause.

## New signals (step 0)

Add each name to `signals` in `src/shared/observability.mjs`, or it arrives as `runtime_error`. Send names and counts only. Never send personal data.

| Signal | When | Extra |
|---|---|---|
| `api_failure` | Any 5xx | Cause, scrubbed |
| `read_failed` | `readOr` used its fallback | Name of the read. Once per 5 minutes per name |
| `portal_crash` | A portal error screen opens | Portal |
| `slow_route` | 3 calls over 3 s on one route in 5 minutes | Route |
| `message_failed` | A WhatsApp message or reminder fails | Type |
| `job_failed` | A scheduled job fails or misses its time | Job |
| `refusal_spike` | One route refuses far more than usual in an hour | Route, status |
| `data_integrity` | A rule below is broken | Rule, count |

## Data rules, every 15 minutes

| Rule | Finds |
|---|---|
| Student work is in the student's branch | BUG-39 |
| Records sent to students have a date | BUG-44 |
| Leave has a branch | BUG-64 |
| Every open lead has a name and a valid phone | BUG-49 |
| A submitted application has a course and an intake | BUG-56, 82 |
| Launch countries have a published checklist with a required document | BUG-54, 100 |
| No quoted or blank university, no unknown course level | BUG-6, 86 |
| No active automation rule without a template | BUG-68 |
| No active staff or student in a closed branch | Closed branches |

Report a rule when its count rises, not on every run. Run the checks as light count queries, with a time limit.

## Alert rules

| Alert | Who | How fast |
|---|---|---|
| `/ready` fails twice | Shiva, on-call developer | At once |
| New crash, `api_failure`, `portal_crash` | On-call developer | 15 minutes |
| `data_integrity`, `read_failed` | On-call developer | Same hour |
| `message_failed`, `job_failed`, `slow_route` | On-call developer | Same day |
| Backup missed, database over 85% | Shiva | Same day |

An alert counts as set up only after a test alert reached the named person.

## Daily check during the first two weeks

New Sentry issues, "To route" list, documents waiting over 48 hours, failed messages, sign-up success, slowest routes and database size.
