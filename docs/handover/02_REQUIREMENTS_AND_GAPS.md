# Requirements and open gaps
Source: owner requests in this project conversation, checked against the local implementation where stated. Items below are requirements or reported defects unless explicitly marked locally implemented. They are not claimed as live fixes.

## Student journey baseline
New signup opens shared chat. Verify WhatsApp first, reuse that verified number, then ask completed qualification, intended next degree, destination, field, score, intake and annual budget. Present an editable summary for confirmation before catalogue/preferences. Returning students resume saved progress. AI, telecaller and counselor should use one persisted conversation, with WhatsApp continuity.
BTech completed and Masters desired must be stored separately. Offer guidance/unknown answers where appropriate. Do not claim eligibility from the existing country-only catalogue filter. Home should show a clear next action after onboarding.

## Locally implemented, acceptance pending
Verification-first guards; removed phone from academic questions; signup chat redirect; highest_qualification versus target_degree; intake and ordered questions; summary confirmation/edit handling; false resume wording removed; preference/source preservation when editing profile. Commits 11b8de0 and 50dc3b3. No production claim.

## Next engineering priorities
1. Transactional profile/lead saves, retry handling and reconciliation. Current writes remain sequential.
2. Cross-portal readers and historical education records. Avoid guessing intended degrees from ambiguous old values.
3. Real browser/DB/WhatsApp onboarding: refresh every step, change phone, expired OTP, edits, duplicate submit and referred signup.
4. Multi-country choice and international number support; existing gate is India-oriented and intake remains limited.
5. Manual assignment permissions and branch isolation. Owner explicitly wants branch head/super admin control; general admin authority must be checked against the CRM permission policy. No default automatic counselor/telecaller assignment.

## Remaining product requirements
- Merge redundant navigation only when destinations/functions truly match: Leads/Hot leads; Students/With counselors; duplicate assignment controls.
- Counselors who telecall must edit required phone, country and field preferences before conversion. Keep telecalling and counseling ownership separate even for the same employee.
- Converted/resolved leads must leave waiting queues and stale snooze popups. Save completion and history must agree.
- One notification definition and per-recipient read/dismiss/snooze/resolved state across bell, sidebar and dashboard; persist through refresh/devices.
- Preserve referrals from link/code through signup, lead, conversion and staff views; verify agent/partner dashboards and access isolation.
- Preferences/rankings are separate from applications. Status must not say submitted before real submission. Counselor assignment remains explicit.
- Country/common document templates published by admin must appear in correct counselor/student checklist, with activation, upload, review and correction states.
- Student details should fill the content area while retaining staff navigation. Remove unnecessary blank space and duplicate home widgets.
- Show employee active/last-seen status accurately, distinct from workload. Decide inactivity semantics before implementing; never infer working merely from a login record.
- Review reminder jobs and remove unwanted recurring two-hour reminders. server/index.mjs still starts reminder, unassigned and comms jobs; this does not prove a particular two-hour rule remains active.
- Show counselor identity beside new/pending applications where required; verify existing behavior.
- Account/data deletion and authorized lead/employee deletion need defined access, dependencies, audit and retention behavior. No destructive action performed in this handover.
- Check clock-in/HR visibility by role and feature switches.
- Measure and fix slow saves and page load; production build currently warns about large chunks.

## Definition of done
Development complete + QA passed + evidence + acceptance. A passing unit suite alone does not close a user journey. The workbook is the execution tracker, with 28 tasks and 14 acceptance scenarios. Change architecture through its change register; one final production release follows completed development and testing.
