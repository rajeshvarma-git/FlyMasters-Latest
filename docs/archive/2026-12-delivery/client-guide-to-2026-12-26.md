> Kept for history. Not current. Use the [client guide](../../delivery/client-guide.md) and the [architecture](../../ARCHITECTURE.md).

# FlyMasters · Client walkthrough and training guide

## Step 2 · review preview

```mermaid
flowchart LR
  A[Converted student without login] --> B[Sign up with phone on file]
  B --> C{WhatsApp verified?}
  C -->|Yes| D[Continue with original case and counselor]
  C -->|No| E[Stay at verification]
  F[Website enquiry API] --> G{Existing contact?}
  G -->|No| H[To route]
  G -->|One| I[Add dated enquiry to the existing case]
  I --> J[Notify owner or show in To route]
  G -->|Several| K[Staff review in To route]
  K -->|Link to this person| I
  K -->|Dismiss with reason| L[Close without changing the person]
```

The public website form still needs the Step 3 connection.

## Branch routing · 23 Dec 2026 · development

The existing Head Office stays selected. If none is marked or the office changes, Super Admin opens **Branches** and chooses **Mark as Head Office** on one active branch. To change it, mark the replacement first.

```mermaid
flowchart TD
  A[Student signup] --> B{Selected branch?}
  B -->|Yes| Q[Branch assignment queue]
  B -->|Not sure| C{One active branch matches home city?}
  C -->|Yes| Q
  C -->|No| H[Head Office or unplaced]
  D[Staff lead] -->|One membership or selected branch| Q
  E[Partner referral] -->|Active partner branch| Q
  E -->|No active branch| H
  H --> R[Branches · To route]
  R -->|Unconfirmed and onboarding city uniquely matches| Q
  R -->|Keep in Head Office| Q
  R -->|Move with reason| Q
  Q --> S[Conversion keeps placement]
  S --> T[Assign a counselor in that branch]
```

Super Admin reviews unplaced records. Admins covering Head Office can review defaults in their scope. A default still waiting after 24 hours triggers a Super Admin bell reminder. A move alerts the receiving Branch Head and clears staff who cannot work there. Branch Heads can return records only to Head Office. The student picker is pending UI-1 integration.

**Admin rollout · LAUNCH-A.** Admin access defaults to assigned branches. Super Admin stays global. Before deploying to an environment with global Admin access, set `ADMIN_ALL_BRANCHES=true` on the application service to preserve that access temporarily. Leave it off in already scoped environments. In Super Admin → Users → Admin branch coverage, review every account, assign explicit memberships and confirm zero missing with the owner. After approval remove the override, restart and verify both branches. An unassigned scoped Admin can lose access. The former enforcement setting has no effect.


**21 Dec 2026 · LAUNCH-A (development only).** Branch access, reminders, staff mobile and APK workflow changes. Local Node 20 suite passed 1,134/1,134. Visual 360 px QA, signed artifact and live timings pending. [Evidence](../../delivery/evidence.md#launch-a).

### Finding universities

Ask the advisor for a specific country, level and subject, for example “Suggest universities in Canada for MS in Computer Science.” The advisor uses saved preferences for missing criteria. Ask for “any country” to widen the search. Confirm fees and eligibility with your counselor.

Universities starts with your destinations when saved. Choose a country or search by name or city. Select **Load more** for another 25. Your ranked choices stay visible while you filter.

### Student sign-in and advisor setup

Use your phone and password, or continue with the same number to register. India is the default. For other countries use the picker or a full international number. Use your registered email for password recovery.

```mermaid
flowchart TD
  A[Sign in or register] --> B{Verified and confirmed?}
  B -->|Yes| H[Student home]
  B -->|No| C[Resume advisor chat at first unfinished step]
  C --> D[Verify WhatsApp if needed]
  D --> E[About you] --> F[Goals] --> G[What you finished] --> I[Check your answers]
  I -->|Edit any row| I
  I -->|Confirm| H
```

You can ask the advisor a question during setup. Choose **Not sure** when undecided. Keep completed qualifications separate from the degree you want next. A referral remains attached when you return. Signing out ends only the current device session.

### Counselor calls and advisor chat

In **Admin → Telecallers**, “Counselor · can call” identifies a counselor handling calling work. Their counseling role is unchanged. The advisor prioritizes active articles, offers general study guidance and acknowledges questions that need staff. Requesting another call during the next 24 hours keeps the original request open. The window starts at the first request.

```mermaid
flowchart TD
 A[Student message] --> B{Call request after onboarding?}
 B -->|No| C{Can the advisor answer?}
 C -->|Yes| D[Reply in chat]
 C -->|No| E[Acknowledge handoff in chat]
 B -->|Yes| F{Open request under 24 hours old?}
 F -->|Yes| G[Confirm existing request without a second staff alert]
 F -->|No| H[Open request and notify staff]
```


### Staff sign-in and student phone checks

A fresh Chrome staff tab picks up the most recent staff login. To work side by side, open the staff sign-in page in a new tab and sign in with the next role. Existing tabs retain their own sessions. Signing out ends the current tab’s session. Use sign out everywhere to revoke refresh access for that account across devices. Shared computers still require separate browser profiles for different people.

In advisor chat, give a future month and year or choose **Not decided**. General planning guidance needs counselor confirmation. Use **Show all** if your destinations have no catalogue entries. Opening an external university website uses a browser tab inside the Android app. Recheck costs once the counselor provides actual fee data.


### Sign-up and duplicate contacts · development preview

```mermaid
flowchart TD
 A["Student signs up"] --> B{"Login already registered?"}
 B -->|Yes| C["Try signing in"]
 B -->|No| D{"Matching lead supplied?"}
 D -->|No| E["Create the signup case"]
 D -->|One eligible lead| F["Keep existing case private until mobile proof"]
 D -->|Ambiguous or no usable number| G["Staff review required"]
 E --> H["Verify the WhatsApp code in advisor chat"]
 F --> H
 H -->|Valid| M{"Mobile first provided in chat?"}
 M -->|No| I["Continue onboarding on the linked case"]
 M -->|Yes| N{"Safe match to an existing case?"}
 N -->|No conflict| I
 N -->|One matching staff lead| O["Keep the existing lead and assigned caller"]
 O --> I
 N -->|Conflicting contacts| G
 H -->|Expired or incorrect| J["Retry or request a new code"]
 J --> H
 I --> K["Unlock the student portal when onboarding is complete"]
```

Use a separate email and mobile for each login. A shared family number needs staff review. If a possible duplicate appears during lead creation, check your assigned records before continuing. A record in another branch stays private. Request a new WhatsApp code if five minutes pass. Never ask a student to share their code.


**19 December 2026 · Document setup and referrals.** The partner referral page shows names and permitted overall stages. Detailed application decisions, visa information and counselor notes stay private.

**Development preview · S1–S7.** The [portal tables](../../delivery/feature-status.md) explain the only remaining Beta issue and list retired staff links. Phase 2 entries are omitted from navigation except Salary in the caller and counselor portals.

```mermaid
flowchart LR
  A[Old staff bookmark] --> B{Matching screen?}
  B -->|Yes| C[Current Admin screen]
  B -->|No| D[Admin home]
  C --> E[Existing access checks]
  D --> E
```

**Training status, 17 December 2026.** [All 38 isolated desktop checks passed](../../delivery/browser-qa-cb68cc7.md). Demonstrate the caller handoff by comparing the limited conversion summary with the assigned counselor's full note. The test transferred a case by API and used simulated WhatsApp delivery. Demonstrate those screens separately before sign-off. Use synthetic records only.

**18 December 2026 · Development review · Acceptance pending**

Follow one fictional student, Ananya, through the service. She completed a BTech, wants a master's in Computer Science and is considering the UK. Her example illustrates the intended experience. Use approved test accounts for a demonstration. The tables below distinguish what has been checked locally from what the client still needs to see.

## 1. From enquiry to an unlocked student portal

```mermaid
flowchart TD
 A["01 · Direct signup or partner referral"] --> B["02 · Advisor welcomes the student in chat"]
 B --> C{"WhatsApp code verified?"}
 C -->|No| D["Stay in chat · correct the number or retry"]
 D --> C
 C -->|Yes| E["03 · Ask one study question at a time"]
 E --> F{"Latest summary confirmed?"}
 F -->|Edit| E
 F -->|Outdated tab| R["Review the updated summary in chat"]
 R --> F
 F -->|Yes| G["04 · Save profile and linked CRM case"]
 G --> H["Open dashboard and continue in the same advisor"]
 E -. Leave and return .-> I["Resume at saved question"]
 I --> E
 H --> P["Edit profile or study destinations"]
 P --> Q{"Newer shared details?"}
 Q -->|Yes| S["Refresh and review the caller or student edit"]
 S --> P
 Q -->|No| T["Save profile and CRM case together"]
 T -->|Interrupted| U["Check saved details and retry the same changes"]
 U --> P
 T -->|Saved| V["Student and scoped staff see the same preferences"]
 H --> J["05 · Explore possible matches"]
 J --> M{"Active course matches destination, intended degree and subject?"}
 M -->|Yes| N["Show course matches first"]
 M -->|No| O["Label country-only suggestions for review"]
 N --> K["06 - Save once and rank choices"]
 O --> K
 K --> W["Scoped managers and assigned caller see the order"]
 W --> X["After conversion the current counselor sees the order"]
 classDef built fill:#dcfce7,stroke:#15803d,color:#14532d
 classDef verify fill:#fff1ce,stroke:#b45309,color:#78350f
 class A,B,E,F,G,H,P,Q,S,T,U,V built
 class C,D,I,J,M,N,O,K,W,X verify
 linkStyle default stroke:#2563eb,stroke-width:2px
```

**University exercise.** Compare a course match with a country-only suggestion. Have the counselor check entry conditions, fees against the student's budget and intake availability before recommending an application. In Universities, save three choices and move the last to first under My preferences. Refresh the staff preference panel. Compare names and positions. Remove one choice in a second tab. A stale reorder must reload the latest set. Verify the new counselor sees it after handoff and that no application has started.

**Profile training exercise.** Open the student profile. Have the assigned caller update the subject. Saving the older form should show a conflict. Record any unsaved changes before refreshing. Review the latest subject, choose two destinations and save. Compare the student and home branch views. A retry should leave one case and the same chat history.

For the training demo, start once without a referral and once with a partner code. Leave during verification and return. After verifying, leave during a study question and sign back in. Change the destination in a second tab. An older confirmation must leave the portal locked. Review the updated destination and confirm it in the same advisor chat. Open the dashboard and check that the partner sees only the referred case. This walkthrough still needs browser acceptance.

Green marks a locally implemented step. Amber identifies a dependency or a demonstration still needed. Every path still requires acceptance on the same release candidate.

**Ask the student to demonstrate** signing out after answering a question, returning, correcting one answer and confirming the summary. Try opening Universities before confirmation. Access must stay locked. Afterwards, compare the student profile with the staff record. Completed qualification, intended degree, destinations, subject, score and scale, intake, annual budget and currency must retain their meaning.

**Explain the result.** The student can continue asking questions in the advisor. A saved university records interest. A suggested course still needs eligibility, fee and intake checks. Ask for a staff call and verify where the request lands before promising that handoff.

## 2. Who is responsible for the student?

```mermaid
flowchart TD
 A["Open lead · retain referral and chat"] --> B["08a · Authorized manager assigns a caller"]
 B --> C{"Who calls?"}
 C --> D["Telecaller · assigned queue"]
 C --> E["Counselor · Leads to call"]
 D --> F["Log the contact and outcome"]
 E --> F
 F -->|Unreachable or not interested| G["Select a reason · type Other if needed"]
 F -->|Qualified| H["07 · Convert once"]
 H --> I["08b · Student waiting for a counselor"]
 I --> J["Manager assigns one counselor"]
 J --> K["My Students · same or different counselor"]
 A -. Explicit Super Admin exception .-> L["Direct conversion or counselor preselection"]
 L -->|Eligible selection at conversion| K
 L -->|No valid selection| I
 K --> M["09 · Agree on a course with the student"]
 classDef exception fill:#fff1ce,stroke:#b45309,color:#78350f
 class L exception
 linkStyle default stroke:#2563eb,stroke-width:2px
```

The numbers follow the original tracker. Stage 08 is split around conversion to show when each assignment happens. A counselor handling a call keeps their counselor role. Only the assigned caller handles ordinary conversion. If Ananya moves from caller A to counselor B, A retains personal work history and conversion credit. B becomes the single active counselor. A transfer must leave a reason and a record of who acted.

**Demonstrate three paths per branch.** Use a telecaller followed by a counselor, then a counselor who continues with the same student, then a counselor who hands off to a colleague. Refresh each queue. Expect one case, one conversion and one notice for each assignment recipient. Check that an unrelated branch cannot find the student in its ordinary list.

**Exceptions.** The owner authorized direct Super Admin conversion and exceptional assignment. Show the manager alert and audit trail separately. Confirm delivery to Admin and Branch Head before client sign-off. No fixed follow-up days were agreed for unsuccessful calls. Future-intake scheduling and split performance credit are deferred.

## 3. From preference to application and documents

```mermaid
flowchart TD
 A["06 · Student ranks universities"] --> B["Counselor proposes a shortlist"]
 B --> C{"Student accepts this choice?"}
 C -->|No| B
 C -->|Yes| D["09 · Assigned counselor starts one application"]
 D --> E["Track the actual course and intake"]
 E --> L["11 · Update progress and the next action"]
 L --> M["Show submission only when it actually occurs"]
 M --> N["12 · Verify the whole journey and obtain sign-off"]
 linkStyle default stroke:#2563eb,stroke-width:2px
```

**Application demonstration.** Ananya can rank three universities without creating an application. Start one accepted choice twice and check for one application and one start event. This remains a training target for application testing.

### 3A. Documents from setup to university submission

```mermaid
flowchart TD
  L["Library item · not asked"] -->|Ask students| S["Active setup item"]
  S -->|Eligible students only| U["One list per student and country"]
  P["Super Admin publishes a version"] --> A["Counselor activates matching country and degree"]
  A --> U
  R["Counselor requests one document"] --> U
  F["Staff-only files"] --> X["Private staff view · excluded from progress"]
  U --> G{"Upload allowed for this item?"}
  G -->|Locked| C["Counselor enables selected or all permitted files"]
  C --> D["Student uploads a file"]
  G -->|Enabled or directly requested| D
  D --> V{"File type and size valid?"}
  V -->|No| B["Explain the problem and select a valid file"]
  B --> D
  V -->|Yes| W{"Counselor reviews this version"}
  W -->|Reject| J["Show reason and one alert"]
  J --> K["Replace file and retain earlier version"]
  K --> G
  W -->|Approve| T["Update progress for Student, Counselor and Admin"]
  U -->|Permitted waiver| Y["Admin or Super Admin records reason and audit entry"]
  Y --> T
  T --> H{"Active country checklist and all mandatory requirements satisfied?"}
  H -->|No| O["Block submission and list missing items"]
  H -->|Yes| Z["Authorized staff may record university submission"]
```

**Training notes.** Publishing alone never activates a checklist or enables uploads. A named document or individual request can authorize its own upload. Revocation preserves existing files. Stop asking removes the setup requirement only. Another source can still require the same document. Optional items do not block submission. An approved file reusable across countries appears as already available. Revisions preserve the version the student started with.

**T09 demonstration in Hyderabad and Vizag**

1. Use a telecaller-converted student. Try PDF, JPG and PNG where allowed, then an invalid type and a file above the displayed limit.
2. Reject a transcript for a missing page. Check the reason, one alert and one prior version after replacement. Approval of the first of three mandatory items gives **33%**. Uploaded files awaiting review do not count. Waived requirements count as complete.
3. Reassign a student with an existing file. The new counselor can preview it. The former counselor, another counselor, another student, a telecaller and a partner cannot open it. Check Admin visibility within the configured branch scope.
4. If two reviews overlap during handoff, only one decision is saved. The second reviewer sees an already-reviewed message and should refresh. Check that no extra alert or file version appears.

**Ready for visible browser check.** [R1 development evidence](../../delivery/evidence.md) covers both branches. T09 remains open until the owner witnesses the controls, preview, correction, notification count and progress across all three portals. Application submission and cross-device synchronization require separate verification.

## 4. Choosing the right branch action

```mermaid
flowchart TD
 Q{"What does the manager need?"}
 Q -->|Check a possible duplicate| S["Search exact phone, email or student ID"]
 S --> R["Masked result · branch and status"]
 R -->|Need limited details| V["Request one read-only case summary"]
 Q -->|Change responsible branch| R1{"First placement or unconfirmed default?"}
 R1 -->|Yes| R2["Route now and notify receiving Branch Head"]
 R1 -->|No| T{"Who requests the transfer?"}
 Q -->|Cover leave or absence| C["Select a substitute and start and end times"]
 Q -->|Permanent staff responsibility| P["Users · Manage branches"]
 V --> A{"Super Admin decision"}
 T -->|Super Admin| Y
 T -->|Admin or Branch Head| B1{"Receiving Branch Head or Super Admin · separate reviewer"}
 B1 -->|Decline| D
 B1 -->|Approve once| Y["Move case and related work together"]
 Y --> N["Notify student once and show recent handover"]
 T --> N1["Notify Super Admin of request and decision"]
 C --> A
 A -->|Decline| D["Keep existing access and ownership"]
 A -->|Approve summary| X["Limited view · up to 24 hours"]
 A -->|Approve coverage| Z["Temporary casework · same role · up to 30 days"]
 X --> W["Expiry or revocation ends access"]
 Z --> W
 P --> H["Check history and separately review assigned work"]
 linkStyle default stroke:#2563eb,stroke-width:2px
```

| Role | Training exercise | Boundary to demonstrate |
|---|---|---|
| Student | Resume chat, rank choices, confirm a shortlist, correct an upload | Own record and permitted actions only |
| Telecaller | Contact a lead and retry conversion | No live case access after reassignment |
| Counselor | Switch between calling and My Students | A calling assignment alone gives no counseling ownership |
| Branch Head | Distribute branch work and request leave coverage | Cannot approve their own coverage or change permanent memberships |
| Admin | Manage eligible staff, assign cases, request a move | Check enforcement first. Global Admin visibility cannot demonstrate branch isolation |
| Super Admin | Review a transfer, revoke coverage, inspect history | Confirm branches, responsible people and reasons before acting |
| Agent or Freelancer | Open the referred student's permitted progress | A second partner must see none of that case |
| Accountant | Compare branch payments after a transfer | Temporary casework coverage must leave finance permissions unchanged |

## 5. Conversation, follow-up and escalation

This is the expected support journey from the CRM role definitions. Confirm it with two devices and an approved test provider before training it as complete.

```mermaid
flowchart TD
 A["Student opens the advisor thread"] --> B["Ask a question or request human help"]
 B --> M["Group unread messages by recipient and conversation"]
 M --> C["Assigned staff member reviews previous messages"]
 N["Refresh either counselor dashboard"] --> O["Show existing records without changing names or creating alerts"]
 O --> C
 C --> D{"Available during working hours?"}
 D -->|Yes| E["Reply in the correct student conversation"]
 D -->|No| F["Show absence and acknowledge the message"]
 F --> E
 E --> G["Compare web and WhatsApp history"]
 G --> H{"Concern unresolved?"}
 H -->|Yes| I["Student reports the message to Admin"]
 I --> J["Scoped manager reviews and escalates when required"]
 J --> K["Student checks the outcome"]
 H -->|No| L["Continue the next application step"]
 K --> L
 linkStyle default stroke:#2563eb,stroke-width:2px
```

**Two-branch demonstration · [18 December development checks](../../delivery/evidence.md#dashboard-read-safety).** Open separate synthetic counselor sessions and compare each student’s assigned advisor before and after repeated refreshes. Save a phone change in one profile. Only that counselor should change. Send two distinct messages in the same case. The assigned counselor should see one unread alert counting both messages. Dismiss it and refresh both sessions. The second counselor’s alerts should be unchanged. The visible demonstration is pending.

Send one simulated message twice with the same retry identifier. Check message count, sender, time and case identity. Compare the bell, sidebar and dashboard after dismissing or snoozing an alert. A resolved case must stay resolved. Confirm that a second student cannot open the first conversation.

## 6. Referral and financial visibility

```mermaid
flowchart TD
 A["Agent or Freelancer shares a referral"] --> B["Student signs up and resumes intake"]
 B --> C["Manager checks source and attributed partner"]
 C --> D{"Attribution confirmed?"}
 D -->|No| E["Review missing or invalid attribution"]
 D -->|Yes| F["Linked partner sees permitted progress"]
 F --> G["Conversion and application milestones"]
 G --> H["Check commission rule and invoice status"]
 G --> I["Accountant checks branch payment history"]
 H --> J["Reconcile with authorized finance reviewer"]
 I --> J
 linkStyle default stroke:#2563eb,stroke-width:2px
```

Compare a referred student, a direct signup and a manually entered lead. Keep the submitted code separate from confirmed attribution. A student payment and a partner commission have different owners and rules. No payout is implied by this demonstration. Commission calculation, invoice and payout acceptance remain separate.

## 7. What the client can sign off

| Demonstration | Evidence so far | Still needed |
|---|---|---|
| Joined signup and advisor | Local simulated verification, resume and access checks | Real code, signed receipt, mobile refresh and referral |
| Staff handoff | Six isolated handoffs across Hyderabad and Vizag | Scoped browser walkthrough, exceptional path and retry behavior |
| Preferences and applications | Ranking, consent, ownership and retry checks | Staff and student agreement through actual submission |
| Documents and tracking | R1 verified in isolated Hyderabad and Vizag tests | T09 visible walkthrough of section 3A, including inbox and progress |
| Branch management | Membership, search, transfer and coverage tested through APIs | Visible controls, inbox links, expiry and audit review |

For each demonstration record the tested version, date, roles, outcome, exception, evidence link and named approver. Use [the acceptance register](../../delivery/requirements.md) for the actual decision. The development record contains no final client acceptance.

## Assignment walkthrough · 17 December 2026

Ameerpet demonstrated two possible outcomes in the earlier walkthrough. A telecaller created both leads. The counselor who called and converted them retained one student and handed the other to a second counselor. In Kompally the telecaller converted the lead and a counselor took ownership.

During training, show the current counselor the earlier notes. Show the former caller only their own work and the transfer record. Confirm one active owner before retrying a delayed assignment. The [live review](../../delivery/evidence.md#production-audit) confirmed the three destinations only. Fresh role demonstrations and notification counts are pending.

## Catalogue imports

Development preview · Super Admin → Universities → Catalogue imports

~~~mermaid
flowchart TD
  A[Choose source and files] --> B[Inspect each sheet and confirm columns]
  B --> K[Confirm missing country and any borrowed headers]
  K --> C[Preview each file by country]
  C --> S[Skip unsuitable file and keep its audit rows]
  C --> D{Do all rows reconcile?}
  D -->|No| E[Review conflicts and rejected rows in CSV]
  E --> B
  D -->|Yes| F[Approve one file]
  F --> G[Verify search and saved universities]
  F --> H[Preview next file against current catalogue]
  H --> C
  G --> I[If needed undo newest batch first]
~~~

1. Select the source and confirm its priority. Use folder selection to retain relative paths. If choosing files individually, omit the Nexus Skipped folder yourself.
2. Check all sheet mappings, including programme name and level. For a sheet without a country column, select the suggested country or enter the correct ISO code. Confirm a matching header from another sheet only after checking column order. Equal width alone cannot prove the fields match. With no suitable header, keep the rows rejected. A matching saved template suggests columns for the next file. Inspect blank and missing-header sheets before continuing.
3. Compare each file total and country subtotal with new + updated + unchanged + conflict + rejected. Exact repeats count as unchanged. Export the full CSV for row numbers and reasons. Unknown countries appear as ??.
4. Use Skip file in preview for summary files, broken exports and single-sheet files without a reliable header. A skipped file stays in the audit history and needs a new upload to process again. Skip Masterdata.xlsx because it includes Deleted Universities. Leave retirement off when a country spans several files. Only select retirement for an authoritative complete country replacement and preview again. Approval applies one file atomically. An older preview must be refreshed after another approval.
5. Inspect source rows, compare a known saved university and check that only dated QS rankings appear to students when enabled. A rollback restores previous versions. Undo later imports first.

## Who handled this student?

Open Timeline on a lead or student. Filter by event type to find a call or conversion. The most recent event appears first.

```mermaid
flowchart TD
  A[Caller records work] --> B[Conversion records the person who converted]
  B --> C[Counselor assignment or transfer]
  C --> D[Current owner sees complete timeline]
  C --> E[Former caller sees own calling entries and read-only student summary and case chat within branch scope]
  B --> F[Admin counts credit by actor, independent of current owner]
  A --> I[Chat shows Telecaller while calling]
  I --> J[After conversion the assigned counselor replies as Counselor]
  J --> K[Earlier messages keep their sender role and count in the student profile]
  B --> G[Close calling alerts and mark linked staff notices read]
  B --> H[Counselor caller retains credit and read-only history in Leads to call → Converted by me]
```

## Application destination and document review

```mermaid
flowchart TD
  A[Recommend a university and course] --> B[Student consents]
  B --> C[Counselor confirms intake and starts application]
  C --> D[Choose matching degree and application country even outside preferences]
  D --> E[Activate published checklist and authorize uploads]
  E --> F[Review required documents and check earlier versions]
  F --> G{Required evidence complete for this destination?}
  G -->|No| F
  G -->|Yes| H[Record university reference and confirm submission]
  H --> I[Track the decision through offer acceptance]
```

Publish saves the current document choices. A school without listed programs allows a counselor to enter an area of interest. Confirm availability before applying. Shared files appear once in overall progress. Each country retains its own requirements.

### JOURNEY-1 · 20 December 2026

A student targeting Canada can apply to a university in Nepal. After starting the application, activate the matching Nepal checklist before submission. Enable uploads separately. A shared Resume appears once and can satisfy both countries after approval. Optional documents can remain outstanding. [Browser evidence](../../delivery/evidence.md#journey-1-browser)

### Advisor chat and deletion requests

```mermaid
flowchart TD
 A[Student asks a question] --> B{University question?}
 B -->|Yes| C[Search catalogue using saved study details]
 C --> D[Show available programs and ask counselor to confirm]
 B -->|No| E[Saved profile details, FAQ, general guidance or staff handoff]
 F[My Profile] --> G[Delete my account]
 G --> H[Confirm request]
 H --> K[End all sessions and stop routine messages]
 J[Public deletion page and verified phone OTP] --> K
 K --> I[Super Admin reviews within 30 days]
 I --> L[Permanent erasure and email confirmation]
```

Only sourced replies show a catalogue or FAQ label. Scroll up to read earlier messages and use New messages to return. In My Profile, type DELETE. Without the app, use /delete-account. Super Admin opens Deletion requests and reviews the deadline before approving permanent removal. Red indicates an overdue request. Check the email delivery result after approval.

Development preview, 22 Dec. A matching approved request counts once on the checklist. Students cannot replace or delete approved files. Verify a new WhatsApp number before saving it. Staff can update intake while changing application status.


## Public visitor journey · UI-2 preview

```mermaid
flowchart TD
 A[Public home] --> B[Countries and services]
 B --> C[Universities]
 C --> D[Search and explore programs]
 A --> E[Public advisor introduction]
 E --> F[Sign in]
 F --> G[Existing student verification and onboarding]
 A --> H[Delete account]
 H --> I[Request WhatsApp code]
 I --> J[Confirm request and see receipt]
```

[Claims and content for client review](../../delivery/public-site-client-review.md)
To change WhatsApp, open Profile → Change number. Enter the new number with its country code. Select Send code and enter the code received there. Verify and update saves it. Cancel leaves the old number active.

## Step 5 · Applications and journey · 25 Dec 2026

Open Applications to see active cases, including accepted offers. Use All for closed cases. A correction after an unsuccessful decision needs a reason. Home shows one task. Overdue or returned work comes first, then the nearest date, then undated tasks. Locked uploads wait until enabled. Changing or clearing an offer reply date sends one student alert.

```mermaid
flowchart TD
  A[Student consents] --> B[Counselor confirms course and starts once]
  B --> C[Check course, intake, documents and reference]
  C --> D[Record university submission]
  D --> E[Offer received]
  D --> F[Not successful]
  F -->|Record reason for correction| E
  E --> G[Counselor can set, change or clear reply date]
  G --> H[Student sees one next task on Home]
  H --> I[Accepted offer stays in staff Active]
```


## Step 4 · Documents and checklists · 25 Dec 2026

To remind a student without changing a deadline, leave the date untouched and press **Send reminder**. The student still sees how late it is. Clear the date to remove it, or choose today or later to reschedule.

Select a country from the catalogue and include at least one mandatory item. If another checklist is live for that country, check the level before publishing. A counselor activates it separately. If the list is empty, check the student’s destination and level before asking Super Admin to publish.

An individual request allows that file even when general uploads are off. Follow the file from **In review** to **Accepted** or **Needs a fix**. A corrected upload returns to **In review**.

25 Dec · PR #76 · Counselors can set or clear a request due date in India time. Check the date after reload in Student Documents and staff checklists. Bulk reminders preserve dates. No offer deadline changes.


### Word documents

```mermaid
flowchart LR
  A[Setup allows DOC or DOCX] --> B[Counselor requests file]
  B --> C[Student uploads permitted file up to 20 MB]
  C --> D[Counselor downloads for review]
```


### Admin consolidation

25 Dec 2026 · 847cceb · Admin consolidation, pending review. Staff combines working status and workload. Assign work includes both queues. Super Admin reviews deletion requests in Controls & activity → Approvals.

Use the role, branch and working status filters together. Select a name for attendance or a profile link for workload details.

```mermaid
flowchart TD
  D[Dashboard] --> S[Staff summary] --> F[Staff filters]
  F --> P[Caller and counselor profiles]
  D --> H[Recent assignments and handovers]
  A[Assign work] --> L[Leads for telecallers]
  A --> C[Students for counselors]
  X[Super Admin controls] --> R[Approvals] --> Q[Deletion requests]
```


**26 Dec 2026 · Step 7 in review.** Open a new document notice to review that student’s files. Mark all read applies to your own inbox. Academic details includes student notes and test scores. Chat supervision uses names when available.
