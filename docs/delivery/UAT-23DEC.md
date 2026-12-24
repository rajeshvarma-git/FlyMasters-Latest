# UAT issue log, 23 December 2026

> **Superseded 24 Dec.** Use [resolution/BUGS.md](resolution/BUGS.md). The BUG numbers and batches below clash with the main list and are retired. Only "Must keep working" still applies.

Tested live at 8ad3760. Causes confirmed in code. Screenshots are kept outside this public repository.

## Must keep working

- **Student's order:** My list and the counselor's screen show the same universities in the same order.
- **Notifications:** Each type opens its own page for the right student, once per person, with popup and sound. Read notices stay read after a refresh.
- **Chat:** Student, AI and counselor messages arrive in order, and the AI stays quiet when staff replied.
- **Documents:** Accepted files stay locked, rejected files show the reason and Re-upload.
- **Applications:** Only the counselor changes status, and the student gets one matching update each time.
- **Shortlist:** Student choices and counselor picks stay separate, and consent comes before applying.
- **Leads and calls:** Staff can add a lead by hand. Assignment, transfer and conversion keep the full history and the owner.
- **Branches:** Staff see only their branches, and unplaced students appear in To route.
- **Side menu:** The left menu stays visible on every staff page, including student and lead profiles.
- **Sign-in:** Phone, email, WhatsApp code and Forgot password all work.
- **Matches:** Search, country, level and intake work together across the whole catalogue.
- **Android app:** Every change above also works in the installed app.

## Notifications

### BUG-19 · Old updates look new, including a false "Offer received"

Severity: High · Batch 1 · Status: Open

- Seen: You marked Brescia as submitted, and the student's Updates page showed "Offer received" from Kathmandu University. Every update has the same time, 23 Dec 18:02.
- Cause: No wrong alert was sent. The Kathmandu offer comes from an earlier test application. When the server saves an update it drops the date, and the student app then shows the current time for any update without one. Old items look new and the order is wrong.
- Fix: Send the real saved date with every update. Never replace a missing date with the current time. This also corrects old updates.

### BUG-20 · New document notification opens the chat

Severity: High · Batch 1 · Status: Open

- Seen: The counselor clicks "New student document" and lands in Student Chat. Shortlist notifications open the right page.
- Cause: The student app never sends the page to open, so the server uses its default, which is the chat.
- Fix: Open Documents, filtered to that student. Check the link of every notification type in the same batch.

### BUG-21 · No popup or sound

Severity: High · Batch 1 · Status: Open

- Seen: New documents and messages arrive silently. Sound used to work.
- Cause: New documents and chat messages are only written to the bell list. They never reach the popup and sound queue. The chat sound was also removed on 19 Dec with old chat screens that were thought to be unused.
- Fix: Staff: popup and sound for new documents and messages. Students: popup and sound for a new message, a document decision or an application change. Browsers only play sound after the person has clicked once on the page.

### BUG-37 · Telecaller: Mark all read does not stick

Severity: High · Batch 1 · Status: Open

- Seen: The telecaller presses Mark all read. The two notifications clear, then come back as unread with the red count.
- Cause: The page sends an empty request and the server expects the word "all". The server marks nothing but still replies OK, so the page shows them as read until its next refresh, within 30 seconds. The existing test sent the right request, so it never caught what the page really sends.
- Fix: Send the correct request and make the server refuse an empty one. Opening a notification should also mark it read, as it does for Admin and Counselor.

## Matches

### BUG-22 · Safe, Good fit and Stretch are always empty

Severity: High · Batch 2 · Status: Open

- Seen: Every university is under All or Unrated. The other tabs show nothing.
- Cause: The server never calculates a rating, so no university can appear there.
- Fix: Hide the tabs until real ratings exist. Counselor ratings are planned first, in January.

### BUG-23 · Level and intake filter hangs, then shows a blank list

Severity: High · Batch 1 · Status: Open

- Seen: The button stays on "Checking…". If you close the box, the filter is applied anyway and the page is blank with only "Load more".
- Cause: The app loads 25 universities, then fetches each one's full details to check level and intake. That is slow, and it only filters those 25. If none match, the page looks empty even when later pages have matches.
- Fix: Filter on the server across the whole catalogue in one request. Apply only when the student presses Show results, then close the box. Show a clear message when nothing matches. The heading must also follow the filter: it said Canada while Australia was selected.

### BUG-24 · University page is slow to load

Severity: Medium · Batch 2 · Status: Open

- Seen: A spinner shows for a while before the details appear.
- Cause: Every programme of the university is loaded at once, even though the student first sees the Overview tab. The exact time has not been measured yet.
- Fix: Measure it first. Load the overview straight away and programmes 25 at a time.

### BUG-25 · Fee is labelled "Courses"

Severity: Medium · Batch 1 · Status: Open

- Seen: Programmes show "Courses: $18500 (Annual cost)".
- Cause: The server puts the fee and intake into the courses field.
- Fix: Send fee and intake separately. Show "Fee: $18,500 a year" and "Diploma" with a capital letter. Use one border per card, closed until tapped.

### BUG-38 · Universities appear twice, and one has no name

Severity: High · Batch 1 · Status: Open

- Seen: The USA list shows 'Abilene Christian University' in quote marks and then the same university again without them. The same happens to Adelphi, Agnes Scott, Albion, Albright, Alfred and others. The first card has no name at all, only two quote marks.
- Cause: One import file kept its quote marks, so the server treats those rows as different universities. A display fix from 21 Dec removed the marks, but the next database update (026) replaced it. The two clean-up scripts exist and were never run on live. The duplicate one only previews.
- Fix: Hide rows with no name straight away. Then merge each pair into one, keeping its programmes, saved hearts and applications. Changing live data needs a verified backup, a dry run list and your yes. The import must strip the marks so they cannot return.

### BUG-43 · Cards say "to be confirmed" although the catalogue has the details

Severity: Medium · Batch 1 · Status: Open

- Seen: Every Recommended card repeats the same three lines: duration, visa, deadline and entry requirements to be confirmed. Every Matches card says "Contact your counselor for fees", yet Algonquin Pembroke has 12 fees on its own page.
- Cause: These sentences are typed into the code and shown for every university. The programme details in the catalogue are never read for the cards.
- Fix: Show the matched programme's real duration, fee, intake and deadline. If a detail is missing, leave that line out. Write "Masters" with a capital letter.

### BUG-44 · University page repeats the name, has an empty Overview and a wall of fees

Severity: Medium · Batch 2 · Status: Open

- Seen: The name and city show twice. Overview is blank with only the Save button. Costs lists 12 fees in one paragraph with no programme names.
- Cause: The page heading and the details block both print the name. Catalogue universities have no overview text and the tab has no message for that. The server joins every different fee into one line.
- Fix: Name once. In Overview show programme count, fee range, levels and intakes from the catalogue. In Costs show the range first, with the fee of each programme beside its name.

### BUG-47 · Some universities are closed or renamed

Severity: Medium · Batch 1 · Status: Open

- Seen: Brescia University College and Ryerson University are offered as normal choices, and the test application was marked as submitted to Brescia.
- Cause: The imported lists are old. Brescia joined Western University in May 2024. Ryerson has been Toronto Metropolitan University since 2022. There may be more.
- Fix: Fly Masters confirms the list. We correct names and hide closed ones, keeping past applications readable. Imports should show the date of the source list.

## Home and applications

### BUG-26 · Home says the journey is finished while a new application is active

Severity: High · Batch 2 · Status: Open

- Seen: Home shows "Offer accepted. You have completed the application journey" although Brescia was submitted today.
- Cause: Home checks all applications together. One accepted offer, even from an old test, hides everything else.
- Fix: Show the next step for the newest active application. Show an accepted offer as its own card.

### BUG-27 · Application can be submitted with no course

Severity: Medium · Batch 1 · Status: Open

- Seen: The counselor's application says "Course not set" and was still marked as submitted. The status also appears twice.
- Cause: Nothing checks for a course before the status changes.
- Fix: Require course and intake before "Submitted to university". Show the status once.

### BUG-39 · Three boxes at the bottom of Home are broken on phones

Severity: High · Batch 2 · Status: Open

- Seen: Saved universities, Documents and Applications are squeezed. Letters run down the page one by one, 100% breaks into three lines, and application names run off the screen.
- Cause: A phone style rule for links turns any link without a layout class into a single row. These three boxes are links, so the icon, number and text are forced side by side.
- Fix: Stack the icon, number and label. Show only the count, because application names have their own page. Check every other card that is also a link.

### BUG-40 · The student's order is different in two places

Severity: High · Batch 1 · Status: Open

- Seen: Matches has "My preferences" with 6 universities. My list has 8 in another order. You moved Brighton above Brescia in Matches, and My list still shows Brescia first. My list says "Put your favourite first" but has no way to move anything.
- Cause: They are two separate lists. The arrows only save the order of hearts. My list puts everything the student agreed to first, by date, then the hearts. Staff see only the heart order.
- Fix: One list with one order, kept in My list with move buttons. Matches shows only a "My list (8)" link. The counselor sees exactly the same order.

### BUG-41 · My list shows computer codes and unclear buttons

Severity: Medium · Batch 2 · Status: Open

- Seen: It says "offer_accepted" and "submitted_to_university". "Your pick, accepted" looks like a university offer but only means the student agreed. A university already in the list has a button called Add.
- Cause: The page prints the stored value. The clear wording already exists and is used on My Applications.
- Fix: Use the same wording as My Applications. "Add" becomes "Allow counselor to apply", and "accepted" becomes "You allowed your counselor to apply".

## Account

### BUG-28 · Your branch: Not available

Severity: Medium · Batch 2 · Status: Open

- Seen: Edit profile shows "Your branch: Not available".
- Cause: This student has no branch yet. It is an older record from before branch routing.
- Fix: The founder marks Head Office, then the branch fill-in runs after a backup and your yes. Until then show "We are assigning your branch".

### BUG-46 · "Check your email for offer letters" leads nowhere

Severity: Medium · Batch 2 · Status: Open

- Seen: The Home card opens a page that says email verification is unavailable and to contact the counselor.
- Cause: Email codes are switched off for now, as you decided, but the card always shows.
- Fix: Hide the card and page while email codes are off. Bring them back with the email service in January.

### BUG-29 · Sign-in looks like phone only

Severity: Medium · Batch 2 · Status: Open

- Seen: The sign-in page seems to accept only a phone number.
- Cause: Email already works in the same box. The +91 selector beside it makes it look like a phone field.
- Fix: Two clear choices: Phone or Email. The country code shows only for Phone. Sign-up still confirms the WhatsApp number once.

## Chat

### BUG-30 · Keyboard hint on phones, and old chat colours

Severity: Low · Batch 2 · Status: Open

- Seen: "Press Enter to send, Shift + Enter for new line" also shows on mobile. The bubbles use the old bright gradient.
- Cause: The hint has no screen check, and the chat kept its colours from before the redesign.
- Fix: Show the hint only on computers. Use the new design colours.

### BUG-42 · Keyboard opens by itself and covers the chat

Severity: Medium · Batch 2 · Status: Open

- Seen: Opening Chat on the phone brings up the keyboard at once. Only one or two messages can be seen, because the header, typing box, hint and tab bar take the remaining space.
- Cause: The page puts the cursor in the typing box as soon as it opens, and again after every reply. The tab bar stays above the keyboard.
- Fix: On phones, open the keyboard only when the student taps the box. Hide the tab bar and hint while typing, and keep the newest message in view.

## Search

### BUG-31 · Searching "applications" shows old chats first

Severity: Medium · Batch 2 · Status: Open

- Seen: The Applications page is missing from the first results. The shortcut hint overlaps the close button and shows a Mac key on Windows.
- Cause: Chat messages and universities are added before app pages.
- Fix: Order: pages, documents, universities, chats. Fix the overlap and show Ctrl K on Windows.

## Documents

### BUG-32 · Button colours and dates are inconsistent

Severity: Low · Batch 2 · Status: Open

- Seen: One Replace button is orange and the next is white. Dates show as 12/23/2026.
- Cause: A design rule makes only the first button on a page orange. Dates follow the browser's US setting.
- Fix: Make Replace a secondary button everywhere. Show dates as 23 Dec 2026, 5:51 PM across the whole app.

## Look and feel

### BUG-45 · Load more turns unreadable, and the phone's top bar is purple

Severity: Low · Batch 2 · Status: Open

- Seen: After a tap, Load more becomes dark blue text on a blue button. The phone's status bar is purple, a colour the app does not use.
- Cause: The button keeps an old hover colour, which stays on after a tap. The purple is the colour from before the redesign.
- Fix: Keep readable colours when pressed. Set the status bar and web app colour to the brand navy. This one needs a new APK.

## Staff screens

### BUG-35 · Student profile hides the left menu

Severity: High · Batch 1 · Status: Open

- Seen: In the Counselor portal, My Students, View profile covers the whole screen. The left menu disappears and the only way out is the X.
- Cause: The profile is a white layer placed over the page, not a page of its own. It is the only staff screen built this way. It also shows the destination, subject and score twice.
- Fix: Make it a normal page inside the portal, with the left menu, a Back link and its own address. Show each detail once.

### BUG-36 · Admins cannot add a lead by hand

Severity: High · Batch 1 · Status: Open

- Seen: There is no Add lead button on the Admin or Super Admin Leads page, so walk-in and phone enquiries cannot be entered.
- Cause: The server can already save a lead for Admins, but the old form was switched off in the code when the portals were joined in September and never replaced. Telecallers do have the button, in My queue. Counselors were blocked on purpose on 28 September. The telecaller form also insists on an email, which walk-in students may not have.
- Fix: Add the button and form for Super Admin, Admin and Branch Head. Phone is required and email is optional, in both forms. Choose source, branch and telecaller. If the person already exists, show a link to that record.

## Web design

### BUG-33 · The website is the phone app stretched wide

Severity: High · Batch 3 · Status: Open

- Seen: On a computer there is a phone tab bar at the bottom, a narrow column, very wide buttons and empty sides.
- Cause: The approved designs were for phone screens. No computer layout was designed, so Codex reused the phone one.
- Fix: Design the computer layout first: left side menu, two columns, normal button widths. You approve it, then Codex builds it.

### BUG-34 · Arrows and ticks look unprofessional

Severity: Medium · Batch 3 · Status: Open

- Seen: Arrows, ticks and triangles look different from the other icons and vary between phones.
- Cause: They are typed characters, not icons.
- Fix: Replace all of them with the icon set the app already uses, in one size and weight. Add one automatic check so typed symbols cannot return.

## Response shapes

Main Dev fills this in for BUG-21, 23, 24 and 25.
