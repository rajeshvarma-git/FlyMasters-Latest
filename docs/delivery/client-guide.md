# How Fly Masters works

For the client. Checked against the live version `4458ecd` (#121) on 29 Dec 2026.

One student’s way from the first enquiry to the offer, in 8 steps. Then the rules that apply all the time. The [open questions](#open-questions) are at the end.

```mermaid
flowchart LR
  S1["1. Enquiry"] --> S2["2. Branch"] --> S3["3. Calls"] --> S4["4. Lead becomes a student"] --> S5["5. Student sign-up"] --> S6["6. Courses and My list"] --> S7["7. Documents"] --> S8["8. Application and offer"]
```

## 1. Enquiry

Every person becomes one record, however they reach us.

```mermaid
flowchart TD
  A(["Person contacts us"]) --> B{{"Phone or email already known?"}}:::ask
  B -->|No| C["New lead with its source"]
  B -->|Yes, one person| D["Add the message to the same record"]
  B -->|Yes, two different people| E["Staff check and choose"]
  E --> D
  D --> F["Owner is told"]
  C --> G(["Go to Branch"])
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| Phone and email are new | A new lead is made. |
| The same person writes again | The new message is added to the same record. Their details and the staff member stay the same. |
| The phone matches one person and the email matches another | Staff check it and choose. The visitor is not told who matched. |
| The person used a partner link | The student stays linked to that partner. |

## 2. Branch

Every student belongs to one branch.

```mermaid
flowchart TD
  A(["New lead or student"]) --> B{{"Where did they come from?"}}:::ask
  B -->|Partner| C["Partner's branch"]
  B -->|Added by staff| D["Staff member's branch"]
  B -->|Signed up alone| E{{"Picked a branch?"}}:::ask
  E -->|Yes| F["That branch"]
  E -->|No| G{{"Exactly one branch in the home city?"}}:::ask
  G -->|Yes| H["That city's branch"]
  G -->|No| I["Head Office"]
  I --> J{{"Admin: keep or move?"}}:::ask
  J -->|Keep| K(["Branch confirmed"])
  J -->|Move, with a reason| K
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| Two branches are in the same city, or none is | The student goes to Head Office. |
| A partner sent the student | The partner’s branch is used. |
| A staff member adds the lead | The staff member’s branch is used. |
| A student waits in Head Office for more than 24 hours | The Super Admin gets a reminder. |
| The home city is given later | The student can still move to that city’s branch, but only if nobody has confirmed a branch yet. |
| A student moves to another branch | A reason is always needed. Calls, chat and files move too. Staff who do not work in the new branch lose access. |

Still open: [Question 1](#open-questions).

## 3. Calls

One caller owns each lead and records every call.

```mermaid
flowchart TD
  A(["Lead has a branch"]) --> B["Admin or Branch Head gives it to a caller"]
  B --> C{{"Called within 2 hours?"}}:::ask
  C -->|No| D["Caller gets a reminder"]
  D --> E["Caller calls"]
  C -->|Yes| E
  E --> F{{"Result?"}}:::ask
  F -->|No answer, busy or callback| G["Set the next call date"]
  G --> E
  F -->|Wrong number or not interested| H["Save the reason. Question 2"]
  F -->|Interested| I(["Go to Lead becomes a student"])
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| Who can call | Telecallers, and any counselor who is given a lead. |
| Results to choose from | Connected, No answer, Busy, Asked for a callback, Wrong number, Not interested, Other. Other needs a remark. |
| Nobody has called for 2 hours | The caller gets a reminder. |
| A follow-up is due today | The caller sees it that day, in Indian time. |
| A new follow-up date is in the past | It is refused. |
| The lead goes to another caller | The old alerts close. The earlier calls stay under the first caller’s name. |

Still open: [Question 2](#open-questions).

## 4. Lead becomes a student

The caller converts the lead. A counselor takes over.

```mermaid
flowchart TD
  A(["Interested lead"]) --> B{{"Phone, country, subject and next degree filled in?"}}:::ask
  B -->|No| C["Show what is missing"]
  C --> B
  B -->|Yes| D{{"Still with this caller?"}}:::ask
  D -->|No| E["Refused. Shows the new owner"]
  D -->|Yes| F["Lead becomes a student"]
  F --> G{{"Counselor already chosen, in this branch?"}}:::ask
  G -->|Yes| H(["Counselor starts"])
  G -->|No| I["Admin or Branch Head assigns one"]
  I --> H
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| Details needed to convert | Phone, at least one country, the subject and the next degree. “Not sure” does not count here. |
| The Super Admin converts directly | Allowed without the caller’s details. The next degree is still needed. |
| Choosing a counselor | The counselor must work in the student’s branch. A student has one counselor at a time. The same person who called can continue. |
| Credit | Stays with the person who converted, even if the student moves later. |
| After conversion | The caller can read the history but not change it. |
| The counselor is on leave | A colleague in the same role can cover for up to 30 days. |

## 5. Student sign-up

A student signs up once and joins their old record.

```mermaid
flowchart TD
  A(["Student signs up"]) --> B{{"Phone already has an account?"}}:::ask
  B -->|Yes| C(["Sign in"])
  B -->|No| D["WhatsApp code sent"]
  D --> E{{"Right code within 5 minutes?"}}:::ask
  E -->|No| F["Try again or ask for a new code"]
  F --> E
  E -->|Yes| G{{"Staff already have this person?"}}:::ask
  G -->|Yes| H["Join the old record. Same counselor and history"]
  G -->|No| I["New record"]
  H --> J["Answer the study questions"]
  I --> J
  J --> K{{"Answers right?"}}:::ask
  K -->|No| L["Change an answer"]
  L --> K
  K -->|Yes| M(["Home opens"])
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| The code | Works for 5 minutes. After 5 wrong tries a new code is needed. A new code can be asked for after 1 minute. |
| After sign-up | The student signs in with a password. No code each time. |
| Staff already have this person | The login joins that record. The branch, counselor, chat and files stay. |
| The phone already has an account | The student is asked to sign in. |
| The student stops halfway | They continue from the same question next time. |
| The student changes their phone number | A code goes to the new number first. Until then the old number stays. |

Still open: [Question 3](#open-questions), [Question 4](#open-questions).

## 6. Courses and My list

The student chooses. The counselor advises.

```mermaid
flowchart TD
  A(["Student looks for a course"]) --> B["Search or ask the AI advisor"]
  B --> C["Save to My list and put in order"]
  C --> D["Counselor suggests a course"]
  D --> E{{"Student says yes?"}}:::ask
  E -->|No| F["No application for this course"]
  F --> D
  E -->|Yes| G(["Counselor can start the application"])
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| What the AI suggests | Real courses from our list. The question comes first, then the saved answers. |
| Saving a course | Shows interest only. It is not an application. |
| Applying | Needs a clear yes from the student for that course. |
| The student says no | No application can be started for that course. |
| How many applications | No limit. Two courses or two intakes can run together. |

Still open: [Question 5](#open-questions).

## 7. Documents

The counselor checks every file before it counts.

```mermaid
flowchart TD
  A(["Student has a counselor"]) --> B["Counselor turns on the country list"]
  B --> C{{"Uploads allowed?"}}:::ask
  C -->|No| D["Student sees the list but it is locked. Question 6"]
  D --> C
  C -->|Yes| E["Student uploads a file"]
  E --> F{{"Right type and size?"}}:::ask
  F -->|No| G["Shows the problem"]
  G --> E
  F -->|Yes| H{{"Counselor approves?"}}:::ask
  H -->|No| I["Sent back with a reason"]
  I --> E
  H -->|Yes| J{{"All required documents approved?"}}:::ask
  J -->|No| E
  J -->|Yes| K(["Ready to send"])
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| One extra document is needed | The counselor asks this student for it, with a due date if needed. That document opens by itself. |
| File types | PDF, JPG and PNG. Word only where staff allow it. |
| A file is sent back | The student sees the reason, gets one alert and uploads again. The old file is kept. |
| A file is approved | The student cannot change it. It also counts for other countries that need the same document. |
| Progress | Approved required documents out of all required documents. 2 of 3 is 67%. Optional documents do not change it. |
| A required document is not possible | An Admin or the Super Admin can excuse it, with a reason. |
| A file waits for more than 1 day | The counselor gets a reminder. |

Still open: [Question 6](#open-questions), [Question 7](#open-questions).

## 8. Application and offer

Nothing goes to a university until the documents are ready.

```mermaid
flowchart TD
  A(["Student said yes to a course"]) --> B["Counselor starts the application"]
  B --> C{{"All required documents approved?"}}:::ask
  C -->|No| D["Sending is blocked. Missing items shown"]
  D --> C
  C -->|Yes| E["Sent to the university and recorded"]
  E --> F{{"University's decision?"}}:::ask
  F -->|Waitlist| G["Wait"]
  G --> F
  F -->|Not successful| H(["Closed"])
  F -->|Offer| I{{"Student accepts?"}}:::ask
  I -->|No| J["Counselor tells the university"]
  J --> H
  I -->|Yes| K["Counselor tells the university and records it"]
  K --> L(["Offer accepted. This release ends here"])
  classDef ask fill:#fff1e8,stroke:#c2410c,color:#0f1b2d
```

| When | What happens |
|---|---|
| A required document is missing | The application cannot be marked as sent. The missing items are shown. |
| Who can record sending, offers and refusals | The assigned counselor, an Admin or the Super Admin. |
| The student answers an offer | The counselor replies to the university and records the result. Until then the student can change the answer. |
| An offer has a last date | The counselor can add it, and the student is told. |
| The student wants to withdraw | They ask the counselor. The history is kept. |
| Where this release ends | At “Offer accepted”. Visa and enrolment come in Phase 2. |

Still open: [Question 8](#open-questions).

## Who sees what

The server checks the role, the branch and the owner every time.

| Role | Sees | Can do |
|---|---|---|
| Super Admin | All branches | Everything: branches, staff, switches, approvals |
| Admin | Their branches | Staff, leads, students, transfers they ask for |
| Branch Head | Their branch | Give out work, watch progress, approve students coming in |
| Telecaller | Their own leads | Call, record, convert |
| Counselor | Their own students, and leads given to them | Courses, documents, applications, calls |
| Student | Their own record | Profile, list, files, offers, chat |
| Partner | Students they sent: name and stage only | Share their link |

| When | What happens |
|---|---|
| An Admin needs one case from another branch | They ask, and get a short read-only summary for 24 hours. |
| Someone opens a saved link to a student they no longer handle | It is refused. |

Still open: [Question 9](#open-questions).

## Messages and reminders

The app tells people inside the app. WhatsApp is for codes only.

| When | What happens |
|---|---|
| WhatsApp to students | Only security codes in this release. |
| Chat | The AI advisor and the counselor answer in the same chat. The student can ask for a person at any time. |
| A student asks for a call twice in 24 hours | It stays one request. |
| Staff reminders | Lead not called for 2 hours. Follow-up due today. File waiting for 1 day. Student’s yes waiting for 1 day. |
| Quiet hours | The Super Admin sets them. They use Indian time. |

## History and deletion

We can always see who did what.

| When | What happens |
|---|---|
| Every important action | Is saved with the person, their role and the time. |
| A student asks to delete the account | They are signed out everywhere. The Super Admin approves it within 30 days. |
| What is kept after deletion | Only what the law needs. |
| Start of real use | A fresh database, without test records. |

Still open: [Question 10](#open-questions).

## Open questions

These wait for the client. “We suggest” is only our suggestion until he answers.

| No. | Question | Today | We suggest | Answer |
|---|---|---|---|---|
| 1 | Who approves a move to another branch? | The Branch Head of the receiving branch, or the Super Admin. The Super Admin always sees it. | Keep it as it is now. | Open |
| 2 | What happens to the next call after “Wrong number” or “Not interested”? | The old call date stays, so the caller is reminded again. | Cancel the next call by itself. The caller can keep it by giving a reason. The history stays. | Open |
| 3 | Can a student finish sign-up without knowing everything? | “Not sure” is allowed for some questions, but later changes to the profile ask for a country first. | Yes. Country, marks and passing year can be “Not sure” or “Waiting for results”. The counselor completes them later. | Open |
| 4 | Can students change their own email? | No. They ask the counselor. | Yes, after entering a code sent to the new email. The old email stays until then. | Open |
| 5 | Can a counselor suggest a course again after the student said no? | The same course can appear more than once. | One open suggestion for each course and intake. After a no, the counselor can suggest it again with a reason. | Open |
| 6 | Can students upload basic documents from the first day? | The student waits until a counselor turns uploads on. | Yes. The basic list for their next degree opens right after sign-up. The counselor still approves every file and asks for country or university documents. | Open |
| 7 | Which documents does a Masters student need? | No final list from Fly Masters yet. | The list below. | Open |
| 8 | The student accepts one offer. What about the other applications? | They stay open. | They stay open until the counselor closes each one with the student. | Open |
| 9 | Does each Admin see only their own branches? | The app supports both. One switch decides. | Yes. Each Admin sees only the branches you give them. The Super Admin sees all. | Open |
| 10 | Who gives the final yes, and when do we go live? | Not decided. | You name one person to approve. We fix the date after the open problems are closed and that person has tested the app. | Open |

### Suggested documents for a Masters student

| Document | Suggested |
|---|---|
| 10th certificate | Required |
| 12th or Intermediate certificate | Required |
| Bachelor’s marksheets, each semester | Required |
| Consolidated marks memo | Optional |
| Degree or provisional certificate | Required |
| Passport | Required |
| CV or resume | Required |
| Statement of purpose | Required |
| Letters of recommendation | Required |
| English test result | Optional |

## Phase 2

Salary, Finance and payments, Partner commissions, Visa and enrolment, Apple app.

---

How the system is built: [architecture](../ARCHITECTURE.md). Status: [tracker](MASTER-TRACKER.md). The earlier guide with its dated notes: [archive](../archive/2026-12-delivery/client-guide-to-2026-12-26.md).
