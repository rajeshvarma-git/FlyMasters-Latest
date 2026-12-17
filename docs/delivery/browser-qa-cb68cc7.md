# FlyMasters browser evidence | 17 December 2026

Run 20261217140945 at [cb68cc7](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/cb68cc7/scripts/acceptance-walkthrough.mjs). The supplied JSON matches the script's 38 unique step IDs and descriptions in order. All entries report Pass. The supplied Markdown reports one headless Chromium execution using disposable PostgreSQL 16. This review did not reproduce the run.

Source JSON SHA-256 `94ba955fda6bf4349a29a207e3799601b4aa407ff8809afa078a79bd95c2b31b`. Raw logs and account identifiers excluded.

## What the result covers

Hyderabad covered the primary journey. Vizag covered transfer and isolation. Two students completed simulated OTP and advisor intake. A third returned to the gate. The former caller received a limited summary. The assigned counselor saw the original note. A second student could neither list nor download the resume. The supplied counts showed no duplicates in this sample. Simultaneous writes require separate evidence.

## Pending acceptance

- The headed Chromium launch log records a socket permission failure before 1.1. No screenshots. Repeat visibly on an approved host and check mobile layouts.
- Repeat all journeys independently in Vizag, including scoped and multi-branch managers, referral partners and counselors who call leads.
- Step 1.1 promoted a Branch Head. Step 2.5 used the Super Admin API. Direct Admin creation and the transfer interface need separate UI checks.
- Step 1.6 redirected to login while an existing access token still worked. Review the 15-minute policy. Deactivation denied access separately.
- Live WhatsApp, production workflow verification and client sign-off remain open. The supplemental OTP count used the wrong field. Exclude that count.

## Step register

| ID | Script check | Result |
|---|---|---|
| 1.1 | Super Admin creates an Admin assigned only to Branch A | Pass |
| 1.2 | sign out, sign in as the new Admin, Admin portal opens on Branch A | Pass |
| 1.3 | the Admin creates a Telecaller in Branch A | Pass |
| 1.4 | the same email again is refused, and leaves no second account | Pass |
| 1.5 | the Telecaller signs in to their own portal, with no Admin controls | Pass |
| 1.6 | after signing out, a protected Telecaller URL asks for a login | Pass |
| 2.1 | Telecaller A creates a lead, which lands in Branch A and in their queue | Pass |
| 2.2 | a follow-up note survives a refresh | Pass |
| 2.3 | Admin A hands the lead to Counselor A | Pass |
| 2.4 | Counselor A opens the lead and sees it | Pass |
| 2.5 | Super Admin moves the lead to Branch B | Pass |
| 2.6 | Counselor A's open session loses the lead once it leaves their branch | Pass |
| 3.1 | Counselor A requests one document type for Student A | Pass |
| 3.2 | Student A sees the requested document with an upload action | Pass |
| 3.3 | an uploaded PDF persists and shows as waiting for review | Pass |
| 3.4 | Counselor A opens the file and rejects it with a reason | Pass |
| 3.5 | Student A reads the reason and uploads a corrected file | Pass |
| 3.6 | Counselor A approves it, and both portals agree | Pass |
| 3.7 | Student B cannot reach Student A's file | Pass |
| 4.1 | a new student can register on the portal and sign in | Pass |
| 4.2 | the Super Admin can find the signup, branch or no branch | Pass |
| 4.3 | the signup can be put in Branch A from a screen | Pass |
| 4.4 | Admin A finds the lead and gives it to Telecaller A | Pass |
| 4.5 | Telecaller A opens it and sees the right student | Pass |
| 4.6 | Branch B staff cannot see a Branch A lead | Pass |
| 5.1 | an unconverted lead in Branch A shows with its status | Pass |
| 5.2 | assigning an unconverted lead to a counselor is prevented or explained, never faked | Pass |
| 5.3 | the telecaller adds a note and converts, and the history survives | Pass |
| 5.4 | Admin A assigns the converted student to Counselor A, and is told so | Pass |
| 5.5 | Counselor A opens the student and sees their details and history | Pass |
| 5.6 | the assignment reads the same on both screens after a refresh | Pass |
| 6.1 | Telecaller A holds the lead and can open it | Pass |
| 6.2 | an Admin can hand the lead to the other telecaller | Pass |
| 6.3 | the first telecaller loses it from their queue and their saved URL | Pass |
| 6.4 | the new telecaller can open it | Pass |
| 6.5 | an Admin deactivates them while they are signed in | Pass |
| 6.6 | their open session stops working at once | Pass |
| 6.7 | they cannot sign in again while deactivated | Pass |
