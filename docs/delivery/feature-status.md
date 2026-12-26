> **Closed on 26 Dec 2026.** Kept for history. Current: [tracker](MASTER-TRACKER.md) · [issues](ISSUES.md) · [test log](TEST-LOG.md) · [architecture](../ARCHITECTURE.md).

# FlyMasters feature status

- **live** — Works within current permissions and switches. QA may still be pending.
- **beta** — Works with the listed known issue.
- **coming_soon** — Deferred and blocked. Only staff Salary keeps a Soon menu entry.
- **retired** — Old staff URL redirected to the current portal.

| Portal | Live | Beta | Soon | Retired |
|---|---:|---:|---:|---:|
| Admin | 60 | 0 | 7 | 55 |
| Super Admin | 61 | 0 | 7 | 55 |
| Branch Head | 50 | 0 | 5 | 0 |
| Accountant | 4 | 0 | 2 | 0 |
| Counselor | 19 | 0 | 5 | 0 |
| Telecaller | 13 | 0 | 1 | 0 |
| Partner | 3 | 0 | 1 | 0 |
| Student | 19 | 0 | 3 | 0 |

Counts include tabs and shortcuts. Shared entries count once per applicable role. HR needs its portal switch. Retired paths refer to the old staff dashboard only.

## Admin

| Status | Features |
|---|---|
| live | Advisor chat (`/ai-chat`), Advisor chat (`/students/:id?tab=ai`), Agents & freelancers, AI FAQs and policies, Alert settings, Application pipeline |
| live | Applications, Assign counselor, Assign work, Attendance administration, Authentication, Automation |
| live | Branch coverage, Branches, Caller chat, Caller detail, Change history, Chat monitor |
| live | Chat supervision, Checklist and status, Checklist setup shortcut, Counselor chat, Counselor detail, Counselor roster |
| live | Counselors, Country checklists, Dashboard, Deletion requests, Delivery log, Documents |
| live | Documents setup, Help, Help shortcut, HR administration, Lead detail, Leads |
| live | Leave administration, Login, Message templates, Notifications, Record summary, Reported chats |
| live | Shortlists, Staff, Staff sign-in, Staff signup, Status words, Student applications |
| live | Student chats, Student choices, Student files, Student record, Students, Team status |
| live | Telecallers, Transfer work, Unassigned students, Universities, Users, WhatsApp inbox |
| coming_soon | AI email templates, Email OAuth, Enrolled, Finance, Salary, Visa tracking |
| coming_soon | WhatsApp updates |

## Super Admin

| Status | Features |
|---|---|
| live | Advisor chat (`/ai-chat`), Advisor chat (`/students/:id?tab=ai`), Agents & freelancers, AI FAQs and policies, Alert settings, Application pipeline |
| live | Applications, Assign counselor, Assign work, Attendance administration, Authentication, Automation |
| live | Branch coverage, Branches, Caller chat, Caller detail, Change history, Chat monitor |
| live | Chat supervision, Checklist and status, Checklist setup shortcut, Controls and activity, Counselor chat, Counselor detail |
| live | Counselor roster, Counselors, Country checklists, Dashboard, Deletion requests, Delivery log |
| live | Documents, Documents setup, Help, Help shortcut, HR administration, Lead detail |
| live | Leads, Leave administration, Login, Message templates, Notifications, Record summary |
| live | Reported chats, Shortlists, Staff, Staff sign-in, Staff signup, Status words |
| live | Student applications, Student chats, Student choices, Student files, Student record, Students |
| live | Team status, Telecallers, Transfer work, Unassigned students, Universities, Users |
| live | WhatsApp inbox |
| coming_soon | AI email templates, Email OAuth, Enrolled, Finance, Salary, Visa tracking |
| coming_soon | WhatsApp updates |

## Branch Head

| Status | Features |
|---|---|
| live | Advisor chat (`/ai-chat`), Advisor chat (`/students/:id?tab=ai`), Agents & freelancers, Alert settings, Application pipeline, Applications |
| live | Assign counselor, Assign work, Attendance administration, Authentication, Branch coverage, Caller chat |
| live | Caller detail, Change history, Chat monitor, Checklist and status, Checklist setup shortcut, Counselor chat |
| live | Counselor detail, Counselor roster, Counselors, Dashboard, Delivery log, Documents |
| live | Documents setup, Help, Help shortcut, HR administration, Lead detail, Leads |
| live | Leave administration, Login, Notifications, Record summary, Shortlists, Staff |
| live | Staff sign-in, Staff signup, Student applications, Student chats, Student choices, Student files |
| live | Student record, Students, Team status, Telecallers, Unassigned students, Universities |
| live | Users, WhatsApp inbox |
| coming_soon | Enrolled, Finance, Salary, Visa tracking, WhatsApp updates |

## Accountant

| Status | Features |
|---|---|
| live | Attendance administration, HR administration, Leave administration, Staff sign-in |
| coming_soon | Finance, Salary |

## Counselor

| Status | Features |
|---|---|
| live | Applications, Attendance, Authentication, Checklists and status, Counselor home, Document review |
| live | Documents setup, Lead inbox, Leads to call, Leave, Login, My students |
| live | Notifications, Profile, Shortlists, Staff sign-in, Student chat, Student inbox |
| live | WhatsApp inbox |
| coming_soon | Availability, Enrolled, Salary, Visa tracking, WhatsApp updates |

## Telecaller

| Status | Features |
|---|---|
| live | Attendance, Call queue, Calling home, Chat, Conversion history, Lead workspace |
| live | Leave, Login, Notifications, Profile, Staff sign-in, Staff signup |
| live | WhatsApp inbox |
| coming_soon | Salary |

## Partner

| Status | Features |
|---|---|
| live | Partner home, Referrals, Staff sign-in |
| coming_soon | Commissions |

## Student

| Status | Features |
|---|---|
| live | Advisor, Caller chat, Chat shortcut, Dashboard, Dashboard shortcut, Destination |
| live | Documents, Home, Messages, My applications, My shortlists, Notifications |
| live | Profile, Referral entry, Service detail, Student sign-in, Travel packages, Universities |
| live | University directory |
| coming_soon | Enrolled, Visa tracking, WhatsApp updates |

## Retired routes

| Old staff URL | Destination |
|---|---|
| `/dashboard/admin` | `/admin` |
| `/dashboard/admin/analytics` | `/admin` |
| `/dashboard/admin/bulk-lead-assignment` | `/admin/leads` |
| `/dashboard/admin/chat` | `/admin/chat` |
| `/dashboard/admin/chat/active` | `/admin/chat` |
| `/dashboard/admin/chat/analytics` | `/admin/chat` |
| `/dashboard/admin/chat/history` | `/admin/chat` |
| `/dashboard/admin/counselors` | `/admin/counselors` |
| `/dashboard/admin/countries` | `/admin` |
| `/dashboard/admin/db-test` | `/admin` |
| `/dashboard/admin/debug` | `/admin` |
| `/dashboard/admin/document-review` | `/admin/documents` |
| `/dashboard/admin/documents` | `/admin/documents` |
| `/dashboard/admin/hr` | `/admin/hr` |
| `/dashboard/admin/lead-lifecycle` | `/admin/leads` |
| `/dashboard/admin/leads` | `/admin/leads` |
| `/dashboard/admin/marketing` | `/admin/automation` |
| `/dashboard/admin/marketing/analytics` | `/admin` |
| `/dashboard/admin/marketing/campaigns` | `/admin` |
| `/dashboard/admin/marketing/engagement` | `/admin/comms-log` |
| `/dashboard/admin/marketing/flows` | `/admin/automation` |
| `/dashboard/admin/marketing/templates` | `/admin/templates` |
| `/dashboard/admin/marketing/upload` | `/admin/leads` |
| `/dashboard/admin/media` | `/admin` |
| `/dashboard/admin/outreach` | `/admin` |
| `/dashboard/admin/outreach/analytics` | `/admin` |
| `/dashboard/admin/outreach/config` | `/admin` |
| `/dashboard/admin/outreach/conversations` | `/admin/comms-log` |
| `/dashboard/admin/outreach/prospects` | `/admin` |
| `/dashboard/admin/outreach/templates` | `/admin/templates` |
| `/dashboard/admin/settings` | `/admin` |
| `/dashboard/admin/shortlist` | `/admin/shortlists` |
| `/dashboard/admin/students` | `/admin/students` |
| `/dashboard/admin/test-prep` | `/admin` |
| `/dashboard/admin/travel` | `/admin` |
| `/dashboard/admin/travel-analytics` | `/admin` |
| `/dashboard/admin/travel-documents` | `/admin` |
| `/dashboard/admin/travel-emails` | `/admin` |
| `/dashboard/admin/travel-inquiries` | `/admin` |
| `/dashboard/admin/travel-inventory` | `/admin` |
| `/dashboard/admin/travel-leads` | `/admin` |
| `/dashboard/admin/travel-news` | `/admin` |
| `/dashboard/admin/travel-offers` | `/admin` |
| `/dashboard/admin/travel-packages` | `/admin` |
| `/dashboard/admin/travel-services` | `/admin` |
| `/dashboard/admin/unassigned-students` | `/admin/students?view=assign` |
| `/dashboard/admin/universities` | `/admin/universities` |
| `/dashboard/admin/users` | `/admin/users` |
| `/dashboard/admin/website` | `/admin` |
| `/dashboard/admin/whatsapp` | `/admin/whatsapp` |
| `/dashboard/analytics` | `/admin` |
| `/dashboard/chat-history` | `/admin/chat` |
| `/dashboard/documents` | `/admin/documents` |
| `/dashboard/favorites` | `/admin/shortlists` |
| `/dashboard/shortlists` | `/admin/shortlists` |

Regenerate with `node --import tsx scripts/feature-status.mjs` from [the registry](../../src/shared/releaseStatus.ts).
