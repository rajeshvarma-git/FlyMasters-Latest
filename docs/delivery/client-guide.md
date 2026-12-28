# How Fly Masters works

For the client. Checked against the live version `4458ecd` (#121) on 29 Dec 2026.

One student’s way from the first enquiry to the offer, in 8 steps. Then the rules that apply all the time. There are 13 flowcharts. Every box has a number, so you can say “look at 7.6”. The [open questions](#open-questions) are at the end.

```mermaid
flowchart LR
  S1["1. Enquiry"] --> S2["2. Branch"] --> S3["3. Calls"] --> S4["4. Lead becomes a student"] --> S5["5. Student sign-up"] --> S6["6. Courses and My list"] --> S7["7. Documents"] --> S8["8. Application and offer"]
```

**Colours in the flowcharts:** blue is the student or visitor, green is staff, grey is the app by itself, yellow is a decision, dark is the end or the next step. A dotted line is an exception.

| No. | Flowchart |
|---|---|
| 1 | [From enquiry to one record](#flowchart-1-from-enquiry-to-one-record) |
| 2 | [Which branch gets the student](#flowchart-2-which-branch-gets-the-student) |
| 3 | [From lead to interested](#flowchart-3-from-lead-to-interested) |
| 4 | [From lead to student with a counselor](#flowchart-4-from-lead-to-student-with-a-counselor) |
| 5 | [From sign-up to Home](#flowchart-5-from-sign-up-to-home) |
| 6 | [From search to the student's yes](#flowchart-6-from-search-to-the-students-yes) |
| 7 | [From the list to approved files](#flowchart-7-from-the-list-to-approved-files) |
| 8 | [From the student's yes to the offer](#flowchart-8-from-the-students-yes-to-the-offer) |
| 9 | [Moving to another branch](#flowchart-9-moving-to-another-branch) |
| 10 | [Leave cover and one-case view](#flowchart-10-leave-cover-and-one-case-view) |
| 11 | [Chat and help](#flowchart-11-chat-and-help) |
| 12 | [Deleting an account](#flowchart-12-deleting-an-account) |
| 13 | [Adding universities and courses](#flowchart-13-adding-universities-and-courses) |

## 1. Enquiry

Every person becomes one record, however they reach us.

### Flowchart 1: From enquiry to one record

```mermaid
flowchart TD
  A["1.1 Person contacts us"]:::s
  B["1.2 Check the phone and email"]:::y
  C{"1.3 Already known?"}:::q
  D["1.4 New lead with its source"]:::y
  E["1.5 Add the message to the same record"]:::y
  F["1.6 Staff check and choose the person"]:::t
  G["1.7 Tell the owner"]:::y
  H(["Go to 2. Branch"]):::e
  A --> B
  B --> C
  C -->|No| D
  C -->|One person| E
  C -->|Two people| F
  F --> E
  E --> G
  D --> H
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
```

| When | What happens |
|---|---|
| Phone and email are new | A new lead is made. |
| The same person writes again | The new message is added to the same record. Their details and the staff member stay the same. |
| The phone matches one person and the email matches another | Staff check it and choose. The visitor is not told who matched. |
| The person used a partner link | The student stays linked to that partner. |

## 2. Branch

Every student belongs to one branch.

### Flowchart 2: Which branch gets the student

```mermaid
flowchart TD
  A["2.1 New lead or student"]:::y
  B{"2.2 Came from?"}:::q
  C["2.3 Partner's branch"]:::y
  D["2.4 Staff member's branch"]:::y
  E{"2.5 Branch picked?"}:::q
  F["2.6 Picked branch"]:::y
  G{"2.7 One branch in the home city?"}:::q
  H["2.8 That city's branch"]:::y
  I["2.9 Head Office"]:::y
  J["2.10 Admin reviews it. Reminder after 24 hours"]:::t
  K{"2.11 Keep or move?"}:::q
  L(["Branch confirmed. Go to 3. Calls"]):::e
  A --> B
  B -->|Partner| C
  B -->|Staff| D
  B -->|Signed up| E
  E -->|Yes| F
  E -->|No| G
  G -->|Yes| H
  G -->|No| I
  I --> J
  J --> K
  K -->|Keep, or move with a reason| L
  C --> L
  D --> L
  F --> L
  H --> L
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 3: From lead to interested

```mermaid
flowchart TD
  A["3.1 Admin or Branch Head gives the lead to a caller"]:::t
  B{"3.2 Who calls?"}:::q
  C["3.3 Telecaller, in My leads"]:::t
  D["3.4 Counselor, in Leads to call"]:::t
  E{"3.5 Called within 2 hours?"}:::q
  F["3.6 Reminder to the caller"]:::y
  G["3.7 Call and record the result"]:::t
  H{"3.8 Result?"}:::q
  I["3.9 Set the next call date"]:::t
  J["3.10 Save the reason. Question 2"]:::t
  K(["Go to 4. Lead becomes a student"]):::e
  A --> B
  B -->|Telecaller| C
  B -->|Counselor| D
  C --> E
  D --> E
  E -->|No| F
  F --> G
  E -->|Yes| G
  G --> H
  H -->|No answer or callback| I
  I --> G
  H -->|Not interested or wrong number| J
  H -->|Interested| K
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 4: From lead to student with a counselor

```mermaid
flowchart TD
  A["4.1 Caller fills in the details"]:::t
  B{"4.2 Phone, country, subject, next degree?"}:::q
  C["4.3 Show what is missing"]:::y
  D{"4.4 Still this caller's lead?"}:::q
  E["4.5 Refuse and show the new owner"]:::y
  F["4.6 Lead becomes a student. Credit saved"]:::y
  X["4.7 Super Admin converts directly. Next degree still needed"]:::t
  G{"4.8 Counselor chosen in this branch?"}:::q
  H["4.9 Admin or Branch Head assigns one"]:::t
  I(["Counselor starts work"]):::e
  A --> B
  B -->|Missing| C
  C --> A
  B -->|Complete| D
  D -->|No| E
  D -->|Yes| F
  X -.->|Exception| F
  F --> G
  G -->|No| H
  H --> I
  G -->|Yes| I
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 5: From sign-up to Home

```mermaid
flowchart TD
  A["5.1 Student gives name, phone, email, password"]:::s
  B{"5.2 Account exists?"}:::q
  C(["Sign in"]):::e
  D["5.3 Send the WhatsApp code"]:::y
  E{"5.4 Right code in 5 minutes?"}:::q
  F["5.5 Try again or ask for a new code"]:::s
  G{"5.6 Staff know this person?"}:::q
  H["5.7 Join the old record. Same counselor and history"]:::y
  I["5.8 Make a new record"]:::y
  J["5.9 Answer the study questions"]:::s
  R["5.10 Leaves and comes back: same question"]:::y
  K{"5.11 Answers correct?"}:::q
  L["5.12 Change an answer"]:::s
  M(["Home opens"]):::e
  A --> B
  B -->|Yes| C
  B -->|No| D
  D --> E
  E -->|No| F
  F --> E
  E -->|Yes| G
  G -->|Yes| H
  G -->|No| I
  H --> J
  I --> J
  J -.-> R
  R -.-> J
  J --> K
  K -->|No| L
  L --> K
  K -->|Yes| M
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 6: From search to the student's yes

```mermaid
flowchart TD
  A["6.1 Student searches or asks the AI advisor"]:::s
  B{"6.2 Courses found?"}:::q
  C["6.3 Offer a wider search or counselor help"]:::y
  D["6.4 Save to My list and put in order"]:::s
  E["6.5 Counselor sees the order and suggests a course"]:::t
  F{"6.6 Student agrees?"}:::q
  G["6.7 No application for this course"]:::y
  H(["Go to 8. Application"]):::e
  A --> B
  B -->|No| C
  C --> A
  B -->|Yes| D
  D --> E
  E --> F
  F -->|No| G
  G --> E
  F -->|Yes| H
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 7: From the list to approved files

```mermaid
flowchart TD
  A["7.1 Super Admin publishes the country list"]:::t
  B["7.2 Counselor turns it on for the student"]:::t
  C["7.3 Counselor asks for one extra document"]:::t
  D["7.4 One list for the student"]:::y
  E{"7.5 Upload allowed?"}:::q
  F["7.6 Counselor opens uploads. Question 6"]:::t
  G["7.7 Student uploads the file"]:::s
  H{"7.8 Right type and size?"}:::q
  I["7.9 Show the problem"]:::y
  J{"7.10 Counselor approves?"}:::q
  K["7.11 Send back with the reason. Old file kept"]:::y
  W["7.12 Admin excuses a document, with a reason"]:::t
  L["7.13 Progress updated for everyone"]:::y
  M{"7.14 All required done?"}:::q
  N(["Ready to send"]):::e
  A --> B
  B --> D
  C --> D
  D --> E
  E -->|No| F
  F --> G
  E -->|Yes| G
  G --> H
  H -->|No| I
  I --> G
  H -->|Yes| J
  J -->|No| K
  K --> G
  J -->|Yes| L
  W -.->|Exception| L
  L --> M
  M -->|No| G
  M -->|Yes| N
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 8: From the student's yes to the offer

```mermaid
flowchart TD
  A["8.1 Counselor starts the application once"]:::t
  B{"8.2 Required documents approved?"}:::q
  C["8.3 Block sending and show what is missing"]:::y
  D["8.4 Send to the university and record it"]:::t
  E{"8.5 Decision?"}:::q
  F["8.6 Waitlist. Keep waiting"]:::y
  G(["Closed. History kept"]):::e
  H["8.7 Record the offer and its last date"]:::t
  I{"8.8 Student accepts?"}:::q
  J["8.9 Tell the university and record no"]:::t
  K["8.10 Tell the university and record yes"]:::t
  L(["Offer accepted. This release ends here"]):::e
  W["8.11 Student asks the counselor to withdraw"]:::s
  A --> B
  B -->|No| C
  C --> B
  B -->|Yes| D
  D --> E
  E -->|Waitlist| F
  F --> E
  E -->|Not successful| G
  E -->|Offer| H
  H --> I
  I -->|No| J
  J --> G
  I -->|Yes| K
  K --> L
  W -.->|Any time| G
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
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

### Flowchart 9: Moving to another branch

```mermaid
flowchart TD
  A["9.1 Staff choose the new branch and give a reason"]:::t
  B{"9.2 Branch confirmed before?"}:::q
  C{"9.3 Who asks?"}:::q
  D{"9.4 Receiving Branch Head or Super Admin approves?"}:::q
  E["9.5 Nothing changes"]:::y
  F["9.6 Move the record, calls, chat and files"]:::y
  G["9.7 Remove staff who do not work there"]:::y
  H(["New branch takes over"]):::e
  A --> B
  B -->|No| F
  B -->|Yes| C
  C -->|Super Admin| F
  C -->|Admin or Branch Head| D
  D -->|No| E
  D -->|Yes. Question 1| F
  F --> G
  G --> H
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
```

### Flowchart 10: Leave cover and one-case view

```mermaid
flowchart TD
  A{"10.1 What is needed?"}:::q
  B["10.2 Choose a colleague and the dates"]:::t
  C["10.3 Ask to see one student from another branch"]:::t
  D{"10.4 Super Admin approves?"}:::q
  E["10.5 Nothing changes"]:::y
  F["10.6 Colleague covers. Up to 30 days"]:::y
  G["10.7 Read-only summary. 24 hours"]:::y
  H(["Access ends by itself"]):::e
  A -->|Leave cover| B
  A -->|One case| C
  B --> D
  C --> D
  D -->|No| E
  D -->|Yes, cover| F
  D -->|Yes, one case| G
  F --> H
  G --> H
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
```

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

### Flowchart 11: Chat and help

```mermaid
flowchart TD
  A["11.1 Student writes in the chat"]:::s
  B{"11.2 Can the AI answer?"}:::q
  C["11.3 AI answers from real courses and help pages"]:::y
  D["11.4 Message goes to the staff member"]:::y
  E{"11.5 Student asks for a call?"}:::q
  F{"11.6 Asked in the last 24 hours?"}:::q
  G["11.7 Keep the first request"]:::y
  H["11.8 New request. Staff are told"]:::y
  I["11.9 Staff reply in the same chat"]:::t
  A --> B
  B -->|Yes| C
  B -->|No| D
  D --> I
  C --> E
  E -->|Yes| F
  F -->|Yes| G
  F -->|No| H
  H --> I
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
```

| When | What happens |
|---|---|
| WhatsApp to students | Only security codes in this release. |
| Chat | The AI advisor and the counselor answer in the same chat. The student can ask for a person at any time. |
| A student asks for a call twice in 24 hours | It stays one request. |
| Staff reminders | Lead not called for 2 hours. Follow-up due today. File waiting for 1 day. Student’s yes waiting for 1 day. |
| Quiet hours | The Super Admin sets them. They use Indian time. |

## History and deletion

We can always see who did what.

### Flowchart 12: Deleting an account

```mermaid
flowchart TD
  A["12.1 Student asks to delete the account"]:::s
  B["12.2 Sign out everywhere and stop messages"]:::y
  C["12.3 Super Admin sees it with a 30-day limit"]:::t
  D{"12.4 Approved?"}:::q
  E["12.5 Stays on the list, marked late after 30 days"]:::y
  F["12.6 Remove the profile, chat and files"]:::y
  G(["Only what the law needs is kept"]):::e
  A --> B
  B --> C
  C --> D
  D -->|Not yet| E
  E --> D
  D -->|Yes| F
  F --> G
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
```

### Flowchart 13: Adding universities and courses

```mermaid
flowchart TD
  A["13.1 Super Admin uploads the files"]:::t
  B["13.2 Match the columns"]:::t
  C["13.3 Preview new, changed and refused rows"]:::y
  D{"13.4 Rows correct?"}:::q
  E["13.5 Approve one file"]:::t
  F["13.6 Search uses the new list"]:::y
  G{"13.7 Mistake found?"}:::q
  H["13.8 Undo the newest import"]:::t
  I(["Done"]):::e
  A --> B
  B --> C
  C --> D
  D -->|No| B
  D -->|Yes| E
  E --> F
  F --> G
  G -->|Yes| H
  H --> A
  G -->|No| I
  classDef s fill:#dbe8ff,stroke:#1747a6,color:#0f1b2d
  classDef t fill:#dcfce7,stroke:#15803d,color:#0f2e1a
  classDef y fill:#eef1f5,stroke:#64748b,color:#0f1b2d
  classDef q fill:#fff1ce,stroke:#b45309,color:#5c2c06
  classDef e fill:#0f1b2d,stroke:#0f1b2d,color:#ffffff
  linkStyle default stroke:#2563eb,stroke-width:2px
```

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
