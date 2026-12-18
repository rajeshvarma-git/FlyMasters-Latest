# QA174a59 reusable staff register

18 December 2026 · [Prior access audit](evidence.md#earlier-qa-access-observations) · Restricted to authorized QA use

These are existing synthetic staff aliases from the earlier 7c510a1 walkthrough. All five reached their intended roles in the 18 December access audit. The tabs closed, but server-side revocation remains unconfirmed. Hold live reuse pending the [dashboard read safety checks](evidence.md#dashboard-read-safety). No student, Admin or Super Admin login is supplied here.

| Key | Alias | Branch | Role | Check on reuse |
|---|---|---|---|---|
| AM-T | AmeTel | Ameerpet | Telecaller | Created AmeLead and AmeNext. Check own history and transfer visibility only |
| AM-C1 | AmeOne | Ameerpet | Counselor | Called and converted both. Check active access to AmeLead and restricted former caller history for AmeNext |
| AM-C2 | AmeTwo | Ameerpet | Counselor | Check current ownership and pre-conversion history for AmeNext |
| KO-T | KomTel | Kompally | Telecaller | Created, called and converted KomLead. Check former caller restrictions |
| KO-C1 | KomOne | Kompally | Counselor | Check active access to KomLead and branch boundaries |

## Reference assignments

| Case alias | Creator | Caller and converter | Assigned counselor observed | Follow-up |
|---|---|---|---|---|
| AmeLead | AM-T | AM-C1 | AM-C1 | Same counselor throughout conversion |
| AmeNext | AM-T | AM-C1 | AM-C2 | Reconcile retries, event counts and queue timing |
| KomLead | KO-T | KO-T | KO-C1 | Recheck sign-in warning and source display |

Case aliases are records, not login IDs. These branches are separate from the Hyderabad and Vizag disposable fixtures.

## Reuse procedure

1. Assign an owner and record the authorized environment, build and scope. Locate the existing identity through the approved private credential store. Keep credentials, personal details, tokens and OTPs out of Git and reports.
2. Verify alias, synthetic ownership, branch, effective role and active status before use. Stop on ambiguity or missing access. Record a blocker instead of creating replacements or resetting passwords.
3. Use a separate session per role. Compare observed assignments with the baseline before testing. Stop on real data or scope drift. Keep baseline cases intact. Live writes require explicit authorization and verified isolation of records, reporting, queues, file storage, notifications and outbound providers.
4. Sign out, close sessions and record redacted evidence. Escalate stale memberships or retirement to the account owner. Never delete shared cases as cleanup.

## 18 December 2026 · Earlier production audit at ee34431

| Alias | Role access | Visible cases or history |
|---|---|---|
| AmeTel | Telecaller confirmed | Empty queue, two handoffs. Admin URL denial inconclusive |
| AmeOne | Counselor confirmed | AmeLead only, former caller history for AmeNext |
| AmeTwo | Counselor confirmed | AmeNext only |
| KomTel | Telecaller confirmed | Empty queue, three history events, masked conversion |
| KomOne | Counselor confirmed | KomLead only |

Each counselor found their assigned case and neither of the other two. The later isolated tests used separate synthetic identities. No live accounts were used to verify the development fix.

## Run log template

Append one row per identity and run. Record a new baseline only after confirming an authorized change.

| Date and run | Environment and commit | Key | Owner | Scope and login result | Case and outcome | Evidence reference | Sign-out and next review |
|---|---|---|---|---|---|---|---|
| YYYY-MM-DD / run ID | pending | key | pending | unverified | pending | pending | pending |
