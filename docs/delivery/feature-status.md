# FlyMasters feature status

Generated from [releaseStatus.ts](../../src/shared/releaseStatus.ts) with `node --import tsx scripts/feature-status.mjs`.

Counts include shared features in each relevant portal, plus shortcuts and individual tabs. Routes are relative to each portal except shared entry points and legacy dashboard paths.

Live means implemented in the route audit. Beta identifies restricted or unverified workflows. Neither classification means client acceptance. Phase 2 pages are read-only placeholders. HR is listed as Beta in the release plan and displays Soon when its runtime switch is off. No production switches were queried.

| Portal | Live | Beta | Soon |
|---|---:|---:|---:|
| Admin | 36 | 71 | 10 |
| Super Admin | 37 | 71 | 10 |
| Branch Head | 29 | 19 | 6 |
| Accountant | 1 | 3 | 2 |
| Counselor | 9 | 10 | 5 |
| Telecaller | 9 | 4 | 1 |
| Partner | 3 | 0 | 1 |
| Student | 14 | 5 | 3 |

## Admin

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Dashboard | `/` | live | R1 | Review branch workload and activity. | — |
| Advisor chat | `/ai-chat` | live | R1 | Inspect advisor conversations. | — |
| Alert settings | `/alert-settings` | live | R1 | Configure alert delivery. | — |
| Lead alerts | `/alerts` | live | R1 | Find leads waiting for an owner. | — |
| Applications | `/applications` | beta | R1 | Open the application pipeline. | Visible submission and file review checks are pending. |
| Authentication | `/auth` | live | R1 | Open the shared sign-in page. | — |
| Automation | `/automation` | beta | R1 | Configure event-based communication. | Rules start disabled and student updates stay off. |
| Branch coverage | `/branch-coverage` | live | R1 | Approve temporary cover and monitor expiry. | — |
| Branches | `/branches` | live | R1 | Maintain branch information. | — |
| Change history | `/change-history` | live | R1 | Inspect recorded configuration changes. | — |
| Chat monitor | `/chat` | live | R1 | Read permitted conversations. | — |
| Country checklists | `/checklist-builder` | beta | R1 | Build and version country requirements. | Only Super Admin publishes. Verify activation visibly. |
| Checklist setup shortcut | `/checklists` | live | R1 | Open document setup. | — |
| Delivery log | `/comms-log` | live | R1 | Review communication outcomes. | — |
| Counselors | `/counselors` | live | R1 | Open the counselor roster. | — |
| Counselor detail | `/counselors/:id` | live | R1 | Review assigned students and workload. | — |
| Legacy Admin | `/dashboard/admin` | beta | R1 | Open the older admin workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Bulk Lead Assignment | `/dashboard/admin/bulk-lead-assignment` | beta | R1 | Open the older bulk lead assignment workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Chat | `/dashboard/admin/chat` | beta | R1 | Open the older chat workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Active | `/dashboard/admin/chat/active` | beta | R1 | Open the older active workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/chat/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy History | `/dashboard/admin/chat/history` | beta | R1 | Open the older history workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Countries | `/dashboard/admin/countries` | beta | R1 | Open the older countries workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Db Test | `/dashboard/admin/db-test` | beta | R1 | Open the older db test workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Debug | `/dashboard/admin/debug` | beta | R1 | Open the older debug workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Document Review | `/dashboard/admin/document-review` | beta | R1 | Open the older document review workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Documents | `/dashboard/admin/documents` | beta | R1 | Open the older documents workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Hr | `/dashboard/admin/hr` | beta | R1 | Open the older hr workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Lead Lifecycle | `/dashboard/admin/lead-lifecycle` | beta | R1 | Open the older lead lifecycle workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Leads | `/dashboard/admin/leads` | beta | R1 | Open the older leads workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Marketing | `/dashboard/admin/marketing` | beta | R1 | Open the older marketing workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/marketing/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Campaigns | `/dashboard/admin/marketing/campaigns` | beta | R1 | Open the older campaigns workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Engagement | `/dashboard/admin/marketing/engagement` | beta | R1 | Open the older engagement workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Flows | `/dashboard/admin/marketing/flows` | beta | R1 | Open the older flows workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Templates | `/dashboard/admin/marketing/templates` | beta | R1 | Open the older templates workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Upload | `/dashboard/admin/marketing/upload` | beta | R1 | Open the older upload workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Media | `/dashboard/admin/media` | beta | R1 | Open the older media workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Outreach | `/dashboard/admin/outreach` | beta | R1 | Open the older outreach workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/outreach/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Config | `/dashboard/admin/outreach/config` | coming_soon | Phase 2 | Open the older config workspace. | Mailbox and AI integration are deferred. |
| Legacy Conversations | `/dashboard/admin/outreach/conversations` | beta | R1 | Open the older conversations workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Prospects | `/dashboard/admin/outreach/prospects` | beta | R1 | Open the older prospects workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Templates | `/dashboard/admin/outreach/templates` | coming_soon | Phase 2 | Open the older templates workspace. | Mailbox and AI integration are deferred. |
| Legacy Shortlist | `/dashboard/admin/shortlist` | beta | R1 | Open the older shortlist workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Test Prep | `/dashboard/admin/test-prep` | beta | R1 | Open the older test prep workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel | `/dashboard/admin/travel` | beta | R1 | Open the older travel workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Analytics | `/dashboard/admin/travel-analytics` | beta | R1 | Open the older travel analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Documents | `/dashboard/admin/travel-documents` | beta | R1 | Open the older travel documents workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Emails | `/dashboard/admin/travel-emails` | beta | R1 | Open the older travel emails workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Inquiries | `/dashboard/admin/travel-inquiries` | beta | R1 | Open the older travel inquiries workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Inventory | `/dashboard/admin/travel-inventory` | beta | R1 | Open the older travel inventory workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Leads | `/dashboard/admin/travel-leads` | beta | R1 | Open the older travel leads workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel News | `/dashboard/admin/travel-news` | beta | R1 | Open the older travel news workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Offers | `/dashboard/admin/travel-offers` | beta | R1 | Open the older travel offers workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Packages | `/dashboard/admin/travel-packages` | beta | R1 | Open the older travel packages workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Services | `/dashboard/admin/travel-services` | beta | R1 | Open the older travel services workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Unassigned Students | `/dashboard/admin/unassigned-students` | beta | R1 | Open the older unassigned students workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Universities | `/dashboard/admin/universities` | beta | R1 | Open the older universities workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Users | `/dashboard/admin/users` | beta | R1 | Open the older users workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Website | `/dashboard/admin/website` | beta | R1 | Open the older website workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Whatsapp | `/dashboard/admin/whatsapp` | beta | R1 | Open the older whatsapp workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Chat History | `/dashboard/chat-history` | beta | R1 | Open the older chat history workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Documents | `/dashboard/documents` | beta | R1 | Open the older documents workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Favorites | `/dashboard/favorites` | beta | R1 | Open the older favorites workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Shortlists | `/dashboard/shortlists` | beta | R1 | Open the older shortlists workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Documents | `/documents` | beta | R1 | Review student uploads. | Visible submission and file review checks are pending. |
| Documents setup | `/documents-master` | beta | R1 | Target document requirements. | Visible submission and file review checks are pending. |
| Enrolled | `/enrolled` | coming_soon | Phase 2 | Record enrollment after acceptance. | Release 1 ends at offer acceptance and allows student OTP only. |
| Reported chats | `/escalations` | live | R1 | Review escalations. | — |
| Finance | `/finance` | coming_soon | Phase 2 | Track payments, invoices and commissions. | Deferred by the Release 1 scope. |
| Help shortcut | `/health` | live | R1 | Open support guidance. | — |
| Help | `/help` | live | R1 | Read staff guidance. | — |
| HR administration | `/hr` | beta | R1 | Manage attendance and leave. | Requires HR_ENABLED. |
| Attendance administration | `/hr?tab=attendance` | beta | R1 | Inspect attendance records. | Requires HR_ENABLED. |
| Leave administration | `/hr?tab=leave` | beta | R1 | Review leave requests. | Requires HR_ENABLED. |
| AI FAQs and policies | `/knowledge` | live | R1 | Maintain advisor knowledge. | — |
| Leads | `/leads` | live | R1 | Filter and assign calling work. | — |
| Application pipeline | `/leads?view=applications` | beta | R1 | Review submissions and outcomes. | Visible submission and file review checks are pending. |
| Lead detail | `/leads/:id` | live | R1 | Record calls and follow-ups. | — |
| Login | `/login` | live | R1 | Redirect to staff sign-in. | — |
| Notifications | `/notifications` | live | R1 | Read account updates. | — |
| Email OAuth | `/outreach/config` | coming_soon | Phase 2 | Connect an outreach mailbox. | Outreach integration is incomplete. |
| AI email templates | `/outreach/templates` | coming_soon | Phase 2 | Prepare outreach email drafts. | Outreach integration is incomplete. |
| Associates | `/partners` | coming_soon | Phase 2 | Manage partner agreements and commission terms. | Deferred by the Release 1 scope. |
| Salary | `/salary` | coming_soon | Phase 2 | Review payroll records. | Deferred by the Release 1 scope. |
| Shortlists | `/shortlists` | live | R1 | Inspect student choices and consent. | — |
| Staff signup | `/signup` | beta | R1 | Open the account entry screen. | Provision staff through authorized user management. |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |
| Status words | `/statuses` | live | R1 | Manage permitted workflow wording. | — |
| Student chats | `/student-chat` | live | R1 | Handle student questions. | — |
| Students | `/students` | beta | R1 | Review converted students and assignments. | Compare stage-only conversions and saved summaries across roles in the browser. |
| Assign counselor | `/students?view=assign` | live | R1 | Give a student a primary counselor. | — |
| Counselor roster | `/students?view=counselors` | live | R1 | Inspect counselor workloads. | — |
| Student record | `/students/:id` | beta | R1 | Inspect academics and case history. | Compare stage-only conversions and saved summaries across roles in the browser. |
| Advisor chat | `/students/:id?tab=ai` | beta | R1 | Inspect advisor history. | Verify one-click tab changes and live summary refresh. |
| Student applications | `/students/:id?tab=applications` | beta | R1 | Review university submissions. | Verify one-click tab changes and live summary refresh. |
| Counselor chat | `/students/:id?tab=chat` | beta | R1 | Read the assigned conversation. | Verify one-click tab changes and live summary refresh. |
| Checklist and status | `/students/:id?tab=checklist` | beta | R1 | Activate matching requirements. | Verify one-click tab changes and live summary refresh. |
| Student files | `/students/:id?tab=documents` | beta | R1 | Review uploaded evidence. | Verify one-click tab changes and live summary refresh. |
| Record summary | `/students/:id?tab=overview` | beta | R1 | Read contact and academic details. | Verify one-click tab changes and live summary refresh. |
| Student choices | `/students/:id?tab=shortlists` | beta | R1 | Check ranked choices. | Verify one-click tab changes and live summary refresh. |
| Caller chat | `/students/:id?tab=telecaller` | beta | R1 | Read calling messages. | Verify one-click tab changes and live summary refresh. |
| Chat supervision | `/supervision` | live | R1 | Inspect conversations. | — |
| Team status | `/team-status` | live | R1 | Check team activity. | — |
| Telecallers | `/telecallers` | live | R1 | View the calling team. | — |
| Caller detail | `/telecallers/:id` | live | R1 | Inspect calls and transfers. | — |
| Message templates | `/templates` | live | R1 | Review communication templates. | — |
| Transfer work | `/transfer-work` | live | R1 | Reassign selected records. | — |
| Unassigned students | `/unassigned` | live | R1 | Open pending counselor assignments. | — |
| Universities | `/universities` | live | R1 | Manage the university catalogue. | — |
| Users | `/users` | live | R1 | Manage accounts and access. | — |
| Visa tracking | `/visa` | coming_soon | Phase 2 | Follow visa milestones. | Release 1 ends at offer acceptance and allows student OTP only. |
| WhatsApp inbox | `/whatsapp` | beta | R1 | Review inbound conversations. | Student outbound messaging is disabled. |
| WhatsApp updates | `/whatsapp-updates` | coming_soon | Phase 2 | Deliver student notifications outside the portal. | Release 1 ends at offer acceptance and allows student OTP only. |

## Super Admin

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Dashboard | `/` | live | R1 | Review branch workload and activity. | — |
| Advisor chat | `/ai-chat` | live | R1 | Inspect advisor conversations. | — |
| Alert settings | `/alert-settings` | live | R1 | Configure alert delivery. | — |
| Lead alerts | `/alerts` | live | R1 | Find leads waiting for an owner. | — |
| Applications | `/applications` | beta | R1 | Open the application pipeline. | Visible submission and file review checks are pending. |
| Authentication | `/auth` | live | R1 | Open the shared sign-in page. | — |
| Automation | `/automation` | beta | R1 | Configure event-based communication. | Rules start disabled and student updates stay off. |
| Branch coverage | `/branch-coverage` | live | R1 | Approve temporary cover and monitor expiry. | — |
| Branches | `/branches` | live | R1 | Maintain branch information. | — |
| Change history | `/change-history` | live | R1 | Inspect recorded configuration changes. | — |
| Chat monitor | `/chat` | live | R1 | Read permitted conversations. | — |
| Country checklists | `/checklist-builder` | beta | R1 | Build and version country requirements. | Only Super Admin publishes. Verify activation visibly. |
| Checklist setup shortcut | `/checklists` | live | R1 | Open document setup. | — |
| Delivery log | `/comms-log` | live | R1 | Review communication outcomes. | — |
| Controls and activity | `/controls` | live | R1 | Manage protected switches and inspect audits. | — |
| Counselors | `/counselors` | live | R1 | Open the counselor roster. | — |
| Counselor detail | `/counselors/:id` | live | R1 | Review assigned students and workload. | — |
| Legacy Admin | `/dashboard/admin` | beta | R1 | Open the older admin workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Bulk Lead Assignment | `/dashboard/admin/bulk-lead-assignment` | beta | R1 | Open the older bulk lead assignment workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Chat | `/dashboard/admin/chat` | beta | R1 | Open the older chat workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Active | `/dashboard/admin/chat/active` | beta | R1 | Open the older active workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/chat/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy History | `/dashboard/admin/chat/history` | beta | R1 | Open the older history workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Countries | `/dashboard/admin/countries` | beta | R1 | Open the older countries workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Db Test | `/dashboard/admin/db-test` | beta | R1 | Open the older db test workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Debug | `/dashboard/admin/debug` | beta | R1 | Open the older debug workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Document Review | `/dashboard/admin/document-review` | beta | R1 | Open the older document review workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Documents | `/dashboard/admin/documents` | beta | R1 | Open the older documents workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Hr | `/dashboard/admin/hr` | beta | R1 | Open the older hr workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Lead Lifecycle | `/dashboard/admin/lead-lifecycle` | beta | R1 | Open the older lead lifecycle workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Leads | `/dashboard/admin/leads` | beta | R1 | Open the older leads workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Marketing | `/dashboard/admin/marketing` | beta | R1 | Open the older marketing workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/marketing/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Campaigns | `/dashboard/admin/marketing/campaigns` | beta | R1 | Open the older campaigns workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Engagement | `/dashboard/admin/marketing/engagement` | beta | R1 | Open the older engagement workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Flows | `/dashboard/admin/marketing/flows` | beta | R1 | Open the older flows workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Templates | `/dashboard/admin/marketing/templates` | beta | R1 | Open the older templates workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Upload | `/dashboard/admin/marketing/upload` | beta | R1 | Open the older upload workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Media | `/dashboard/admin/media` | beta | R1 | Open the older media workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Outreach | `/dashboard/admin/outreach` | beta | R1 | Open the older outreach workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/admin/outreach/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Config | `/dashboard/admin/outreach/config` | coming_soon | Phase 2 | Open the older config workspace. | Mailbox and AI integration are deferred. |
| Legacy Conversations | `/dashboard/admin/outreach/conversations` | beta | R1 | Open the older conversations workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Prospects | `/dashboard/admin/outreach/prospects` | beta | R1 | Open the older prospects workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Templates | `/dashboard/admin/outreach/templates` | coming_soon | Phase 2 | Open the older templates workspace. | Mailbox and AI integration are deferred. |
| Legacy Shortlist | `/dashboard/admin/shortlist` | beta | R1 | Open the older shortlist workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Test Prep | `/dashboard/admin/test-prep` | beta | R1 | Open the older test prep workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel | `/dashboard/admin/travel` | beta | R1 | Open the older travel workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Analytics | `/dashboard/admin/travel-analytics` | beta | R1 | Open the older travel analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Documents | `/dashboard/admin/travel-documents` | beta | R1 | Open the older travel documents workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Emails | `/dashboard/admin/travel-emails` | beta | R1 | Open the older travel emails workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Inquiries | `/dashboard/admin/travel-inquiries` | beta | R1 | Open the older travel inquiries workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Inventory | `/dashboard/admin/travel-inventory` | beta | R1 | Open the older travel inventory workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Leads | `/dashboard/admin/travel-leads` | beta | R1 | Open the older travel leads workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel News | `/dashboard/admin/travel-news` | beta | R1 | Open the older travel news workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Offers | `/dashboard/admin/travel-offers` | beta | R1 | Open the older travel offers workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Packages | `/dashboard/admin/travel-packages` | beta | R1 | Open the older travel packages workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Travel Services | `/dashboard/admin/travel-services` | beta | R1 | Open the older travel services workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Unassigned Students | `/dashboard/admin/unassigned-students` | beta | R1 | Open the older unassigned students workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Universities | `/dashboard/admin/universities` | beta | R1 | Open the older universities workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Users | `/dashboard/admin/users` | beta | R1 | Open the older users workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Website | `/dashboard/admin/website` | beta | R1 | Open the older website workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Whatsapp | `/dashboard/admin/whatsapp` | beta | R1 | Open the older whatsapp workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Analytics | `/dashboard/analytics` | beta | R1 | Open the older analytics workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Chat History | `/dashboard/chat-history` | beta | R1 | Open the older chat history workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Documents | `/dashboard/documents` | beta | R1 | Open the older documents workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Favorites | `/dashboard/favorites` | beta | R1 | Open the older favorites workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Legacy Shortlists | `/dashboard/shortlists` | beta | R1 | Open the older shortlists workspace. | Legacy dashboard, separate from the staff portal. Verify data parity before use. |
| Documents | `/documents` | beta | R1 | Review student uploads. | Visible submission and file review checks are pending. |
| Documents setup | `/documents-master` | beta | R1 | Target document requirements. | Visible submission and file review checks are pending. |
| Enrolled | `/enrolled` | coming_soon | Phase 2 | Record enrollment after acceptance. | Release 1 ends at offer acceptance and allows student OTP only. |
| Reported chats | `/escalations` | live | R1 | Review escalations. | — |
| Finance | `/finance` | coming_soon | Phase 2 | Track payments, invoices and commissions. | Deferred by the Release 1 scope. |
| Help shortcut | `/health` | live | R1 | Open support guidance. | — |
| Help | `/help` | live | R1 | Read staff guidance. | — |
| HR administration | `/hr` | beta | R1 | Manage attendance and leave. | Requires HR_ENABLED. |
| Attendance administration | `/hr?tab=attendance` | beta | R1 | Inspect attendance records. | Requires HR_ENABLED. |
| Leave administration | `/hr?tab=leave` | beta | R1 | Review leave requests. | Requires HR_ENABLED. |
| AI FAQs and policies | `/knowledge` | live | R1 | Maintain advisor knowledge. | — |
| Leads | `/leads` | live | R1 | Filter and assign calling work. | — |
| Application pipeline | `/leads?view=applications` | beta | R1 | Review submissions and outcomes. | Visible submission and file review checks are pending. |
| Lead detail | `/leads/:id` | live | R1 | Record calls and follow-ups. | — |
| Login | `/login` | live | R1 | Redirect to staff sign-in. | — |
| Notifications | `/notifications` | live | R1 | Read account updates. | — |
| Email OAuth | `/outreach/config` | coming_soon | Phase 2 | Connect an outreach mailbox. | Outreach integration is incomplete. |
| AI email templates | `/outreach/templates` | coming_soon | Phase 2 | Prepare outreach email drafts. | Outreach integration is incomplete. |
| Associates | `/partners` | coming_soon | Phase 2 | Manage partner agreements and commission terms. | Deferred by the Release 1 scope. |
| Salary | `/salary` | coming_soon | Phase 2 | Review payroll records. | Deferred by the Release 1 scope. |
| Shortlists | `/shortlists` | live | R1 | Inspect student choices and consent. | — |
| Staff signup | `/signup` | beta | R1 | Open the account entry screen. | Provision staff through authorized user management. |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |
| Status words | `/statuses` | live | R1 | Manage permitted workflow wording. | — |
| Student chats | `/student-chat` | live | R1 | Handle student questions. | — |
| Students | `/students` | beta | R1 | Review converted students and assignments. | Compare stage-only conversions and saved summaries across roles in the browser. |
| Assign counselor | `/students?view=assign` | live | R1 | Give a student a primary counselor. | — |
| Counselor roster | `/students?view=counselors` | live | R1 | Inspect counselor workloads. | — |
| Student record | `/students/:id` | beta | R1 | Inspect academics and case history. | Compare stage-only conversions and saved summaries across roles in the browser. |
| Advisor chat | `/students/:id?tab=ai` | beta | R1 | Inspect advisor history. | Verify one-click tab changes and live summary refresh. |
| Student applications | `/students/:id?tab=applications` | beta | R1 | Review university submissions. | Verify one-click tab changes and live summary refresh. |
| Counselor chat | `/students/:id?tab=chat` | beta | R1 | Read the assigned conversation. | Verify one-click tab changes and live summary refresh. |
| Checklist and status | `/students/:id?tab=checklist` | beta | R1 | Activate matching requirements. | Verify one-click tab changes and live summary refresh. |
| Student files | `/students/:id?tab=documents` | beta | R1 | Review uploaded evidence. | Verify one-click tab changes and live summary refresh. |
| Record summary | `/students/:id?tab=overview` | beta | R1 | Read contact and academic details. | Verify one-click tab changes and live summary refresh. |
| Student choices | `/students/:id?tab=shortlists` | beta | R1 | Check ranked choices. | Verify one-click tab changes and live summary refresh. |
| Caller chat | `/students/:id?tab=telecaller` | beta | R1 | Read calling messages. | Verify one-click tab changes and live summary refresh. |
| Chat supervision | `/supervision` | live | R1 | Inspect conversations. | — |
| Team status | `/team-status` | live | R1 | Check team activity. | — |
| Telecallers | `/telecallers` | live | R1 | View the calling team. | — |
| Caller detail | `/telecallers/:id` | live | R1 | Inspect calls and transfers. | — |
| Message templates | `/templates` | live | R1 | Review communication templates. | — |
| Transfer work | `/transfer-work` | live | R1 | Reassign selected records. | — |
| Unassigned students | `/unassigned` | live | R1 | Open pending counselor assignments. | — |
| Universities | `/universities` | live | R1 | Manage the university catalogue. | — |
| Users | `/users` | live | R1 | Manage accounts and access. | — |
| Visa tracking | `/visa` | coming_soon | Phase 2 | Follow visa milestones. | Release 1 ends at offer acceptance and allows student OTP only. |
| WhatsApp inbox | `/whatsapp` | beta | R1 | Review inbound conversations. | Student outbound messaging is disabled. |
| WhatsApp updates | `/whatsapp-updates` | coming_soon | Phase 2 | Deliver student notifications outside the portal. | Release 1 ends at offer acceptance and allows student OTP only. |

## Branch Head

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Dashboard | `/` | live | R1 | Review branch workload and activity. | — |
| Advisor chat | `/ai-chat` | live | R1 | Inspect advisor conversations. | — |
| Alert settings | `/alert-settings` | live | R1 | Configure alert delivery. | — |
| Lead alerts | `/alerts` | live | R1 | Find leads waiting for an owner. | — |
| Applications | `/applications` | beta | R1 | Open the application pipeline. | Visible submission and file review checks are pending. |
| Authentication | `/auth` | live | R1 | Open the shared sign-in page. | — |
| Branch coverage | `/branch-coverage` | live | R1 | Approve temporary cover and monitor expiry. | — |
| Change history | `/change-history` | live | R1 | Inspect recorded configuration changes. | — |
| Chat monitor | `/chat` | live | R1 | Read permitted conversations. | — |
| Checklist setup shortcut | `/checklists` | live | R1 | Open document setup. | — |
| Delivery log | `/comms-log` | live | R1 | Review communication outcomes. | — |
| Counselors | `/counselors` | live | R1 | Open the counselor roster. | — |
| Counselor detail | `/counselors/:id` | live | R1 | Review assigned students and workload. | — |
| Documents | `/documents` | beta | R1 | Review student uploads. | Visible submission and file review checks are pending. |
| Documents setup | `/documents-master` | beta | R1 | Target document requirements. | Visible submission and file review checks are pending. |
| Enrolled | `/enrolled` | coming_soon | Phase 2 | Record enrollment after acceptance. | Release 1 ends at offer acceptance and allows student OTP only. |
| Finance | `/finance` | coming_soon | Phase 2 | Track payments, invoices and commissions. | Deferred by the Release 1 scope. |
| Help shortcut | `/health` | live | R1 | Open support guidance. | — |
| Help | `/help` | live | R1 | Read staff guidance. | — |
| HR administration | `/hr` | beta | R1 | Manage attendance and leave. | Requires HR_ENABLED. |
| Attendance administration | `/hr?tab=attendance` | beta | R1 | Inspect attendance records. | Requires HR_ENABLED. |
| Leave administration | `/hr?tab=leave` | beta | R1 | Review leave requests. | Requires HR_ENABLED. |
| Leads | `/leads` | live | R1 | Filter and assign calling work. | — |
| Application pipeline | `/leads?view=applications` | beta | R1 | Review submissions and outcomes. | Visible submission and file review checks are pending. |
| Lead detail | `/leads/:id` | live | R1 | Record calls and follow-ups. | — |
| Login | `/login` | live | R1 | Redirect to staff sign-in. | — |
| Notifications | `/notifications` | live | R1 | Read account updates. | — |
| Associates | `/partners` | coming_soon | Phase 2 | Manage partner agreements and commission terms. | Deferred by the Release 1 scope. |
| Salary | `/salary` | coming_soon | Phase 2 | Review payroll records. | Deferred by the Release 1 scope. |
| Shortlists | `/shortlists` | live | R1 | Inspect student choices and consent. | — |
| Staff signup | `/signup` | beta | R1 | Open the account entry screen. | Provision staff through authorized user management. |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |
| Student chats | `/student-chat` | live | R1 | Handle student questions. | — |
| Students | `/students` | beta | R1 | Review converted students and assignments. | Compare stage-only conversions and saved summaries across roles in the browser. |
| Assign counselor | `/students?view=assign` | live | R1 | Give a student a primary counselor. | — |
| Counselor roster | `/students?view=counselors` | live | R1 | Inspect counselor workloads. | — |
| Student record | `/students/:id` | beta | R1 | Inspect academics and case history. | Compare stage-only conversions and saved summaries across roles in the browser. |
| Advisor chat | `/students/:id?tab=ai` | beta | R1 | Inspect advisor history. | Verify one-click tab changes and live summary refresh. |
| Student applications | `/students/:id?tab=applications` | beta | R1 | Review university submissions. | Verify one-click tab changes and live summary refresh. |
| Counselor chat | `/students/:id?tab=chat` | beta | R1 | Read the assigned conversation. | Verify one-click tab changes and live summary refresh. |
| Checklist and status | `/students/:id?tab=checklist` | beta | R1 | Activate matching requirements. | Verify one-click tab changes and live summary refresh. |
| Student files | `/students/:id?tab=documents` | beta | R1 | Review uploaded evidence. | Verify one-click tab changes and live summary refresh. |
| Record summary | `/students/:id?tab=overview` | beta | R1 | Read contact and academic details. | Verify one-click tab changes and live summary refresh. |
| Student choices | `/students/:id?tab=shortlists` | beta | R1 | Check ranked choices. | Verify one-click tab changes and live summary refresh. |
| Caller chat | `/students/:id?tab=telecaller` | beta | R1 | Read calling messages. | Verify one-click tab changes and live summary refresh. |
| Team status | `/team-status` | live | R1 | Check team activity. | — |
| Telecallers | `/telecallers` | live | R1 | View the calling team. | — |
| Caller detail | `/telecallers/:id` | live | R1 | Inspect calls and transfers. | — |
| Unassigned students | `/unassigned` | live | R1 | Open pending counselor assignments. | — |
| Universities | `/universities` | live | R1 | Manage the university catalogue. | — |
| Users | `/users` | live | R1 | Manage accounts and access. | — |
| Visa tracking | `/visa` | coming_soon | Phase 2 | Follow visa milestones. | Release 1 ends at offer acceptance and allows student OTP only. |
| WhatsApp inbox | `/whatsapp` | beta | R1 | Review inbound conversations. | Student outbound messaging is disabled. |
| WhatsApp updates | `/whatsapp-updates` | coming_soon | Phase 2 | Deliver student notifications outside the portal. | Release 1 ends at offer acceptance and allows student OTP only. |

## Accountant

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Finance | `/finance` | coming_soon | Phase 2 | Track payments, invoices and commissions. | Deferred by the Release 1 scope. |
| HR administration | `/hr` | beta | R1 | Manage attendance and leave. | Requires HR_ENABLED. |
| Attendance administration | `/hr?tab=attendance` | beta | R1 | Inspect attendance records. | Requires HR_ENABLED. |
| Leave administration | `/hr?tab=leave` | beta | R1 | Review leave requests. | Requires HR_ENABLED. |
| Salary | `/salary` | coming_soon | Phase 2 | Review payroll records. | Deferred by the Release 1 scope. |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |

## Counselor

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Counselor home | `/` | live | R1 | Review assigned work. | — |
| Applications | `/applications` | beta | R1 | Start and track consented applications. | Visible end-to-end document and application checks are pending. |
| Attendance | `/attendance` | beta | R1 | Record attendance and review hours. | Requires the role HR switch. |
| Authentication | `/auth` | live | R1 | Open shared staff sign-in. | — |
| Availability | `/availability` | coming_soon | Phase 2 | Manage working hours and absence. | Deferred by the Release 1 scope. |
| Student chat | `/chat` | live | R1 | Answer student messages. | — |
| Checklists and status | `/checklists` | beta | R1 | Activate matching versions and review progress. | Visible end-to-end document and application checks are pending. |
| Document review | `/documents` | beta | R1 | Approve or reject uploaded files. | Visible end-to-end document and application checks are pending. |
| Documents setup | `/documents/setup` | beta | R1 | Request documents for assigned students. | Visible end-to-end document and application checks are pending. |
| Enrolled | `/enrolled` | coming_soon | Phase 2 | Record enrollment after acceptance. | Release 1 ends at offer acceptance and allows student OTP only. |
| Leads to call | `/leads` | live | R1 | Work assigned calls and handoffs. | — |
| Leave | `/leave` | beta | R1 | Submit and track leave requests. | Requires the role HR switch. |
| Login | `/login` | live | R1 | Open shared staff sign-in. | — |
| Notifications | `/notifications` | live | R1 | Read assignment alerts. | — |
| Profile | `/profile` | live | R1 | Review staff details. | — |
| Salary | `/salary` | coming_soon | Phase 2 | Review payroll records. | Deferred by the Release 1 scope. |
| Shortlists | `/shortlists` | live | R1 | Recommend courses and collect consent. | — |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |
| My students | `/students` | beta | R1 | Manage assigned cases. | Visible end-to-end document and application checks are pending. |
| Visa tracking | `/visa` | coming_soon | Phase 2 | Follow visa milestones. | Release 1 ends at offer acceptance and allows student OTP only. |
| WhatsApp inbox | `/whatsapp` | beta | R1 | Review inbound conversations. | Student outbound messaging is disabled. |
| WhatsApp updates | `/whatsapp-updates` | coming_soon | Phase 2 | Deliver student notifications outside the portal. | Release 1 ends at offer acceptance and allows student OTP only. |
| Lead inbox | `/whatsapp/leads` | beta | R1 | Read incoming lead messages. | Outbound updates are off for Release 1. |
| Student inbox | `/whatsapp/students` | beta | R1 | Read incoming student messages. | Outbound updates are off for Release 1. |

## Telecaller

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Calling home | `/` | live | R1 | Review calling work. | — |
| Attendance | `/attendance` | beta | R1 | Record attendance and review hours. | Requires the role HR switch. |
| Chat | `/chat` | live | R1 | Follow assigned conversations. | — |
| Conversion history | `/converted` | live | R1 | Read permitted past work. | — |
| Lead workspace | `/leads/:id` | live | R1 | Record the call and convert eligible leads. | — |
| Leave | `/leave` | beta | R1 | Submit and track leave requests. | Requires the role HR switch. |
| Login | `/login` | live | R1 | Open staff sign-in. | — |
| Notifications | `/notifications` | live | R1 | Read assignment updates. | — |
| Profile | `/profile` | live | R1 | Review staff details. | — |
| Call queue | `/queue` | live | R1 | Open assigned leads. | — |
| Salary | `/salary` | coming_soon | Phase 2 | Review payroll records. | Deferred by the Release 1 scope. |
| Staff signup | `/signup` | beta | R1 | Open the account entry screen. | Provision staff through authorized user management. |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |
| WhatsApp inbox | `/whatsapp` | beta | R1 | Review inbound conversations. | Student outbound messaging is disabled. |

## Partner

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Partner home | `/` | live | R1 | Open the referral list. | — |
| Commissions | `/commissions` | coming_soon | Phase 2 | Review earnings and invoices. | Deferred by the Release 1 scope. |
| Referrals | `/referrals` | live | R1 | Track referred students. | — |
| Staff sign-in | `/staff` | live | R1 | Authenticate and open the assigned portal. | — |

## Student

| Feature | Route | Status | Phase | What it does | Known issues or restrictions |
|---|---|---|---|---|---|
| Home | `/` | live | R1 | Explore study options. | — |
| Student sign-in | `/auth` | live | R1 | Create or access a student account. | — |
| Advisor | `/chat` | live | R1 | Verify WhatsApp and complete onboarding. | — |
| Dashboard shortcut | `/dashboard` | beta | R1 | Open the signed-in student dashboard. | Use the canonical student links for onboarding checks. |
| Destination | `/destinations/:slug` | live | R1 | Read country guidance. | — |
| Enrolled | `/enrolled` | coming_soon | Phase 2 | Record enrollment after acceptance. | Release 1 ends at offer acceptance and allows student OTP only. |
| Referral entry | `/r/:code` | live | R1 | Carry referral attribution into signup. | — |
| Service detail | `/services/:slug` | live | R1 | Read service information. | — |
| Dashboard | `/student` | beta | R1 | Review matches and the next available action. | Visible journey checks remain open for T08–T10. |
| My applications | `/student/applications` | beta | R1 | Track university decisions. | Visible journey checks remain open for T08–T10. |
| Chat shortcut | `/student/chat` | live | R1 | Open the advisor conversation. | — |
| Documents | `/student/documents` | beta | R1 | Upload or replace authorized files. | Visible journey checks remain open for T08–T10. |
| Messages | `/student/messages` | live | R1 | Ask the advisor or staff a question. | — |
| Notifications | `/student/notifications` | live | R1 | Read case updates. | — |
| Profile | `/student/profile` | live | R1 | Edit personal details. | — |
| My shortlists | `/student/shortlists` | live | R1 | Rank choices and give consent. | — |
| Caller chat | `/student/telecaller-chat` | live | R1 | Open calling support. | — |
| Universities | `/student/universities` | live | R1 | Explore matches and save choices. | — |
| Travel packages | `/travel` | beta | R1 | Browse trips and submit inquiries. | Supplier fulfillment has not been verified. |
| University directory | `/universities` | live | R1 | Explore university information. | — |
| Visa tracking | `/visa` | coming_soon | Phase 2 | Follow visa milestones. | Release 1 ends at offer acceptance and allows student OTP only. |
| WhatsApp updates | `/whatsapp-updates` | coming_soon | Phase 2 | Deliver student notifications outside the portal. | Release 1 ends at offer acceptance and allows student OTP only. |
