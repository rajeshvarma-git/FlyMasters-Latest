# Issues

Every known issue, once. Updated 29 Dec 2026 against main `33c1d30` (#123).

Only the Lead (Claude) edits this file. Everyone else reports an issue in chat or in the pull request. Access and security issues are described in general words here, because this repository is public.

| Status | Meaning | All | Blocker or High |
|---|---|---|---|
| Open | Not started, or not finished | 3 | 2 |
| Recheck | May have changed. Check again | 0 | 0 |
| In review | Built and in an open pull request | 0 | 0 |
| Waiting | Needs something from a person | 7 | 3 |
| Decision | Needs an answer | 0 | 0 |
| On hold | Part of the student UI work | 0 | 0 |
| Fixed, on live | Merged and tested automatically. Not checked by hand on live | 124 | 33 |
| Fixed, checked on live | Merged and seen working | 46 | 21 |
| After launch | Planned for later | 0 | 0 |
| **Total** | | **180** | **59** |

## Step 0 · Monitoring and safety

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-145 | Blocker | Open | No verified database backup. A restore has never been tested | Choose Railway Pro or Cloudflare R2, then restore once |
| BUG-117 | High | Fixed, on live | A crash in the Admin, Counselor or Telecaller portal is never reported | #73. Each portal not crashed on live |
| BUG-119 | High | Fixed, on live | A failed read looks like an empty list | #73 |
| BUG-120 | Medium | Fixed, on live | Failed WhatsApp messages, reminders and nightly jobs alert nobody | #73 |
| BUG-121 | Medium | Fixed, on live | One very slow page can stay hidden | #73 |
| BUG-118 | High | Fixed, checked on live | Sentry says a request failed but not why, and staff see raw database text | #73 |
| BUG-122 | High | Fixed, checked on live | Wrong data raises no alert at all | #73 |
| BUG-123 | High | Fixed, checked on live | Nobody is told when an alert arrives | Alert email arrived 26 Dec |
| BUG-146 | Medium | Fixed, checked on live | GitHub skipped the two-branch tests | #89 |

## Step 1 · Branches and dates

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-137 | High | Waiting | Five documents and one leave request on live have no branch (saved before the Step 1 fix) | Needs a verified backup first |
| BUG-43 | High | Fixed, on live | Attendance did not follow branch rules | #74. Not checked on live |
| BUG-64 | High | Fixed, on live | Branch Heads cannot see counselor leave requests | #74. Not checked on live |
| BUG-96 | High | Fixed, on live | A document request for all students did not follow branch rules | #74. Not checked on live. "All my students" in all countries now reaches every student of that counselor (Round 3) |
| BUG-40 | Medium | Fixed, on live | A branch move removes the counselor and the student is not told | #74. Not checked on live |
| BUG-134 | Medium | Fixed, on live | Network alerts were sent when a person simply changed page | #74 |
| BUG-42 | Low | Fixed, on live | The timeline shows long branch IDs | #92 |
| BUG-39 | Blocker | Fixed, checked on live | Student work is saved under the wrong branch, so the right Branch Head sees 0 | #74 |
| BUG-09 | High | Fixed, checked on live | Counselor assignment refused across branches | Passed in the 23–24 Dec QA |
| BUG-44 | High | Fixed, checked on live | Every update shows the current time, and "Your branch" says Not available | #74 |
| BUG-105 | High | Fixed, checked on live | "Change branch" moves a student at once, with no approval | #74 |

## Step 2 · Sign-in and sign-up

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-78 | Medium | Fixed, on live | Date of birth is marked required but not checked | #97. The new screens do not ask for it at sign-up or mark it required. It is optional under Passport and marks |
| BUG-05 | Medium | Fixed, on live | Sign-up summary shows internal words | #97. |
| BUG-27 | Medium | Fixed, on live | A typed email jumps into the WhatsApp box on Sign Up | #97. |
| BUG-28 | Medium | Fixed, on live | Sign-in looks as if only a phone number works | #97. |
| BUG-53 | Low | Fixed, on live | No Sign in button after a password reset, and wrong wording | #97. |
| BUG-52 | High | Fixed, on live | A person added by staff and converted can never sign up | #75. Shiva will test on live |
| BUG-04 | High | Fixed, checked on live | IELTS and completion year lost after sign-up | Passed in the 23–24 Dec QA |
| BUG-12 | High | Fixed, checked on live | Student signed out by staff tabs | Passed in the 23–24 Dec QA |
| BUG-24 | High | Fixed, checked on live | Password reset not available (WhatsApp turned on 24 Dec) | Passed in the 23–24 Dec QA |
| BUG-48 | High | Fixed, checked on live | Staff are signed out on a normal reload | #75 |
| BUG-03 | Medium | Fixed, checked on live | City missing on the profile | Passed in the 23–24 Dec QA |
| BUG-67 | Medium | Fixed, checked on live | Chrome fills a saved login into Create account | #75 |

## Step 3 · Public website

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-19 | High | Fixed, checked on live | Country pages say "Country Not Found" | #98 |
| BUG-23 | High | Fixed, checked on live | An internal panel shows on the home page after sign-in | #98 |
| BUG-25 | High | Fixed, on live | The contact form saves nothing | #98 |
| BUG-26 | Medium | Fixed, on live | Visitor chat has nowhere to type | Retested on a local copy, gone |
| BUG-20 | Blocker | Waiting | Privacy and Terms say "Draft placeholder" | Rajesh |
| BUG-21 | Medium | Waiting | Page says 25+ countries and 500+ partners. The catalogue has 11 countries | Rajesh |
| BUG-83 | Medium | Waiting | No FAQ answers for contact, office hours or fees | Rajesh |
| BUG-94 | Medium | Waiting | Travel page makes claims nobody has proved | Rajesh |
| BUG-38 | High | Fixed, on live | Degree, field and budget filters have no data behind them | #83 uses the real catalogue. One badly named degree option is part of BUG-86 |
| BUG-22 | Blocker | Fixed, checked on live | One letter in the public university search breaks the page | #83 |
| BUG-90 | High | Fixed, checked on live | "Rank #1" and "Rank #2" are test values shown to the public | #83 |
| BUG-112 | Low | Fixed, on live | Student site looks like a stretched phone on a laptop | #97. |

## Step 4 · Documents and checklists

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-85 | Low | Fixed, on live | A New Zealand document says "All countries" to the counselor | #101 |
| BUG-54 | High | Waiting | Real document lists are missing. 8 countries use a QA list with only a Resume | Rajesh |
| BUG-152 | Low | Fixed, on live | "New document needed" is sent for a document the student already sent or has approved | #108. Found on live, 26 Dec |
| BUG-100 | High | Fixed, on live | A checklist can be published with nothing required, or twice for one country | #76. Automated tests only |
| BUG-31 | Medium | Fixed, on live | The checklist dropdown is empty with no reason | #76. Automated tests only |
| BUG-155 | Medium | Fixed, on live | Admin is shown Country checklists and Status words, but only a Super Admin can save them | Staff round 2, 26 Dec |
| BUG-156 | Medium | Fixed, on live | After a checklist is activated, nothing tells the counselor where to open uploads | Staff round 2, 26 Dec |
| BUG-16 | High | Fixed, checked on live | Approved Resume did not count for a new country | Passed in the 23–24 Dec QA |
| BUG-51 | High | Fixed, checked on live | Documents are requested while uploads look locked | #76 |
| BUG-74 | High | Fixed, checked on live | File checks on upload needed tightening | #76. Wrong type, over-size file and other folder refused |
| BUG-34 | Medium | Fixed, checked on live | One document has two different statuses | #76 |
| BUG-104 | Medium | Fixed, checked on live | Checklist country is typed by hand | #76 |
| BUG-14 | Low | Fixed, checked on live | After a re-upload the counselor sees the first file's time | #76 |

## Step 5 · Applications

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-57 | Medium | Fixed, on live | Student cannot accept or decline an offer in the app | #108. The student answers yes or no. The counselor replies to the university and records the outcome |
| BUG-126 | Medium | Fixed, on live | Two ranked lists: My preferences and My list | #97. One list now, My list |
| BUG-151 | Medium | Fixed, on live | Changing the order in My list can be refused for courses saved long ago | #102 |
| BUG-93 | High | Fixed, on live | My list ignores the student's ranking | #97. |
| BUG-162 | Low | Fixed, on live | The counselor's cards are not in the student's order until Show ranking is pressed | Round 3, 26 Dec |
| BUG-124 | High | Fixed, on live | Home says "You have completed the application journey" while another application is open | #97. |
| BUG-55 | Medium | Fixed, on live | "Add" is the button for consent | #97. |
| BUG-125 | Medium | Fixed, on live | Students see raw codes such as counselor_approved in My list | #97. |
| BUG-80 | Low | Fixed, on live | My list says "put your favourite first" with no control | #97. |
| BUG-81 | Medium | Fixed, on live | "Not successful" can become "Offer received" with no reason | #78 and #92 |
| BUG-15 | Medium | Fixed, checked on live | Status dropdown cut off | Passed in the 23–24 Dec QA |
| BUG-30 | Medium | Fixed, checked on live | Accepted offers vanish from the counselor's default view | #78 |
| BUG-56 | Medium | Fixed, checked on live | An application can be submitted with no intake | #78 |
| BUG-65 | Medium | Fixed, checked on live | Admin Applications opens empty | #78 |
| BUG-82 | Medium | Fixed, checked on live | An application can be submitted with "Program not set" | #78 |

## Step 6 · Universities

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-06 | High | Open | USA universities appear twice, one is blank | 856 quoted names. Merge after the backup, do not delete |
| BUG-84 | High | Fixed, on live | A university page takes 9 to 11 seconds | #100 |
| BUG-86 | High | Fixed, on live | Bachelors and Masters filters miss most courses | #100 |
| BUG-87 | High | Fixed, on live | Normal searches return nothing | #100 |
| BUG-89 | High | Fixed, on live | Counselors scroll a list of 1,758 names | #100 |
| BUG-127 | High | Fixed, on live | Safe, Good fit and Stretch are always empty. Canada + Masters took 67 seconds | The groups were removed in #97 because there are no approved marks. Canada + Masters now takes 5.6 s on a cold start and about 10 ms after that, on local full-size data |
| BUG-163 | Medium | Fixed, checked on live | The first course search after a restart takes 6 to 8 seconds | #116. 0.17 seconds after the deploy |
| BUG-08 | Medium | Fixed, on live | AI picks appear as the student's own choice | #104 |
| BUG-71 | Medium | Fixed, on live | No university search in Admin | #100 |
| BUG-88 | Medium | Fixed, on live | MIT, UCL and Oxford are not first | #100 |
| BUG-91 | Medium | Fixed, on live | Fee exists but the card says "Contact your counselor" | #100 |
| BUG-70 | Low | Fixed, on live | Empty university information can be published | #100 |
| BUG-92 | Low | Open | American College Dublin is under UK | The importer is right. The saved record on live needs checking |
| BUG-143 | Low | Fixed, checked on live | Public search for a name with an apostrophe also lists colleges without that name | #98 |
| BUG-144 | Low | Fixed, on live | The same data warning is sent again after every deploy | #100 |
| BUG-103 | Medium | Waiting | Closed or renamed universities are still offered (Brescia, Ryerson) | Rajesh |
| BUG-46 | Medium | Fixed, on live | "No universities added" when a search finds nothing | #97. |
| BUG-128 | Medium | Fixed, on live | University page shows fees as a wall of numbers and the name twice | #97. |
| BUG-07 | High | Fixed, checked on live | Search ignored course names (wider search work is BUG-87) | Passed in the 23–24 Dec QA |

## Step 7 · Notifications and chat

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-148 | Low | Fixed, on live | Message and document popups do not follow the quiet hours and shift settings | #96 |
| BUG-149 | Medium | Fixed, checked on live | On a wide screen the student pages sit on the left. Closed applications come before the accepted offer. A fee per semester was called yearly | #99 |
| BUG-159 | Low | Fixed, on live | Home city is asked at sign-up and again in the first questions | Staff round 2, 26 Dec. Round 3: also for a lead added by staff |
| BUG-161 | Medium | Fixed, on live | The offer page says to read the offer letter, but shows none | Staff round 2, 26 Dec. It now says to ask the counselor for it |
| BUG-150 | Medium | Fixed, on live | On a phone the telecaller menu breaks words. The Branches and Partners pages slide sideways. Some staff labels take two lines | #103. The rest of the layout report follows |
| BUG-116 | High | Fixed, on live | What a telecaller sees after handover | Found again in the 26 Dec retest and corrected with the staff round 2 pull request. After handover: name, status and date only, plus the caller's own call history |
| BUG-154 | Medium | Fixed, on live | Each of the student's first answers reaches the counselor as a chat message | Staff round 2, 26 Dec. One notice now, when the student confirms |
| BUG-160 | Low | Fixed, on live | Staff history shows system words. Leave with wrong dates gives no message | Staff round 2, 26 Dec |
| BUG-113 | High | Fixed, on live | The keyboard covers the chat on Android | #97. Test on a real phone |
| BUG-101 | Medium | Fixed, on live | "Check your email for offer letters" leads nowhere | #97. |
| BUG-102 | Medium | Fixed, on live | Student search shows old chats before pages | #97. |
| BUG-32 | Low | Fixed, on live | Chat details fill the panel | #97. |
| BUG-79 | High | Fixed, on live | "Notes for counselor" never reach staff | #91. The student got a place to write it in #121 |
| BUG-97 | High | Fixed, on live | "New student document" opens the chat | #91 |
| BUG-98 | High | Fixed, on live | No popup or sound for new documents and messages | #91 |
| BUG-99 | High | Fixed, on live | Telecaller "Mark all read" comes back unread | #91 |
| BUG-33 | Medium | Fixed, on live | Budget differs between chat and profile | #91. An amount without a currency is now shown to the counselor too, with "currency not given" (staff round 2) |
| BUG-35 | Medium | Fixed, on live | Chat header shows system words | #91 |
| BUG-62 | Medium | Fixed, on live | Delivery log is empty after WhatsApp codes | #91 |
| BUG-129 | Medium | Fixed, on live | Popups cover the page header, and one update just says "done" | #79 fixed the wording. Popup position is on hold with student UI |
| BUG-138 | Medium | Fixed, on live | A WhatsApp message without a provider ID was shown as sent | #87 |
| BUG-147 | Medium | Fixed, on live | Old message popups piled up and kept sounding, and mute was ignored | Found in the review of #91 and fixed there |
| BUG-13 | Medium | Fixed, checked on live | AI answered after the counselor | Passed in the 23–24 Dec QA |
| BUG-17 | Medium | Fixed, checked on live | Same popup on every page load | Passed in the 23–24 Dec QA |
| BUG-63 | Low | Fixed, checked on live | Chat supervision shows an ID | #91 |

## Step 8 · Leads and calls

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-37 | High | Fixed, on live | No "Add lead" button in Admin | #96 |
| BUG-60 | High | Fixed, on live | Adding a status that exists wipes the real one | #96 |
| BUG-36 | Medium | Fixed, on live | Leads list says Unassigned though a telecaller owns it | #96 |
| BUG-49 | Medium | Fixed, on live | Leads accept past dates, blank phones and "Narnia" | #96 |
| BUG-50 | Medium | Fixed, on live | Degree is typed in a browser popup | #96 |
| BUG-73 | Medium | Fixed, on live | Removing a counselor ignores their open leads | #96 |
| BUG-75 | Medium | Fixed, on live | Call history before handover has no caller or time | #96 |
| BUG-77 | Medium | Fixed, on live | Destination says "Not provided" though a country was given | #96 |
| BUG-111 | Medium | Fixed, on live | A badly typed follow-up date gives a server error | #96 |
| BUG-47 | Low | Fixed, on live | Phone error shows far from the field | #96 |
| BUG-72 | Low | Fixed, on live | One call shows three times | #96 |
| BUG-76 | Low | Fixed, on live | A reassigned lead says "Timeline unavailable" | #96 |
| BUG-141 | Medium | Fixed, on live | No manager could correct the phone of a lead who has not signed up | #93 |
| BUG-164 | Medium | Fixed, on live | Quiet hours for alerts and automatic messages follow the server clock, not Indian time | #121 |
| BUG-165 | Low | Fixed, on live | The Super Admin's Activity log and the Timeline show stored codes and IDs | #121 |
| BUG-153 | Medium | Fixed, on live | The telecaller lead page slides sideways on a phone | Staff round 2, 26 Dec |
| BUG-157 | Medium | Fixed, on live | The status box goes back to the old status after a call is saved | Staff round 2, 26 Dec |
| BUG-158 | Low | Fixed, on live | The English test question accepts any text | Staff round 2, 26 Dec |
| BUG-136 | High | Fixed, checked on live | Quiet leads never turned cold, because the hourly check failed | #92. A quiet lead turned cold on live, 26 Dec |
| BUG-10 | Low | Fixed, checked on live | Call history had no caller name | Passed in the 23–24 Dec QA |

## Step 9 · Staff admin and HR

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-02 | Medium | Fixed, on live | Telecaller name hidden in a narrow window | Retested on a local copy, gone |
| BUG-69 | High | Fixed, on live | Changing a login role had no confirmation | #90 |
| BUG-106 | High | Fixed, on live | Attendance ownership check | #90 |
| BUG-107 | High | Fixed, on live | Closing a branch that still has people in it | #90 |
| BUG-59 | Medium | Fixed, on live | Leave can end before it starts | #90 |
| BUG-66 | Medium | Fixed, on live | Approvals show IDs, not names | #95 |
| BUG-68 | Medium | Fixed, on live | A rule can be on with no message | #95 |
| BUG-108 | Medium | Fixed, on live | Attendance date check | #90 |
| BUG-109 | Medium | Fixed, on live | Deletion is confirmed only by email, which is off | #95 |
| BUG-135 | Medium | Fixed, on live | Approvals and Recent handovers need names, links and an inline decline reason | #95 |
| BUG-142 | Medium | Fixed, on live | Leave dates showed one day early, and a decided request could be changed | #90 |
| BUG-58 | Low | Fixed, on live | List is old after Undo | #95 |
| BUG-61 | Low | Fixed, on live | A used branch code is changed silently | #95 |
| BUG-110 | Low | Fixed, on live | Staff Leads tabs break words at 360 px | #95 |
| BUG-140 | High | Fixed, checked on live | No manager could change a staff phone number or profile | #93. A real change is still to be made by Shiva |
| BUG-01 | Medium | Fixed, checked on live | Counselor with 0 students showed 100% | Passed in the 23–24 Dec QA |
| BUG-11 | Medium | Fixed, checked on live | Admin page could not load after a deploy | Passed in the 23–24 Dec QA |
| BUG-18 | Medium | Fixed, checked on live | Deletion request had no name | Passed in the 23–24 Dec QA |
| BUG-29 | Medium | Fixed, checked on live | Student profile hides the left menu | #95 |
| BUG-45 | Medium | Fixed, checked on live | A wrong student address shows a blank page | #77 |
| BUG-139 | Medium | Fixed, checked on live | The Approvals count left out branch moves | #87 |
| BUG-41 | Low | Fixed, checked on live | A refused page still shows its form | #95 |

## Step 10 · Student screens on phones

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-95 | High | Fixed, on live | Words break on every phone, 320 to 430 px | #97. |
| BUG-114 | High | Fixed, on live | Uneven spacing, typed ticks and arrows, mixed fonts | #97. |
| BUG-115 | Medium | Fixed, on live | Android status bar is purple and Load more is hard to read | #97. The phone app needs a new build |
| BUG-130 | Medium | Fixed, on live | The floating menu offers Travel to students | #97. |
| BUG-131 | Medium | Fixed, on live | No "Ask advisor" button on every page | Chat is in the menu on every page since #97 |
| BUG-133 | Medium | Fixed, on live | Play Store reviewer preview stops at sign-in | #108. Sign-in and all pages work with fictional data. Courses opens the real public list |
| BUG-132 | Low | Fixed, on live | Preference chips fill the top of Home | #97. Home no longer has them |

## Client feedback and staff testing · 27 December

Reported, not yet repeated by the Lead unless the note says so.

| Issue | Severity | Status | What happens | Note |
|---|---|---|---|---|
| BUG-166 | Blocker | Fixed, on live | A converted student cannot finish sign-up. The study-year question does not accept 2025 or "Not sure" | #123. Two profiles for one person when staff saved study details before sign-up. They are joined now, also for students who are already stuck |
| BUG-167 | High | Fixed, on live | On a Redmi Note 13 the keyboard hides what the student types | #123, app 1.0.4. Seen on Android 16, where the page no longer gets smaller for the keyboard. Checked on Android 14 and 16 |
| BUG-168 | Medium | Fixed, on live | Marks cannot be saved while no country is chosen | #123 |
| BUG-169 | Medium | Fixed, on live | The "Saved" message stays until it is closed by hand, also in My list | #123 |
| BUG-170 | Medium | Fixed, on live | The advisor treats "Not sure" as a country | #123 |
| BUG-171 | High | Fixed, on live | Document counts differ between screens, and a Branch Head does not see some older files | #124. Files saved without a branch (BUG-137) now follow the student's branch. Lists count files, the student page counts required documents |
| BUG-172 | High | Fixed, on live | Older chat messages differ between screens | #124. One Chat tab with the whole conversation and who wrote each message |
| BUG-173 | Medium | Fixed, on live | The same course can be suggested more than once | #124. Once per student, also after a double click. After a no it can be suggested again: client question 5 |
| BUG-174 | Low | Fixed, on live | Asked for: popular countries and Masters first, and a Search button beside Reset | #123 |
| BUG-175 | Medium | Fixed, on live | Counselor, Leads to call: the details form is shown again after each message | #124 |
| BUG-176 | Low | Fixed, on live | Telecaller, Add lead: two boxes for preferred countries | #124 |
| BUG-177 | Medium | Fixed, on live | The conversation link of a new person opens no chat | #124. It opens the empty chat |
| BUG-178 | Medium | Fixed, on live | Branch Heads see a staff transfer box they may not use, with 0 work | #124. Hidden for Branch Heads, as decided in rule 6 |
| BUG-179 | Low | Fixed, on live | Help explains conversion wrongly for managers. The dashboard shows no staff names | #124 |
| BUG-180 | Medium | Fixed, on live | A document reminder does not reach the student's chat | #124. At most once a day |
