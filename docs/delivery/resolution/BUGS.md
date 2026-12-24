# Bug register

24 Dec 2026, tested on `8ad3760`. BUG-01 to BUG-95 are the QA chat's numbers. BUG-96 and above were added here. Numbers in `UAT-23DEC.md` are retired.

Rows marked "Given privately" are access or input rules. This repository is public, so their details are in the private Codex text.

## Step 0 Monitoring

We hear about a fault before a user reports it.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-117 | High | Open | Main Dev | A crash in the Admin, Counselor or Telecaller portal is never reported | Each of the three portals has its own error screen that catches the crash and tells nobody (admin/App.tsx, counselor/App.tsx, telecaller ErrorBoundary.tsx) | Use one shared error screen that reports to Sentry with the portal name and shows a reference | A test crash in each of the 5 portals appears in Sentry |
| BUG-118 | High | Open | Main Dev | Server errors reach Sentry without their cause | Handled errors are not passed on | One shared error helper: Sentry gets the cause, the person gets plain words and a reference | A forced error shows its cause in Sentry and plain words on screen |
| BUG-119 | High | Open | Main Dev | A failed read looks like an empty list | 78 server reads turn an error into an empty list. Proven: with 3 different tables unreadable, the Admin data still answered 200 and Sentry got nothing | One readOr() helper that logs and reports each failed read, and tells the page "could not load" | Break each table on a test copy: the page says "could not load" and Sentry gets one event |
| BUG-122 | High | Open | Main Dev | Wrong data raises no alert at all | Every alert is about errors. Nothing checks whether saved data is right | A check every 15 minutes that counts broken rules (wrong branch, missing date, no checklist, blank phone) and reports counts only | Each rule is broken once on a test copy and raises one alert |
| BUG-123 | High | Open | Shiva | Nobody is told when an alert arrives | The launch checklist still shows alert receipt, uptime and backup alerts as pending. No Sentry access from this chat | Set alert rules, uptime checks and a named person (steps on the Monitoring tab) | Shiva receives a test alert for server, web and Android |
| BUG-120 | Medium | Open | Main Dev | Failed WhatsApp messages, reminders and nightly jobs alert nobody | Failures are only written to the delivery log or the text log | Report message_failed and job_failed with the job name | A forced send failure and a forced job failure each raise one alert |
| BUG-121 | Medium | Open | Main Dev | One very slow page can stay hidden | The slow alert fires only when more than 5% of ALL requests in 5 minutes take over 3 seconds | Alert per route: 3 slow calls in 5 minutes, with the route name | The 10-second university call raises slow_route on a test copy |

## Step 1 Branches and dates

Every record sits in the right branch with its real date.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-39 | Blocker | Open | Main Dev | Student work is saved under the wrong branch, so the right Branch Head sees 0 | db.mjs files a record under Head Office when no branch is given. Shortlists, some notifications and WhatsApp chats give none. "Change branch" moves only the student row | Look up the student's branch on every save, never guess. Move all related records together. Dry-run list for old records | Two-branch test: create, move, and both Branch Heads see exactly their own |
| BUG-43 | High | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-44 | High | Open | Main Dev | Every update shows the current time, and "Your branch" says Not available | postgres.ts sends only the data field. created_at and branch_id are separate columns, and the app fills a missing date with "now" | Send both columns. Never replace a missing date with today | An old update keeps its real date after 3 reloads, and the branch name shows |
| BUG-64 | High | Open | Main Dev | Branch Heads cannot see counselor leave requests | counselor.mjs saves leave with no branch | Save the counselor's branch, as the telecaller route does | Leave shows for the right Branch Head only |
| BUG-96 | High | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-105 | High | Open | Main Dev | "Change branch" moves a student at once, with no approval | A second path skips the approval that "Transfer work" uses | One path. Super Admin or the receiving Branch Head approves, and the Super Admin is always told | Nothing moves while pending or declined. Two approvals at once: first wins |
| BUG-40 | Medium | Open | Main Dev | A branch move removes the counselor and the student is not told | The move clears the owner silently | Tell the student and list it under recent handovers | Student sees one message after a move |
| BUG-42 | Low | Open | Main Dev | The timeline shows long branch IDs | IDs are printed instead of names | Show branch names | Timeline shows names only |

## Step 2 Sign-in and sign-up

Everyone who should get in can get in, and stays in.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-48 | High | Open | Main Dev | Staff are signed out on a normal reload | Not proven. Strongest lead: a sleeping tab refreshes its login the moment it wakes, and the reload races it | Make refresh safe to repeat for a few seconds. Record why a session ended | Reload during refresh, restart and laptop sleep all stay signed in |
| BUG-52 | High | Open | Main Dev | A person added by staff and converted can never sign up | studentAuth.ts refuses because the student record exists, though no login exists | Allow sign-up, and link after the WhatsApp code on the phone already on file | Right phone gets in, wrong phone refused, existing login refused |
| BUG-05 | Medium | Retest | QA | Sign-up summary shows internal words | Fixed in #71 | Retest with a new sign-up | Plain words only |
| BUG-27 | Medium | Open | UI | A typed email jumps into the WhatsApp box on Sign Up | Both tabs share one value | Carry it over only if it is a phone number | Email never appears in the phone box |
| BUG-28 | Medium | Open | UI | Sign-in looks as if only a phone number works | The +91 box always shows | Show the country code only when the text looks like a phone number | Email and phone both sign in on a phone screen |
| BUG-67 | Medium | Open | Main Dev | Chrome fills a saved login into Create account | Autofill is allowed on admin forms | Turn it off on Create account, Reset password and Give login | Fields open empty in Chrome |
| BUG-78 | Medium | Decision | Shiva | Date of birth is marked required but not checked | No check on page or server | Decide: enforce it, or remove the star | Page and server agree |
| BUG-53 | Low | Open | UI | No Sign in button after a password reset, and wrong wording | Missing button and fixed text | Add the button. Say "Wrong phone, email or password" | Shown after a real reset |

## Step 3 Public website

A visitor can search, read the policies and send an enquiry.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-20 | Blocker | Waiting | Client | Privacy and Terms say "Draft placeholder" | Rajesh has not approved the text | Rajesh approves, then publish and rebuild the Android app | Approved text live on both pages |
| BUG-22 | Blocker | Open | UI | One letter in the public university search breaks the page | Universities.tsx reads a missing city as text. 9 universities have no city | Treat missing values as empty text, on every filter and card | Search works with a university that has no city |
| BUG-19 | High | Open | UI | Country pages say "Country Not Found" | The countries table has 0 rows | Link to the university list for that country until content exists | All 11 countries open something useful |
| BUG-23 | High | Open | UI | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-25 | High | Open | Main Dev | The contact form saves nothing | It only opens the visitor's email app | Save it as a lead through the normal route, with a limit per visitor | Form entry appears in Leads under "To route" |
| BUG-38 | High | Open | UI | Degree, field and budget filters have no data behind them | The page reads an old courses table with 0 rows | Hide these filters now. They come back with the new search in step 6 | No empty filter on the page |
| BUG-90 | High | Open | UI | "Rank #1" and "Rank #2" are test values shown to the public | Test rows from Nepal | Hide any rank with no source and year | No unsourced rank on the page |
| BUG-21 | Medium | Open | UI | Page says 25+ countries and 500+ partners. The catalogue has 11 countries | Fixed text | Use real counts | Numbers match the database |
| BUG-26 | Medium | Open | UI | Visitor chat has nowhere to type | Text promises a chat that is not there | Say "Sign in to chat" with Sign in and WhatsApp buttons | Both buttons work signed out |
| BUG-83 | Medium | Waiting | Client | No FAQ answers for contact, office hours or fees | Not supplied. The site shows two different office timings | Rajesh confirms the answers, Super Admin adds them | Advisor answers 3 common questions from FAQs |
| BUG-94 | Medium | Open | UI | Travel page makes claims nobody has proved | Fixed marketing text beside "No packages found" | Remove the claims and show one "Ask us" button | No unproven claim on the page |
| BUG-112 | Low | After launch | UI | Student site looks like a stretched phone on a laptop | One narrow column | Side menu and two columns on wide screens | Approved design, after launch |

## Step 4 Documents and checklists

Ask, upload, check and approve, with no dead end.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-51 | High | Retest | Main Dev | Documents are requested while uploads look locked | QA saw a lock. My test on a copy could upload requested documents | Retest first. Then unlock only the requested documents in the same action | Request, then upload at once as the student |
| BUG-54 | High | Waiting | Client | Real document lists are missing. 8 countries use a QA list with only a Resume | Setup, not code | Rajesh gives lists per country and level. Warn when a country has none | 11 countries have a real list |
| BUG-74 | High | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-100 | High | Open | Main Dev | A checklist can be published with nothing required, or twice for one country | No check at publish | Need at least one required document. Warn if a live list exists | Both cases refused or warned |
| BUG-31 | Medium | Open | Main Dev | The checklist dropdown is empty with no reason | Nothing published for that country | Say what is missing and who can add it | Reason shown |
| BUG-34 | Medium | Open | Main Dev | One document has two different statuses | Two screens work it out separately | One shared status | Same word on both pages |
| BUG-104 | Medium | Open | Main Dev | Checklist country is typed by hand | Free text | Choose from the catalogue countries | No free text |
| BUG-14 | Low | Open | Main Dev | After a re-upload the counselor sees the first file's time | Uses the first version | Use the newest version | Times match on both sides |
| BUG-85 | Low | Open | Main Dev | A New Zealand document says "All countries" to the counselor | Country not read | Show its countries | Correct label |

## Step 5 Applications and journey

Student and counselor see the same true status.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-93 | High | Open | UI | My list ignores the student's ranking | The list sorts by newest, not by rank | Sort by rank everywhere | Matches, My list and the counselor show the same order |
| BUG-124 | High | Open | UI | Home says "You have completed the application journey" while another application is open | Journey.tsx marks it done when ANY application is accepted (QA calls this UI-15) | Name each application and its state. "Completed" only when none is open | One accepted plus one submitted shows both |
| BUG-30 | Medium | Open | Main Dev | Accepted offers vanish from the counselor's default view | Counted as closed | Keep accepted offers in Active | Visible by default |
| BUG-55 | Medium | Open | UI | "Add" is the button for consent | Unclear wording | "Yes, apply for me" and "No, thanks" | Same words on both sides |
| BUG-56 | Medium | Open | Main Dev | An application can be submitted with no intake | No check | Require it on page and server | Refused without intake |
| BUG-57 | Medium | Decision | Shiva | Student cannot accept or decline an offer in the app | Not built | Decide after launch. Counselor records it for now | Decision recorded |
| BUG-65 | Medium | Open | Main Dev | Admin Applications opens empty | Opens on an old status | Open on All active, with real filters | Count and list agree |
| BUG-81 | Medium | Open | Main Dev | "Not successful" can become "Offer received" with no reason | No rule on going back | Ask for a reason and record it | Reason saved in history |
| BUG-82 | Medium | Open | Main Dev | An application can be submitted with "Program not set" | No check, and students cannot save a course | Ask for the course at start, and refuse on the server | Submission without a course refused |
| BUG-125 | Medium | Open | UI | Students see raw codes such as counselor_approved in My list | System words printed | Plain words, and one spelling of counselor | No underscore on any student screen |
| BUG-126 | Medium | Decision | Shiva | Two ranked lists: My preferences and My list | Two features overlap | After BUG-93, keep one list. Decide which | One list after launch |
| BUG-80 | Low | Open | UI | My list says "put your favourite first" with no control | Arrows only on Matches | Add the same arrows | Reorder works in both |

## Step 6 Universities

One clean catalogue and one search for everyone.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-06 | High | Open | UI | USA universities appear twice, one is blank | 856 rows were imported with quote marks. They hold 55,341 bachelor's courses, so do NOT delete them | Fix the import, then MERGE rows on a copy. Shiva approves the dry run | 0 quoted names, no course lost |
| BUG-84 | High | Open | UI | A university page takes 9 to 11 seconds | It builds 189,899 courses before filtering | Read by university using the index that exists | Under 1 second on a full-size copy |
| BUG-86 | High | Open | UI | Bachelors and Masters filters miss most courses | Levels are stored under about 20 names | One list of 6 levels | USA Bachelors in Computer Science returns about 2,500 |
| BUG-87 | High | Open | UI | Normal searches return nothing | The whole text must sit in one field | One shared search that reads country, level and subject | The search table in the prompt passes |
| BUG-89 | High | Open | UI | Counselors scroll a list of 1,758 names | One dropdown, no search | One search box, filled from the student's profile | Find a course in under 10 seconds |
| BUG-127 | High | Open | UI | Safe, Good fit and Stretch are always empty. Canada + Masters took 67 seconds | No rating exists. Level is checked one card at a time (QA calls this UI-10) | Hide the fit tabs. Filter on the server | Canada + Masters in under 2 seconds |
| BUG-08 | Medium | Retest | QA | AI picks appear as the student's own choice | Fixed in #71 | Retest with a new sign-up | Labelled as suggestions |
| BUG-46 | Medium | Open | UI | "No universities added" when a search finds nothing | One message for two cases | "No results for ..." with Clear | Right message in each case |
| BUG-71 | Medium | Open | UI | No university search in Admin | Not built | Search the whole catalogue | Finds any university |
| BUG-88 | Medium | Open | UI | MIT, UCL and Oxford are not first | Sorted A to Z | Best match first | Each comes first |
| BUG-91 | Medium | Open | UI | Fee exists but the card says "Contact your counselor" | Card does not read it | Show the fee and course name | Card and Costs agree |
| BUG-103 | Medium | Waiting | Client | Closed or renamed universities are still offered (Brescia, Ryerson) | Old catalogue data | List likely cases for Fly Masters to confirm | Confirmed list applied after backup |
| BUG-128 | Medium | Open | UI | University page shows fees as a wall of numbers and the name twice | Old layout | Table of course, level, duration and fee | Readable at 360 px |
| BUG-70 | Low | Open | Main Dev | Empty university information can be published | No check | Refuse when nothing is added | Refused |
| BUG-92 | Low | Open | UI | American College Dublin is under UK | Data | Correct in the repair | Listed under Ireland |

## Step 7 Notifications and chat

Each alert arrives once, on time, and opens the right page.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-79 | High | Open | Main Dev | "Notes for counselor" never reach staff | No staff screen shows them | Show notes and scores on both staff pages. Passport stays hidden | Counselor sees the note after reload |
| BUG-97 | High | Open | UI | "New student document" opens the chat | The student app sends no page, so the server uses chat | Open Documents for that student. Check every type | Each type opens its own page |
| BUG-98 | High | Open | Main Dev | No popup or sound for new documents and messages | They skip the popup queue | Restore both for staff and students | Popup and sound once per person |
| BUG-99 | High | Open | Main Dev | Telecaller "Mark all read" comes back unread | The page sends an empty request and the server answers OK | Send the right request and refuse an empty one | Stays read after reload |
| BUG-113 | High | Open | UI | The keyboard covers the chat on Android | Layout ignores the keyboard | Keep the newest message and the box above it | Checked on two real phones |
| BUG-116 | High | Decision | Shiva | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-33 | Medium | Open | Main Dev | Budget differs between chat and profile | Unclear answers become "Not provided" | One shared text | Same on both |
| BUG-35 | Medium | Open | Main Dev | Chat header shows system words | Field names printed | Plain labels | None left |
| BUG-62 | Medium | Open | Main Dev | Delivery log is empty after WhatsApp codes | Codes are not logged | Log the result, never the code | Sent and failed both listed |
| BUG-101 | Medium | Open | UI | "Check your email for offer letters" leads nowhere | Email codes are off | Hide the card and page | Not shown while email is off |
| BUG-102 | Medium | Open | UI | Student search shows old chats before pages | Wrong order | Pages, documents, universities, chats | "application" shows the page first |
| BUG-129 | Medium | Open | UI | Popups cover the page header, and one update just says "done" | Placement and text | Move popups and write full sentences | Header readable |
| BUG-32 | Low | Not seen | QA | Chat details fill the panel | QA could not repeat it on a large window | Recheck on a small laptop | Checked |
| BUG-63 | Low | Open | Main Dev | Chat supervision shows an ID | Name missing | Show the name | Names only |

## Step 8 Leads and calls

Staff add, call and convert leads without wrong data.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-37 | High | Open | Main Dev | No "Add lead" button in Admin | The server supports it, the page does not | Add the form with the telecaller's fields | Walk-in saved in the right branch |
| BUG-60 | High | Open | Main Dev | Adding a status that exists wipes the real one | Save replaces on a name match | Refuse duplicates | "This status already exists" |
| BUG-36 | Medium | Open | Main Dev | Leads list says Unassigned though a telecaller owns it | Shows the counselor only | Show whoever owns it | Owner shown |
| BUG-49 | Medium | Open | Main Dev | Leads accept past dates, blank phones and "Narnia" | Checks differ per screen | One shared check per field, on page and server | Same refusal in every portal |
| BUG-50 | Medium | Open | Main Dev | Degree is typed in a browser popup | window.prompt | Dropdown before Convert | No popup |
| BUG-73 | Medium | Open | Main Dev | Removing a counselor ignores their open leads | Counts students only | Count leads too and move them first | Warned with numbers |
| BUG-75 | Medium | Open | Main Dev | Call history before handover has no caller or time | Read from note text | Read from call records | Name and time shown |
| BUG-77 | Medium | Open | Main Dev | Destination says "Not provided" though a country was given | Two screens read different fields | One shared function | Same in both |
| BUG-111 | Medium | Open | Main Dev | A badly typed follow-up date gives a server error | No check before saving | Refuse with a clear message | 400 with a message, not 500 |
| BUG-47 | Low | Open | Main Dev | Phone error shows far from the field | Placement | Beside the field | Seen beside it |
| BUG-72 | Low | Open | Main Dev | One call shows three times | Three records | One entry | One line per call |
| BUG-76 | Low | Open | Main Dev | A reassigned lead says "Timeline unavailable" | No reason given | "This lead was reassigned" | Message shown |

## Step 9 Staff admin and HR

Staff powers are limited, confirmed and named.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-69 | High | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-106 | High | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-107 | High | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-02 | Medium | Retest | QA | Telecaller name hidden in a narrow window | Fixed in #70 | Retest on a phone | Name visible |
| BUG-29 | Medium | Open | Main Dev | Student profile hides the left menu | Full-screen overlay | Open inside the page | Menu visible |
| BUG-45 | Medium | Open | UI | A wrong student address shows a blank page | No catch-all page | "Page not found" with a Home link | Shown |
| BUG-59 | Medium | Open | Main Dev | Leave can end before it starts | No check | Refuse, and count days on the server | Refused |
| BUG-66 | Medium | Open | Main Dev | Approvals show IDs, not names | Names not loaded | Name, link and reason | Approver sees who |
| BUG-68 | Medium | Open | Main Dev | A rule can be on with no message | No check | Refuse until a template is chosen | Refused |
| BUG-108 | Medium | Open | Main Dev | Access or input rule to tighten | Given privately | Given privately | Allowed and refused cases both tested |
| BUG-109 | Medium | Open | Main Dev | Deletion is confirmed only by email, which is off | One channel | Use WhatsApp when email is off | Student gets one message |
| BUG-41 | Low | Open | Main Dev | A refused page still shows its form | Form loads first | Show only the message | Form hidden |
| BUG-58 | Low | Open | Main Dev | List is old after Undo | Not refreshed | Refresh | Correct at once |
| BUG-61 | Low | Open | Main Dev | A used branch code is changed silently | Code adjusted | Say it is used | Message shown |
| BUG-110 | Low | Open | Main Dev | Staff Leads tabs break words at 360 px | Narrow tabs | Let tabs scroll | Whole words |

## Step 10 Student screens on phones

Every student screen reads well on a small phone.

| Bug | Severity | Status | Who | What happens | Cause | Fix | Passes when |
|---|---|---|---|---|---|---|---|
| BUG-95 | High | Fix ready | UI | Words break on every phone, 320 to 430 px | One phone rule squeezes links, another splits words anywhere | Apply the tested patch: 95 broken words down to 0 | 0 broken words at 5 widths and large text |
| BUG-114 | High | Open | UI | Uneven spacing, typed ticks and arrows, mixed fonts | Styles set per page | One icon set, one spacing and type scale | Side by side check of 8 screens |
| BUG-115 | Medium | Open | UI | Android status bar is purple and Load more is hard to read | Old colour in native.ts and manifest.json | Use the app colours | Seen in the new APK |
| BUG-130 | Medium | Open | UI | The floating menu offers Travel to students | Public menu reused | Student shortcuts only | No public links when signed in |
| BUG-131 | Medium | After launch | UI | No "Ask advisor" button on every page | Not built. Chat is in the bottom bar | Add after launch | Approved design |
| BUG-133 | Medium | After launch | UI | Play Store reviewer preview stops at sign-in | Preview has no user ID | Fix before the January store upload | Preview opens |
| BUG-132 | Low | After launch | UI | Preference chips fill the top of Home | Always open | Collapse them | Closed by default |

## Fixed and passed live

| Bug | What it was |
|---|---|
| BUG-01 | Counselor with 0 students showed 100% |
| BUG-03 | City missing on the profile |
| BUG-04 | IELTS and completion year lost after sign-up |
| BUG-07 | Search ignored course names (wider search work is BUG-87) |
| BUG-09 | Counselor assignment refused across branches |
| BUG-10 | Call history had no caller name |
| BUG-11 | Admin page could not load after a deploy |
| BUG-12 | Student signed out by staff tabs |
| BUG-13 | AI answered after the counselor |
| BUG-15 | Status dropdown cut off |
| BUG-16 | Approved Resume did not count for a new country |
| BUG-17 | Same popup on every page load |
| BUG-18 | Deletion request had no name |
| BUG-24 | Password reset not available (WhatsApp turned on 24 Dec) |
