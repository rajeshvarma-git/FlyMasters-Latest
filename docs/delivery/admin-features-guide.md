# FlyMasters | Admin features and document guide

Step 4 review · A counselor can remind a student without resetting an overdue document deadline.

**18 December 2026 · Release 1 training draft** · [Reviewed version bc4c1cc](https://github.com/rajeshvarma-git/FlyMasters-Latest/tree/bc4c1cc) · [Client decisions](requirements.md#client-decisions-18-dec-2026) · [Evidence](evidence.md)

Use this guide to choose a document source, train a team member or check who can take the next action. **In use** means available in the reviewed software and intended for Phase 1. It does not certify live settings or client acceptance. **Off in Phase 1** and **Phase 2** describe release decisions. See the [status tracker](#status-tracker) for evidence.

## Choose the right document source

Ananya is applying for a UK master's degree. Start with the standard list. Use a separate request only for an extra item.

| Source | Who and when | Example and student experience |
|---|---|---|
| Country checklist | Super Admin publishes the standard version. The assigned counselor activates it for a matching student. | UK Masters includes Passport, Transcripts and IELTS. Ananya sees these once activated. Publishing alone changes nothing for her. |
| Documents setup | Super Admin or Admin sets extra requirements for a group or named students. Counselors work within their student and country scope. Branch Heads manage authorized branch items. | Add a portfolio for named design students. Named recipients are notified. Eligible extras appear alongside activated checklist items. |
| Individual request | The assigned counselor asks one student for a particular document. | Ask Ananya for an updated bank letter. This creates a personal request and can allow upload for that item alone. |
| Staff-only | A person with setup access marks an item private. This is a visibility setting, not another student list. | Keep an internal verification memo off Ananya's list. She cannot open the private file or receive a review alert for it. |

**If a university has its own requirement**, use a named document or individual request and identify the university in the instructions. The current builder does not enforce institution type or a named university. On R3 development, a mandatory extra counts toward submission by default, pending client confirmation. If it must block submission, confirm the appropriate checklist rule with Super Admin before proceeding.

### A. From publication to approval

```mermaid
flowchart TD
 A["Super Admin publishes UK Masters"] --> B{"Do country and course level match?"}
 B -->|No| C["Choose a matching checklist"]
 B -->|Yes| D["Counselor activates a version for Ananya"]
 D --> E["Student sees the list with ordinary uploads locked"]
 E --> F["Counselor enables all or selected types"]
 F --> G["Student uploads a permitted file"]
 X["Named extra or open individual request"] -->|Permission for that item| G
 G --> H{"File passes checks?"}
 H -->|No| I["Correct the type or size"]
 I --> G
 H -->|Yes| J["Assigned counselor previews the file"]
 J --> K{"Review outcome"}
 K -->|Reject| L["Give a reason and send one alert"]
 L --> M["Student replaces the file and prior version stays on record"]
 M --> H
 K -->|Approve| N["Update Student, Counselor and Admin progress"]
```

- **Permission.** Activation and upload authorization are separate. Withdrawing the general grant keeps files and history. Check for an open request or named permission if a specific upload is still available.
- **File checks.** Follow the formats and size displayed for each item. Active checklist files support PDF, JPG/JPEG and PNG when allowed. The system checks the file signature and size when saving the document. Renaming a different file does not make it valid.
- **Corrections.** Use the assigned counselor's review screen for this journey. A rejection needs a reason. If two counselors review the same version during a handoff, only one decision saves. The other reviewer should refresh after the already-reviewed message.
- **Version and reuse.** The student keeps the version active at activation, even after revision or retirement. If a UK passport item is already accepted when Canada is activated using the same master item, it can show as already available. A similar name alone is insufficient to guarantee reuse.
- **Progress.** Approved or waived mandatory items count. Optional and staff-only items do not. One of three gives 33%. Compare the same list across portals. For multiple lists, the student dashboard combines required items while staff can see percentages by list.

### B. From approved documents to an accepted offer

```mermaid
flowchart TD
 A["Student consents and assigned counselor starts the application"] --> B{"Active checklist covers the application country?"}
 B -->|No| C["Confirm country and activate the correct list"]
 C --> B
 B -->|Yes| D{"All applicable required items accepted or waived?"}
 D -->|No| E["Read the missing names and complete review"]
 E --> D
 D -->|Yes| F["Assigned counselor, Admin or Super Admin records reference or submission note"]
 F --> G["Submitted to university with time and staff member"]
 G --> H{"University response"}
 H -->|Waitlisted| I["Await a decision"]
 I --> H
 H -->|Unsuccessful| J["Record rejection and keep history"]
 H -->|Offer| K["Record offer received"]
 K --> L["Offer accepted ends Release 1 tracking"]
```

The two journeys can run in parallel. A student can start collecting documents before an application starts. **Internal approval is not university submission.** Record submission only after sending the application to the university. The portal records the event. If a student wants to withdraw, they ask the counselor. Staff record withdrawal and the case cannot reopen.

## Admin menu

The role shown for a menu item describes the Admin portal. Other portals may offer related actions. A visible menu item does not grant every action on that page. Use an approved training case for demonstrations.

### Universities

**In use · [CRM §2.6](#crm-26)** · Super Admin, Admin and Branch Head can browse. Super Admin maintains the catalogue. Admin and Super Admin can edit university information pages.

1. Search by country and university. Check the course, intake and cost against the client sheet.
2. On development, Super Admin opens Catalogue imports. [Confirm the mapping and reconcile the preview](../archive/2026-12-delivery/client-guide-to-2026-12-26.md#catalogue-imports) for each file. Leave retirement off for partial country files.
3. Review the university information page and publish verified details. Check the student view.

**Client input** — Course and university sheet, fees, entry requirements, sources and an owner for corrections.

### Documents setup

**In use · [CRM §2.6](#crm-26)** · Admin, Super Admin and Branch Heads have the menu. Counselors have their own setup screen. Library - not asked means the item has no audience yet. An authorized Admin can choose Ask students. Mandatory items then count toward progress and submission. A student linked to multiple lead IDs appears once.

1. Choose the document, permitted formats, size and whether it is required.
2. Choose all eligible students or named recipients. Use staff-only for internal records. Check recipients before saving.
3. Check the student's list and any personal request. Branch Heads can edit or switch off staff-created items in their own branch when ownership is established. The change is logged.

**Client input** — Extra items, countries, recipients, privacy, size limits and instructions.

### Country checklists

**In use · [CRM §2.6.2](#crm-262)** · Admin can inspect. Only Super Admin creates, publishes, revises or retires versions.

1. Create a draft with a name, country and course level. Select the master documents and mark the requirements.
2. Publish after review. For changes, revise and publish a new version.
3. On the student's record, activate the matching list and separately enable uploads. Use [flow A](#a-from-publication-to-approval).

**Client input** — One approved list per country and course level, including mandatory or optional status, expiry and examples.

### Status words

**In use · [CRM §2.6.2](#crm-262)** · Admin can inspect. Super Admin manages the vocabulary.

1. Choose the group, such as documents, applications or next steps.
2. Set the label, order, color and audience. Retire obsolete choices to preserve history.
3. Check the wording on the relevant screen. A new label does not add a new application step.

**Client input** — Preferred labels, order, audience and rejection reasons. Visa tracking is Phase 2.

### Message templates

**In use for in-app wording · Student WhatsApp updates are Phase 2 · [CRM §2.7](#crm-27)** · Admin and Super Admin draft. Super Admin approves and retires.

1. Choose a category and an in-app channel. Write the message and preview it with sample details.
2. Submit for review. Super Admin approves the version. Revise it when wording changes.
3. Use an active template permitted for the sender's role. WhatsApp templates also require Meta approval.

**Client input** — Approved wording, languages, recipient rules and approver. Q8 keeps WhatsApp verification codes in Release 1.

### AI FAQs & policies

**In use · [CRM §2.7](#crm-27)** · Admin and Super Admin edit. Branch Heads, counselors and telecallers have staff read access.

1. Review suggested topics. Save verified answers and policies with the correct category.
2. Check a covered question in the advisor chat. Check that an uncovered policy question goes to staff.
3. Correct outdated information in the article and repeat the check.

**Client input** — Approved FAQs, office hours, fees, policies, exceptions and escalation contacts.

### Automation

**Off in Phase 1 · [CRM §2.7](#crm-27)** · Admin and Super Admin can inspect and test. Super Admin manages rule changes and Stop all.

1. Inspect the event, audience, approved template, delay, quiet hours and daily cap.
2. New rules start off. Leave them off for Release 1. Tests can contact the entered address, so use only authorized test destinations.
3. Check rule states and delivery records. Super Admin can stop all rules. R3 staff reminders belong under Alerts.

**Client input** — Future events, limits, quiet hours and approval owners.

### Delivery log

**In use · [CRM §2.7](#crm-27)** · Super Admin, Admin and Branch Head have the menu. Staff reads follow the configured scope and can include entries without a branch.

1. Filter by channel and status. Find the relevant entry and time.
2. Distinguish queued, sent, skipped and failed. Review the recorded reason before requesting a retry. This page is read-only.

**Client input** — Channels to monitor and who investigates failures.

### Student chats

**In use · [CRM §2.7](#crm-27)** · Super Admin, Admin and Branch Head use the staff inbox within their access. Counselors and telecallers use their own assigned work. Students use their own advisor chat.

1. Open the inbox. Match the student's name and case before replying.
2. Read the recent thread and check the assigned staff member. Answer the question or pass it to the responsible person.
3. After handoff, check the new owner. Former callers keep their permitted work history without continuing access to the student's current conversation.

**Client input** — Hours, handoff rules and an escalation contact for each branch.

### Chat supervision

**In use · [CRM §2.7](#crm-27)** · Admin and Super Admin, within their permitted scope.

1. Choose the conversation type and open the relevant thread. Viewing is recorded.
2. To participate, choose Join and give the reason. The conversation receives a visible notice and the action is logged.
3. Send the supervisor's response and check that it appears under the correct identity.

**Client input** — Who supervises each team and when a manager should intervene.

### Reported chats

**In use · [CRM §2.7](#crm-27)** · Students can report concerns. Admin and Super Admin manage reports within scope.

1. Open the outstanding reports. Read the flagged message and the student's reason.
2. Investigate the conversation. Enter a resolution note and update the report status.
3. Check the resolved or dismissed list. Confirm separately what the student can see before promising a resolution notice.

**Client input** — Complaint categories, responsible manager and response targets.

### Notifications

**In use · [CRM §2.6.1](#crm-261)** · Super Admin, Admin and Branch Head have this menu. Other users receive notices in their own portals where supported.

1. Open the bell and follow the notice to the correct student or task. Check the unread count after opening it.
2. For an authorized manual notice, check the recipient and wording. Individual recipients must be in scope. A broadcast requires global access.
3. For a returned document, check the main bell for one review notice. The old Profile overview has been removed.

**Client input** — Recipients by event and approved wording for sensitive notices.

### Alerts

**In use · [CRM §2.6.1](#crm-261)** · Admin and Super Admin manage defaults. Branch Heads manage their own branch settings.

1. Find the event and check which rule applies. Personal settings take precedence over role, then branch, then the global default.
2. Select the available channels, sound, priority and repeat behavior. Confirm the saved setting.
3. Check the intended recipient and timing. The R3 plan prioritizes leads uncalled after two hours, then documents waiting for review and consent pending for over one day each.

**Client input** — Branch contacts, priority levels, working hours and quiet hours. The R3 reminders are pending.

### Controls & activity

**In use · [CRM §2.6.1, related oversight](#crm-261)** · Super Admin only.

1. Read the effect of a switch before changing it. Check readiness for sign-in changes.
2. Open Approvals, check the people and records involved and record the decision.
3. Use Activity log to verify actor, time and outcome. Undo is available only for supported actions. Use the separate membership and coverage screens for branch assignments.

**Client input** — Named approvers and the launch decision on Admin branch limits (Q11).

### Change history

**In use internally · [CRM §2.6, related configuration](#crm-26)** · Developer access is controlled by the configured email list. If the list is empty, Super Admin is the fallback.

1. Choose a configuration category and the change to investigate.
2. Compare the version, actor, time and changed values. Use the [GitHub history](history.md) for software releases and the [evidence log](evidence.md) for test results.

**Client input** — Authorized technical contact. No student details or credentials are needed.

### Help

**In use · [CRM §2.7, related support](#crm-27)** · Super Admin, Admin and Branch Head have the Admin Help menu.

1. Search by task or choose a topic such as Getting started or Catalog & docs.
2. Read the guidance. If it does not resolve the question, use the agreed support contact and describe the screen and action.

**Client input** — Confirm support contacts, hours and final training wording. Topic content already exists.

## Role and feature permissions

Read each cell as a normal task within the person's scope. **—** means no staff action in that feature. Access to an alert or summary does not grant access to a student file.

| Role | Documents | Checklists | Applications | Chats | Templates | Alerts | Controls |
|---|---|---|---|---|---|---|---|
| Super Admin | Setup and review | Publish and activate | Record submission, decisions and withdrawal | Global oversight | Draft, approve, retire | All settings | Manage |
| Admin | Setup and review | Inspect and activate | Record submission, decisions and withdrawal | Scoped oversight | Draft and submit | All settings | — |
| Branch Head | Own-branch setup rights, review | Activate for branch students | View history and internal review only | Branch inbox | Use permitted wording | Own branch | — |
| Counselor | Assigned cases, requests, review | Activate and authorize | Start after consent, update, withdraw | Assigned cases | Use permitted wording | Receive | — |
| Telecaller | — | No activation | No decisions | Assigned calling work | Use permitted wording | Receive | — |
| Student | Own permitted files | View own list | Consent, track, ask staff to withdraw | Own advisor and reports | — | Own notices | — |
| Partner | No files | No activation | Referral status if enabled | No student inbox | — | No staff settings | — |

**Scope notes.** Super Admin has global access. Admin branch limits depend on the existing enforcement setting. Q11 is open. The template menu and approval tools are separate from a staff member's permission to use approved wording. Staff outside the Admin menu may have additional server permissions described below.

## Needed from the client

| Please provide | What to include |
|---|---|
| University catalogue | University, country, campus, course, fees and currency, intakes, entry requirements and a source for each row. Identify the person who will maintain it after import. |
| Country checklists | One row per country, level and document. Include required or optional, allowed formats, maximum size, expiry and instructions. Use the same name for shared items. |
| University exceptions | Which universities need their own checklist? Give an example and say whether each extra must block submission. |
| Status words and rejection reasons | Approved labels, order, visibility, common correction reasons and sample instructions. |
| AI FAQs and policies | Signed-off answers, conditions, escalation contacts, office hours and a content owner. |
| Android | Client-owned Google Play developer account and authorized release access. |
| iOS, if confirmed | Apple Developer account and access to a Mac for builds. Confirm whether iOS joins the release scope. Use account invitations rather than sharing passwords. |

The remaining launch decisions are Admin branch limits (Q11) and the launch date and sign-off owner (Q17).

## CRM reference map

The links below connect menu guidance to the [original CRM Portal role definitions](https://docs.google.com/document/d/13-2lXIlKsB-HHuocBf5bYhePHwr5UFSX/edit?usp=drivesdk&ouid=110006050793238486613&rtpof=true&sd=true). Use the numbered sections in that document. Related references indicate the closest topic, without claiming the CRM explicitly specifies a particular screen.

### CRM 2.6

Country, document, university and course setup. See [configuration responsibilities](engineering.md#screen-write-and-receiving-portal).

### CRM 2.6.1

Sound, visual alerts and notification settings. See [staff reminders and launch decisions](requirements.md#client-decisions-18-dec-2026).

### CRM 2.6.2

Country checklists, status wording and progress. See [the student document workflow](../archive/2026-12-delivery/client-guide-to-2026-12-26.md#3a-stage-10--who-unlocks-documents).

### CRM 2.7

Communication, templates, chat oversight and automation. See [conversation and escalation](../archive/2026-12-delivery/client-guide-to-2026-12-26.md#5-conversation-follow-up-and-escalation).

## Differences at the original bc4c1cc review

1. **Checklist matching.** Activation checks country and course level. The builder's draft form does not offer a named university or institution-type filter. Stored intake, application stage, visa stage and institution type do not control activation. A version is pinned to the student when activated, not to each application when started.
2. **Visibility and upload locks.** An activated checklist replaces general profile-based defaults. Named items and individual requests have separate paths. They can authorize a specific type even when the general grant is off. Country approval is separate. Staff-only is a privacy setting.
3. **File and review guarantees.** The signature and size check described above is tied to matching activated items. The separate Admin review path does not enforce the same reason, single-winner or checklist synchronization rules as counselor review. Use counselor review for acceptance and compare progress before submission.
4. **Submission.** The check uses matching active country lists and lists marked All. It excludes private, optional and waived items. Standalone requests and extras do not independently block submission. No matching list blocks submission. Cross-country reuse depends on the same master item.
5. **Permissions and wording.** The Branch Head setup entry is hidden despite own-branch permissions. Admin can see builder controls but cannot publish. Catalogue imports and core edits require Super Admin. Status words do not replace the separate application workflow. The server also permits scoped staff to change own-branch alert settings beyond the Branch Head menu.
6. **Communication.** Automation rules start disabled but can be enabled. No live rule state was inspected. Existing student updates can still reach WhatsApp. Q8's OTP-only change and the complete reminder sequence are R3 work. Delivery log access can include records without a branch. Supervision respects scope.
7. **Other menus.** Controls, branch management and the configuration log are separate. Change history has a Super Admin fallback. Help has existing content. Notifications and Help are not universal Admin menu entries.
8. **Release scope.** Q18 records website and Android. The later proposal adds iOS to R4. Confirm the addition before promising delivery. F1 supersedes the earlier partner status controls. The referral view shows names and, where permitted, overall stage only.

## Status tracker

26 Dec 2026 · [Step 7](evidence.md#step-7-notifications-and-chat) in review. Check document links, read state, chat names and verification delivery outcomes after deployment.

25 Dec 2026 · 244e1bc · Controls & activity → Approvals counts both pending queues. Built and tested locally, including Chrome with simulated data. Hosted QA and client approval pending. [Evidence](evidence.md#approvals-and-messages).

25 Dec 2026 · 847cceb · Admin consolidation, pending review. Staff combines working status and workload. Assign work includes both queues. Super Admin reviews deletion requests in Controls & activity → Approvals.

25 Dec 2026 · f86c48b · One-task Home and reply-date alerts included.  [Applications](evidence.md#step-5-applications-and-journey) built and tested locally. Isolated Chrome components checked. Hosted QA and client approval pending.

25 Dec · Document setup Word formats · c29a012 built and tested locally. Hosted browser verification and client approval pending.

25 Dec · e35040d · PR #76 · Request dates, document words and catalogue selection tested locally. Browser and client re-review pending.


25 Dec · d3bd0b5 · Country checklist builder and document labels built and tested locally. Super Admin chooses a catalogue country and includes a mandatory document. Check the level before confirming another live list. [Verification](evidence.md#step-4-documents-and-checklists). Local Chrome checked the builder and staff review labels using simulated data. Hosted browser and client acceptance pending.

25 Dec · dd9bfce · Branches → To route · Choose a matching person and select **Link to this person**, or enter a reason and select **Dismiss**. Both close the review. Built and tested locally in both branches. Chrome checked with simulated responses. Hosted QA and client acceptance pending.

25 Dec · PR #75 · 3b08dfa · Reset password focuses the new field. Give login displays saved email separately.  Create account, Reset password and Give login built and locally tested. Chrome form checks passed on a clean profile. Saved-login QA and client acceptance pending. [Evidence](evidence.md#step-2-sign-in-and-sign-up).

24 Dec · Step 1 · bd5cbea · Updated by 9ad0fd7. Route new cases immediately. Super Admin transfers take effect at once. Other transfers require a decision by the receiving Branch Head or Super Admin. Local database checks and [evidence](evidence.md#step-1-branches-and-dates). Hosted review and client acceptance pending.

24 Dec · 06c85b8 and 82cf39e · Monitoring and crash recovery. [Local evidence](evidence.md#step-0-monitoring). No feature status or permission change. Client acceptance pending.

23 Dec 2026 · Reviewed fcbfbcd. [FINAL-LAUNCH](evidence.md#final-launch) consumes existing recovery controls. No Admin feature or switch changed. Production delivery and client acceptance remain open.

23 Dec 2026 · 5fdf1de · Student signup city and dual recovery passed simulated browser checks. Admin status unchanged. Integrated verification pending.

22 Dec 2026 · 791a539 · Student branch picker and read-only assignment passed local browser checks. Server integration and client approval pending. Admin permissions unchanged.

22 Dec 2026 · [UI-1 student QA](evidence.md#student-qa-december-22) · d864f59 · 1237 tests and 141 local browser checks passed. Programme match text awaits the server field. Admin status unchanged.

22 Dec 2026 · [UI-2 Services mobile performance · 4d2c74e](evidence.md#ui-2-services-mobile-performance). Public Services mobile Lighthouse median 72. Public page layouts and synthetic interactions passed locally. Content review pending. Admin permissions unchanged.
22 Dec 2026 · [UI-1 student launch QA · ed131d0](evidence.md#ui-1-student-launch-qa). Student filters omit loaded counts. Documents V2, 48 px mobile controls and the QA build passed local checks. Physical device review pending. Admin permissions unchanged.
22 Dec · LAUNCH-B Admin loading and alert delivery tested locally. Browser confirmation pending.

22 Dec 2026 - LAUNCH-A development. Local load gate passed at a9b2301. Server fixes through 73494bb passed 1,138 tests. Browser and device checks pending.

21 Dec · LAUNCH-A review of fe1564a. Users → Admin branch coverage built and API tested. Browser and client approval pending. Load gate failed.

**21 Dec 2026 · LAUNCH-A (development only).** Branch access, reminders, staff mobile and APK workflow changes. Local Node 20 suite passed 1,134/1,134. Visual 360 px QA, signed artifact and live timings pending. [Evidence](evidence.md#launch-a).
22 Dec 2026 · UI-1 review db8bed6. Student filters, fit chips and document status passed local checks. Rebase and repeat after Documents V2 and LAUNCH-A merge. No Admin feature status changed. Client acceptance pending. [Evidence](evidence.md)

22 Dec 2026 · UI-2 at 3b94551. Local Services mobile median 71 over five runs. [Metrics and request sizes](evidence.md#ui-2-services-mobile-verification--22-dec-2026). No Admin status changed. Local browser and build checks passed. Client acceptance pending.

22 Dec 2026 · UI-2 review 359a02a. Services performance still variable. Recheck the 69 target before approval. No Admin feature status changed. Client acceptance pending. [Evidence](evidence.md)

22 Dec 2026 · UI-2 at 18f13b0. No Admin feature status changed. Public pages built and tested locally, with Chrome checks on synthetic data. Client approval and live verification pending. [Evidence](evidence.md#ui-2-public-site)

**21 December 2026 · JOURNEY-2b CSP · 4585afd.** Counselor document preview, Finance invoices and public video embeds built. Node 20 focused checks passed 20/20. Visible browser, production reporting and owner approval pending. Finance availability and permissions unchanged.

**21 December 2026 · JOURNEY-2 review and 2b · 51a530e, b4e26ed, a8a0d41.** Node 20 and PostgreSQL passed 1,127/1,127. Search took 332 ms on 190,000 synthetic rows. Shared connections, login credit, import cleanup, advisor filters, session headers, CSP, university pagination and profile scroll changes built on dev. Browser, device and owner acceptance pending. Import now cleans display names and cities during apply. Existing data needs an approved maintenance run.

**21 December 2026 · System and Catalogue · d2cbd98.** Built and tested locally. Super Admin can send a paired Sentry test and preview raw import cleanup. Only applied imports older than 14 days qualify. Purging permanently disables Undo. No purge executed. Browser verification, hosted delivery and client approval pending. [Evidence](evidence.md#journey-2)

**21 December 2026 · OPS-A install correction · 7387c35.** Local development only. Node 20 clean install and web build passed with Capacitor postinstall enabled. No feature status or client acceptance change.

**21 December 2026 · OPS-A review · fb062f1.** Production accepts missing markers with a warning. Staging and previews require a staging marker. Separate reporting projects, scrubbed errors, endpoint traces and 5xx/network references built. Hosted and device checks pending. No feature classification or client acceptance changed.

**21 December 2026 · OPS-A · 7617468.** All portals and student Android. Request references, restricted monitoring, readiness, staging checks and encrypted backup job built. Hosted configuration, restore rehearsal, browser/device QA and owner sign-off pending. JOURNEY-3 verified in production per owner report. No Admin feature classification or approval changed. [Local evidence](evidence.md#ops-a)

**20 December 2026 · STORE-1 deletion · 9a9d2ae.** Profile confirmation, public phone OTP, session revocation, Super Admin queue and erasure built and locally tested in both branches. [QA evidence](evidence.md#student-erasure). Browser, device, provider delivery and client acceptance pending. Retention wording review is non-blocking.

**20 December 2026 · AI-1 and STORE-1 · 08fbafe.** Catalogue answers, case chat refresh, Nexus folder filtering, counselor document labels, reviewer demo and deletion requests built and locally tested. [Evidence and release holds](evidence.md#ai-1-and-store-1). Signing secrets, erasure policy, client copy, browser, device and client acceptance pending.

**20 December 2026 · JOURNEY-1 edge checks · 3ed53c0.** [50/50 focused tests](evidence.md#journey-1-edge-checks) passed with Hyderabad and Vizag fixtures. Visible profile and remaining browser checks still open.

**20 December 2026 · JOURNEY-1 browser · 3c8944f.** Hyderabad and Vizag reached offer accepted with one shared document at 100%. Branch employee visibility fixed and retested. Profile retry and full acceptance pending. [Browser evidence](evidence.md#journey-1-browser)

**20 December 2026 · JOURNEY-1 · ece48d7.** Catalogue, Documents setup, Checklist builder, Shortlists and Applications updated. Local checks passed. Browser and client checks pending. [Evidence](evidence.md#journey-1)

**20 December 2026 · HIST10–11 · 0af3317.** Case chat, student records and staff history — acting roles and Messages totals built and tested locally in both branches. Browser verification and client approval pending. [Evidence](evidence.md#case-message-roles)

**20 December 2026 · HIST7–9 · fa326f3.** Counselor conversion archive and rate, calling alerts and notification cleanup built and tested locally. Browser and client checks pending. [Evidence](evidence.md#conversion-archive)

**20 December 2026 · HIST1–6 · de21b39.** Leads, Students, Telecallers and Counselors — actor timelines, caller archive, conversion credit and case chat totals built and tested locally. Browser verification and client approval pending. [Evidence](evidence.md#lead-history)


**20 December 2026 · CAT7 · Development 4ab48dd.** [Local read benchmarks and workbook checks](evidence.md#cat7). Pending full 707-file reconciliation on a local copy, visible browser verification and client approval. Hold production imports.

**20 December 2026 · Catalogue v2 · Development 231f2e9.** Historical import checklist superseded by the 21 December JOURNEY-3 verification.

**20 December 2026 · FIX-C1–C5 · Development only.** [Node 20 and chat regression evidence](evidence.md#counselor-and-chat-fixes). Retest counselor state, consecutive questions, one open callback within 24 hours and Admin labels after review. Browser and client acceptance pending.


**19 December 2026 · Tabs and student mobile follow-up.** [T1–T2 and M1–M7](evidence.md#tabs-and-mobile) on development. Staff logins are independent per tab. Local a2ffbe5 passed 990/990, typecheck and build. Debug APK signature verified. Android retest, authenticated browser verification and client sign-off remain pending.


**19 December 2026 · AUTH A1–A13 on development.** [Identity and access evidence](evidence.md#auth-validation) covers registration, contact ownership, sign-in limits and staff name visibility. Local PostgreSQL 986/986, typecheck and build passed at implementation 3f13dee. Browser verification, real delivery and client acceptance remain pending.


**19 December 2026 · R4 development through 3e90c40.** Local regression 980/980, typecheck and web build passed. Student Android debug package built. Visible phone, cross-tab and live Android journeys pending. Release on hold. See [R4 evidence](evidence.md#r4-local-checks).


**19 December 2026 · F1–F3 and D1** · See [verification evidence](evidence.md) for the cleanup and remaining browser checks.

**19 December 2026 · S1–S7 · 369aa58** supersedes the earlier badge rules. [Current classifications](feature-status.md) use Beta only for a specific known issue. Menu and routing checks are automated. Visible QA and client approval remain pending.

**18 December 2026 · cdc7aca** · [Role and screen register](feature-status.md). Attendance, leave and HR administration use runtime switches. Payroll remains blocked even with HR enabled. Check the selected branch and role before comparing screens.

**18 December 2026 · Development dc93db5** supersedes the earlier menu and notification notes. Branch Heads open Documents setup within their scope. Admin must give a rejection reason. Only the assigned counselor approves activated checklist files. Confirm all three portals in visible QA.

**18 December 2026 · R3 development 9b48421** supersedes the baseline below for the four requested items. [See the test and migration record](evidence.md). Open Academic details on an assigned student to enter the completed qualification, next degree, intake, score and budget. Save and check that the new degree matches the checklist. Only the assigned counselor approves linked files in Documents. Admin or Super Admin can mark a checklist item not required with an audited reason. A mandatory named extra or one-off request counts toward country submission by default, pending confirmation. The Branch Head menu and remaining R3 items are outside this pass.

**R3 baseline · 18 December 2026 · 4a3fa78.** [Additional isolated testing](evidence.md) reproduced manual acceptance and submission without files in both branches. T08 and T09 are blocked until corrected. The owner reports visible publication and activation only for the checklist journey. Design 468843f has no runtime changes.

**Baseline 18 December 2026 · bc4c1cc.** Built describes implemented behavior. Tested records the scope of existing evidence, not a new test run. Pending means evidence for this exact feature and version has not been recorded. The [earlier headless run](browser-qa-cb68cc7.md) covered individual document requests and corrections. It does not establish visible T09 or T08 acceptance. See [R1 and R2 evidence](evidence.md).

| Feature | Built | Tested | Browser-verified | Client-approved |
|---|---|---|---|---|
| Universities | CAT7 built on dev 4ab48dd | 190k synthetic reads, History, mapping, skip and rollback | Browser pending with client data | Pending |
| Documents setup | F2 and F3 · Library activation and one picker entry per linked account | Both branches, progress and submission | Pending | Pending |
| Partner referrals | F1 · Name and permitted stage only | Referral isolation and restricted payload | Pending | Pending |
| Country checklists | Country and level | R3 pinned values and synthetic mapping | T09 pending | Pending |
| Review and progress | Counselor approval, Admin waiver and unified summary | R3 evidence and count projection | T09 pending | Pending |
| Feature visibility | Simplified menus and retired dashboard redirects | Registry coverage, routing and server refusal | Pending | Pending |
| Student record | One academic editor and URL tabs | Tab key checks and shared loader tests | Save, request count and one-click checks pending | Pending |
| Applications | Active offers, submission checks and correction history | Step 5 two-branch tests | Chrome components passed, hosted T08 pending | Pending |
| Academic edits and conversion | Five fields, degree required | R3 scope, conflicts and audit | Pending | Pending |
| Counselor loading | Filtered reads and shared timer | Local timings only | Railway pending | Pending |
| Status words | Configurable groups | Permission checks | Pending | Pending |
| Message templates | Versioning and approval | Approval permissions | Pending | Pending |
| AI FAQs & policies | Article management | Client answers pending | Pending | Pending |
| Automation | Rules available, planned off | Permission checks | Live settings unverified | Pending |
| Delivery log | Filters and records | End-to-end pending | Pending | Pending |
| Student chats | Scoped inbox | Assignment and access checks | Visible handoff pending | Pending |
| Chat supervision | View, join and reply | Scope and join checks | Pending | Pending |
| Reported chats | Review and resolution | Scope checks | Pending | Pending |
| Notifications | Bell and OTP-only student WhatsApp by default | Transport guard | Visible QA pending | Pending |
| Alerts | Calling, review and consent reminders | Read, snooze and ownership | Pending | Pending |
| Controls & activity | Switches, approvals and audit | Selected access and coverage checks | Pending | Pending |
| Change history | Configuration log | End-to-end pending | Pending | Pending |
| Help | Searchable topics | Client content review pending | Pending | Pending |

22 Dec 2026 · QA smoke development. Super Admin sees the pending student name and email in Deletion requests. Use a branch transfer before assigning a counselor outside a student’s branch. Browser verification pending.
