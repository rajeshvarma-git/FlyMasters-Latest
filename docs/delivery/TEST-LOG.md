# Test log

One row for each test run, newest first. Only the Lead edits it. Details are in the pull request. Runs before 26 Dec are in [evidence.md](evidence.md), which is now closed.

## Automated runs

| Date | Version | Result | Also passed |
|---|---|---|---|
| 26 Dec | #90, #91, #92, #93 and #95 together, the same code as live `86053d0` | 1,441 of 1,441, none skipped | Type check, both builds |
| 26 Dec | #90 + #91 + #92 + #93 together | 1,422 of 1,422, none skipped | Type check. Both builds on #93 |
| 26 Dec | #90 + #92 together | 1,387 of 1,387 | Type check, build |
| 26 Dec | #90 | 1,385 of 1,385 | Type check, build |
| 25 Dec | #84 | 1,345 of 1,345 | Type check, both builds |
| 25 Dec | #78 | 1,320 of 1,320 | Type check, both builds |
| 25 Dec | #76 | 1,313 of 1,313 | Type check, both builds |
| 24 Dec | #74 | 1,290 of 1,290 | Type check, both builds |

## Checks by hand

| Date | Where | What | Result |
|---|---|---|---|
| 26 Dec | Live, 5 logins | After the five merges: version, Edit profile for the right staff, bad number refused, page refused to a Branch Head, names in chat supervision, counselor profile beside the menu, read-only phone, quiet lead turned cold, Sentry | Passed |
| 26 Dec | Local, 8 logins | #91 and #95: every page of Admin, Counselor and Telecaller opens. Transfer declined with a reason, one popup per upload, student popup, tabs at 360 px, branch codes | Passed after 6 small fixes |
| 26 Dec | Local, 4 roles | #93: edit staff as Super Admin, Admin and Branch Head. Bad and taken numbers refused. Counselor profile saves. Lead phone corrected. Phone width | Passed |
| 26 Dec | Live | Public home, country page, university search | BUG-19 and BUG-23 seen again. Rank test values are gone |
| 26 Dec | Live | Steps 0 to 5, table below | 14 passed, 5 issues, 2 not tested |
| 26 Dec | Local, 3 roles | #90: attendance, leave, branches, role changes in two branches | Passed |
| 25 Dec | Live | Start-up and portals after #83 to #89 | Passed |

## Live test of steps 0 to 5, 26 Dec, `648c4b6`

| Step | Checked | Result |
|---|---|---|
| 0 | Refusals show a clear message and a reference | Passed |
| 0 | A fault reaches Sentry and the alert email arrives | Passed |
| 1 | A Branch Head sees only their own branch | Passed |
| 1 | Update dates are real and stay the same, branch name shown | Passed |
| 1 | Branch move waits for approval, nothing moves early, the decision reaches the requester | Passed |
| 1 | Every student record has a branch | **Issue** BUG-137, old records |
| 1 | Timeline shows branch names | **Issue** BUG-42, fixed in #92 |
| 2 | Staff stay signed in after reload and overnight | Passed |
| 2 | Create account opens with empty fields | Passed |
| 2 | A lead added by a telecaller, converted, then signs up with a WhatsApp code | **Not tested.** Shiva will do it |
| 3 | Public site opens, search answers in under half a second | Passed |
| 3 | A search with an apostrophe | Passed after #98 |
| 3 | A country page opens, no debug panel when signed in | Passed after #98 |
| 10 | Student Home, Courses, My list, Documents, Applications and Me open with real records on a laptop | Passed after #97. **Issue** BUG-149 |
| 10 | Courses lists Bachelors, Applications shows the accepted offer first, wide pages are centred, new logo shows | Passed after #99 |
| 4 | Wrong file type, over-size file and another folder are refused | Passed |
| 4 | Request, upload, right branch, replacement: same time and status on both sides | Passed |
| 4 | A country that does not exist is refused | Passed |
| 4 | Publishing an empty checklist | **Not tested on live.** Automated tests cover it |
| 5 | Accepted offers stay in the counselor's active list | Passed |
| 5 | Admin Applications opens with records | Passed |
| 5 | Submit without course or intake, start without consent, undo without reason: refused | Passed |
| 5 | Leaving an accepted offer needs a reason | **Issue** BUG-81, fixed in #92 |
| Any | Sentry review | **Issue** BUG-136, fixed in #92 |

## Retest in two branches, 26 Dec, local copy of `0364f21`

| What | Result |
|---|---|
| Full journey, new lead to offer, Hyderabad (student accepts) and Vizag (student declines) | Passed. The counselor sees both answers |
| 91 issues marked "Fixed, on live" | 61 pass, 2 failed (BUG-116, BUG-33, both corrected), 10 need live services or a phone, 18 not checked |
| New faults | BUG-153 to BUG-162 |
| Second pass, `c78ad3a` | 91 issues: 76 pass, 1 fail (BUG-96, corrected), 9 need live services or a phone, 5 not checked (BUG-58, 79, 109, 147, 148) |
| Round 4, `eae0e3d` | The 5 left: BUG-58, 109, 147, 148 pass; BUG-79 failed, corrected in #121. BUG-96, 159 and the approvals name pass in two branches. In all: 81 pass, 10 need live services or a phone |

## Still to run

| Test | Needs | Who |
|---|---|---|
| Converted lead signs up with a WhatsApp code | An unused WhatsApp number | Shiva |
| Popup sound, Android keyboard and a real WhatsApp code after step 7 | A phone | Shiva, Vivek |
| Restore a backup | A working backup | Shiva, Lead |
| Android: install, upload, weak network, keyboard | Two phones | Vivek |
| iPhone Safari: sign in, chat, upload | An iPhone | Vivek |
| Ten people at once on full-size data | A copy of the database | Lead |
