> Kept for history. Not current. Use the [client guide](../../delivery/client-guide.md) and the [architecture](../../ARCHITECTURE.md).

# Roles and flows — who does what

One login has one role. The role decides which portal opens. Updated 29 Nov 2026.

| Role | Portal | Job |
|---|---|---|
| Student | Student | Profile, shortlists, documents, applications, chat |
| Telecaller | Telecaller | Call leads Admin assigns, log calls, convert |
| Counselor | Counselor | **Two jobs, one login**: telecall (Leads to call) and counsel (My Students) |
| Admin / Super Admin | Admin | Assign people, manage users, branches, finance |

## Where a person comes from (`lead_source`)

| Source | How it starts | Lead status | Needs |
|---|---|---|---|
| `student_site` / `student_chat` | Student signs up themselves | Hot lead | Admin assigns a telecaller or counselor |
| `admin_created` | Admin adds a Student on Admin → Users | Converted student | Admin assigns a counselor (no call needed) |
| other (WhatsApp, manual, agent) | Admin intake / WhatsApp | Lead | Admin assigns a telecaller |

Admin-created students are written as a converted `student_leads` record when the account is created
(`POST /api/users`). Without that record the student-directory pass in `core.mjs` invents a Hot lead.

## Lead to student

1. Admin gives a lead to a **telecaller** (Telecaller portal, or a counselor under **Leads to call**).
2. The caller logs calls: `POST /api/telecaller/leads/:id/contact` or `POST /api/counselor/leads/:id/contact`
   (same handler `logCallHandler`). Notes go to `lead.notes`, staff only.
3. The caller converts: needs phone, preferred countries, field of interest. The lead becomes a student, the
   telecaller leaves, status `unassigned`, Admin is notified.
4. Admin assigns a **counselor** (may be the same person). The student shows under **My Students**.

## Counselor portal navigation

- **Telecalling → Leads to call**: leads where this person is the assigned telecaller.
- **Counseling → My Students, Shortlists, Student Chat, Checklists, Documents, Applications**.
- Roles come from the SQL `user_roles` table; login ids can be `user-<uuid>` (`sqlCounselorKey` maps them for UUID columns).

## Privacy

Call notes live in `lead.notes` and are never shown to students.
