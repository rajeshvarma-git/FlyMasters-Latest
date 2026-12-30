> Written on 23 Dec for version `fcbfbcd`. The checks still apply. The current version, app build and open problems are in the [tracker](MASTER-TRACKER.md) and [issues](ISSUES.md).

# FlyMasters launch decision

23 Dec 2026 · Web and signed Android APK · Production baseline fcbfbcd · **HOLD**

Shiva makes the final release decision. A code pass, HTTP 200 or successful build does not establish business acceptance. Record time, reviewer and evidence for each outstanding row. Do not record passwords, private keys or student data.

| Check | Owner | Evidence and status | Required sign-off |
|---|---|---|---|
| Release identity | Main Dev | Verified GitHub main fcbfbcd, PRs #70 and #71 merged. Deployment reported by release lead. | Reconfirm SHA after any later release. |
| Head Office and branches | Founder | Public API returned three branches with id, name and city. Routing tested locally. | Confirm real branches and one active Head Office, test chosen and Not sure signup, review To route. |
| Admin memberships | Super Admin | Coverage check implemented. Live assignments unknown. | Check every Admin, temporary global override and both branch memberships. Resolve missing access before restricting. |
| Database backup and capacity | Shiva and infrastructure owner | **Blocking.** Last recorded usage 3.5 GB of 4.7 GB. No verified recovery point supplied. | Choose backup service, confirm free space, take backup, record ID and time, verify restore in isolation including app_storage. Confirm retention and recovery owner. |
| Document repair | Release lead | Waiting for verified backup. | Dry run first. Review mismatches and obtain separate approval before any repair. Record outcome or evidence that none is needed. |
| QA cleanup | Release lead and Shiva | Waiting for verified backup. | Review preview and selected IDs, protect real users, get explicit approval, then recheck totals. |
| Staff accounts | Founder | Pending live review. | Confirm real roster, roles, branch access and removal of temporary signup access. |
| Student Android | QA | [Signed build](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51244852128) verified locally for fcbfbcd, 1.0.2 (3). | Install on two real phones. Test login, OTP, chat, uploads, recovery and reopen. Rebuild and retest if student code changes. |
| Signing backup | Shiva | Local encrypted copy matched. OneDrive sync unconfirmed. | Verify independent recoverable copy and password custody. |
| Full journey | QA and client | Integrated production acceptance pending. | Both branches, signup and referral, OTP, resume, match, call, conversion, transfer, history, checklist, file rejection and replacement, approval, consent, submission and offer. Verify counts and alerts. |
| Cross-branch privacy | QA | Local isolation evidence only. | Verify HYD and VZG in both directions, staff roles, direct links, exports, former owners, partner restrictions and Super Admin. |
| WhatsApp code at sign-up | Super Admin | Off while testing (30 Dec). | Turn on "WhatsApp code for new students at sign-up" in Controls & activity before real students start. Test one real sign-up with a code. |
| Password recovery | Main Dev and QA | FINAL-LAUNCH development checks only. | Test disabled options, approved email and WhatsApp delivery on controlled accounts, expiry, reset and sign-in. |
| Search | Student QA | Server match tests local. | Verify displayed programme for a field search and university-only match without label. |
| Monitoring | Operations | Public /health and /ready returned 200. Alert receipt pending. | Confirm Sentry server, web and Android events, uptime and backup alerts, named on-call recipient and 48-hour watch. |
| CSP | Operations | Report-only observed. Keep for launch. | Review Sentry CSP reports and server violation logs for one week after launch. Confirm ingestion and resolve violations before approved enforcement. |
| Privacy and terms | Client and legal adviser | /privacy, /terms and /delete-account returned 200. Content approval pending. | Verify rendered content, retention, contact inbox, disclosures, deletion flow and public claims. |
| Dependencies | Main Dev and release reviewer | npm audit --omit=dev reported three high (axios, exceljs, unzipper), two moderate and zero critical. Full install reported one critical including development dependencies. | Triage package exposure and record disposition before sign-off. No automatic upgrades. |
| Capacity and rollback | Operations | Prior LAUNCH-A evidence only. | Confirm p95 under 1 s and errors below 1% at 50 users. Record known good SHA and rollback procedure. |
| Production setup | Founder and QA | Pending live review. | Verify public content, branch contacts, FAQ answers and catalogue, then smoke test all portals and download link. |
| Release regression | QA lead | Pending candidate checks. | Quick regression A–O, no unresolved blockers or highs, rollback owner and candidate SHA recorded. |
| Client UAT | Rajesh and Shiva | Pending. | Record 25-step UAT, exceptions, client signature and final go/no-go time. |

Store publication and iOS are outside this launch. No production operation is authorized by this checklist.
