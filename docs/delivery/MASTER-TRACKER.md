# Master tracker

**Start here.** Updated 2 Jan 2027. One page for status, plan, pull requests and decisions. Only the Lead (Claude) edits it.

| Need | The one place |
|---|---|
| Status, plan, decisions | This page |
| Every issue | [ISSUES.md](ISSUES.md) |
| How the business works, for the client | [client-guide.md](client-guide.md) |
| Every test run | [TEST-LOG.md](TEST-LOG.md) |
| How the system is built, and its rules | [ARCHITECTURE.md](../ARCHITECTURE.md) |
| Details of one change | Its pull request |

## 1. Now

| Item | State |
|---|---|
| Live version | See `/api/version`. #134 demo and #135 matching are the newest |
| Launch | **On hold.** The client has [10 questions](client-guide.md#open-questions) to answer |
| Backup | **None verified.** Railway shows no backups on the current plan (BUG-145) |
| Database | 3.8 GB of 4.7 GB, 76% |
| Gate | Code checks run every test on each pull request. `main` accepts only a pull request with green checks |
| Monitoring | Sentry reports faults and emails them. Free plan after the trial |

## 2. Plan

The client's requirements of 31 December are the plan now. Shiva keeps the workbook with every requirement and its state. The table below it is the older plan, kept for its open tests.

| Requirements step | What | State |
|---|---|---|
| 1 to 3 | Small fixes, leads, alerts | Live (#128 to #131) |
| 4 | Transfers, branch request | Live (#132). New roles, rights and settings are next |
| 5 | Profiles, paused students, lists by country | To do, scores by part done in #135 |
| 6 | Fill missing university facts | To do |
| 7 | University matching | #135 |
| 8 | Counselor search | On hold, Shiva |
| 9, 10 | Scholarships, WhatsApp button | To do |


| Step | What | State |
|---|---|---|
| 0 | Monitoring and safety | Live. Backup still missing |
| 1 | Branches and dates | Live. Old records without a branch wait for the backup |
| 2 | Sign-in and sign-up | Live. Shiva tests sign-up of a converted lead |
| 3 | Public website | Live. Country pages, contact form and search fixed in #98 |
| 4 | Documents and checklists | Live. Real country lists wait for Rajesh |
| 5 | Applications | Live |
| 9 | Staff admin and HR | Live. Real clicks by staff still to be tested |
| 7 | Notifications and chat | Live. Sound and WhatsApp on real phones still to be tested |
| 8 | Leads and calls | Live in #96. Real calls by staff still to be tested |
| 6 | Universities | Search and speed live in #100. Merging duplicates needs the backup |
| 10 | Student screens | Live in #97 and #99. Real phones and a new app build still to come |
| 11 | Structure clean-up: split `core.mjs`, one portal kit, old branches | After launch |

## 3. Pull requests

The pull request that carries this page: #124, staff test reports.

Merged since 23 Dec:

| PR | Main | What |
|---|---|---|
| #72 | 8ad3760 | Recovery options, launch checklist |
| #73 | 11fe259 | Step 0, monitoring |
| #74 | a870698 | Step 1, branches, dates, transfer approval |
| #75 | 80b17a3 | Step 2, staff sign-in, converted sign-up, enquiry intake |
| #76 | f7f4dee | Step 4, documents and checklists |
| #77 | 6a39483 | Page not found for unknown student links |
| #78 | 7990f89 | Step 5, applications |
| #79 | 6e29af5 | Full sentences in document updates |
| #80 | 28b8c53 | Word uploads where allowed |
| #81 | 0514e72 | Removed unused code |
| #82 | b75ef16 | Collapsible Admin menu |
| #83 | fda5996 | Original public website with real search |
| #84 | e76e166 | Combined Admin staff, assignment and approval pages |
| #85 | 83fcf0b | Removed 33 unused packages |
| #86 | 86b8f71 | Removed two old Admin chat pages |
| #87 | 327382e | Approval count, clear error messages |
| #88 | 648c4b6 | Removed one-time scripts |
| #89 | e688ee8 | Every test runs in Code checks |
| #90 | 780286e | Step 9 part 1, staff permission checks |
| #91 | 86053d0 | Step 7, notifications and chat |
| #92 | 867bc24 | Offer reasons, quiet leads, branch names |
| #93 | 577b2ad | Edit staff profiles and lead contact details |
| #94 | this page | One tracker, issue list, test log and architecture page |
| #95 | afa19ec | Step 9 part 2, staff admin fixes |
| #97 | f04a173 | New student screens for phone and web, company logo |
| #98 | 480f5e5 | Public website fixes. Tests no longer clash over database extensions |
| #99 | 0383651 | Student page fixes found on live: levels, fees, order, wide screens, logo |
| #101 | 477ecfc | Counselor documents show their own countries |
| #96 | d5c4d84 | Step 8, leads and calls |
| #100 | 0ebca55 | Step 6, university search and speed |
| #102 | 844d7ce | Student phone: one sliding quick menu, and polish |
| #103 | f116df1 | Staff layout on phones |
| #108 | 18f643e | Offer answers, store preview, repeat document notices |
| #104 to #107 | aa352a5 | AI suggestions, branch privacy tests, password reset tests, workbook packages |
| #109 to #112 | 0364f21 | Duplicate and country scripts, faster pages, build tools |
| #113 | b844996 | Student phone: search, updates and me at the top |
| #115 | 78aabf0 | New student Home, smoother phone screens |
| #114 | a397669 | Database connections ready before the site takes visitors |
| #117 | c78ad3a | Staff round 2: phone layout, own dialog, retest faults |
| #116 | 0b1b50e | Fast first course search, lighter counselor inbox |
| #118 | 27b6742 | One phone number, +91 95021 27788 |
| #119 | a7a9e85 | Document for all my students, city not asked twice, name in approvals |
| #120 | eae0e3d | Logo opening in the phone app, first-time guide. App version 1.0.3 |
| #121 | 4458ecd | Note for counselor, plain words in the Timeline and Activity log, quiet hours in Indian time |
| #122 | cb28dba | One clear client guide, old architecture pages in the archive, problems of 27 Dec listed |
| #123 | 33c1d30 | Client feedback: sign-up, keyboard, marks, messages, undecided students, search. App version 1.0.4 |
| #124 | See GitHub | Staff test reports of 27 December: chat, document counts, suggestions, forms, reminders |

Earlier work: [tracker to 25 Dec](../archive/2026-12-delivery/master-tracker-to-2026-12-25.md) and [history](history.md).

## 4. How we work

| Who | Does | Never does |
|---|---|---|
| Shiva | Decides, approves every merge and every live data or setting change | |
| Claude (Lead) | Plans, reviews, tests, merges after Shiva's yes, checks live, edits these pages | Merges without a yes |
| Codex | Builds one step per branch and opens a pull request | Merges, deploys, edits these pages |
| Fable | Builds one part and returns a patch, which the Lead opens as a pull request | Merges, deploys, edits these pages |
| Vivek | Tests by hand and reports to the Lead | |
| Rajesh | Client content, approvals and paid plans | |

1. An issue is found. The Lead adds it to ISSUES.md with one number.
2. The Lead gives one builder one step with a clear end.
3. The builder opens a pull request. Test results go in its text, not in these pages.
4. Code checks must be green. The Lead reads the code, runs it with the other open pull requests and checks it in a browser.
5. Shiva says yes. The Lead merges, and the site deploys itself.
6. The Lead checks live, then updates ISSUES.md, TEST-LOG.md and this page in one change.

A change to the architecture needs a row in section 5 first.

## 5. Decisions

| Date | Decision | By |
|---|---|---|
| 2 Jan | A demo without a password: one link made by Super Admin, off by default, its own branch, made-up people only | Shiva |
| 2 Jan | Matching has one set of rules for student and staff. Not known is never shown as met. Partner decides only between equal courses and students do not see it | Shiva, from the requirements workbook |
| 1 Jan | A transfer always needs a reason. Same branch: the other person accepts. Other branch: the receiving Branch Head or Super Admin | Shiva |
| 30 Dec | New students sign up without a WhatsApp code while the app is tested. A Super Admin switch brings the code back, and it must be on before launch. A number that staff already have still needs the code | Shiva |
| 26 Dec | A student can say yes or no to an offer in the app. It is an answer to the counselor, who replies to the university and records the outcome (BUG-57) | Lead's proposal, approved by Shiva with #108 |
| 26 Dec | Phones have one quick menu button that slides anywhere. No bottom bar | Shiva |
| 26 Dec | Super Admin, Admin and Branch Head can edit staff phone and profile. Admin and Branch Head only for ordinary staff of their own branches | Shiva |
| 26 Dec | A page outside a role's menu shows only a message (BUG-41) | Lead, from the QA sheet |
| 26 Dec | One tracker, one issue list, one test log, one architecture page. Only the Lead edits them | Shiva |
| 25 Dec | No launch date. Gate, backup and live testing first, then steps 9, 7, 8 and 6 | Shiva |
| 25 Dec | The public website keeps its original design. University search uses the real catalogue | Shiva |
| 25 Dec | Student UI waits | Shiva |
| 24 Dec | Branch moves need approval by a Super Admin or the receiving Branch Head | Shiva |
| 24 Dec | Checklists are activated by hand. A new lead without a branch goes to Head Office, student work never does | Shiva |

Older decisions, with reasons: [tracker to 25 Dec](../archive/2026-12-delivery/master-tracker-to-2026-12-25.md#7-decisions-log-with-why). They still apply unless a newer row changes them.

## 6. Waiting for an answer

| From | What |
|---|---|
| Shiva or Rajesh | Backup: Railway Pro or Cloudflare R2 |
| Rajesh | Privacy and Terms, document lists per country, FAQ answers, closed universities, public claims |

## 7. What went wrong, and the rule it gave us

| Date | What | Rule |
|---|---|---|
| 26 Dec | A refusal test on live changed a QA application, because the refusal was missing. Restored the same minute, fixed in #92 | Test refusals on a local copy first |
| 25 Dec | Restoring the original public site brought two fixed issues back | After a restore, recheck every issue of that area |
| 25 Dec | GitHub skipped tests that need two branches | The gate must run every test, with none skipped |
| 25 Dec | Status was kept in many files and drifted apart | The five places at the top of this page, nothing else |
