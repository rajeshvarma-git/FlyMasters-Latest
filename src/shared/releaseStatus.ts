export type Portal = "admin" | "super_admin" | "branch_head" | "accountant" | "counselor" | "telecaller" | "student" | "partner";
export type Status = "live" | "beta" | "coming_soon";
export type Switches = {hr:boolean; counselorHr:boolean; telecallerHr:boolean};
export interface Feature {
  key:string; portals:Portal[]; route:string; label:string; status:Status;
  phase:"R1" | "Phase 2"; description:string; reason:string; flag?:keyof Switches;
}
export const registry: Feature[] = [];
const managers:Portal[] = ["admin","super_admin"];
const ops:Portal[] = [...managers,"branch_head"];
const office:Portal[] = [...ops,"accountant"];
const staff:Portal[] = [...office,"counselor","telecaller","partner"];
export const portals:Portal[] = [...staff,"student"];
function group(roles:Portal[], rows:string, status:Status="live", reason="", flag?:keyof Switches) {
  for (const line of rows.trim().split("\n")) {
    const [route,label,description] = line.split("|");
    registry.push({key:roles[0]+":"+route,portals:roles,route,label,description,status,reason,flag,
      phase:status==="coming_soon" ? "Phase 2" : "R1"});
  }
}
group(staff,"/staff|Staff sign-in|Authenticate and open the assigned portal.");
group(ops,`
/|Dashboard|Review branch workload and activity.
/alerts|Lead alerts|Find leads waiting for an owner.
/leads|Leads|Filter and assign calling work.
/leads/:id|Lead detail|Record calls and follow-ups.
/unassigned|Unassigned students|Open pending counselor assignments.
/students?view=assign|Assign counselor|Give a student a primary counselor.
/students?view=counselors|Counselor roster|Inspect counselor workloads.
/counselors|Counselors|Open the counselor roster.
/counselors/:id|Counselor detail|Review assigned students and workload.
/telecallers|Telecallers|View the calling team.
/telecallers/:id|Caller detail|Inspect calls and transfers.
/shortlists|Shortlists|Inspect student choices and consent.
/chat|Chat monitor|Read permitted conversations.
/student-chat|Student chats|Handle student questions.
/ai-chat|Advisor chat|Inspect advisor conversations.
/notifications|Notifications|Read account updates.
/team-status|Team status|Check team activity.
/transfer-work|Transfer work|Reassign selected records.
/universities|Universities|Manage the university catalogue.
/checklists|Checklist setup shortcut|Open document setup.
/help|Help|Read staff guidance.
/health|Help shortcut|Open support guidance.
/login|Login|Redirect to staff sign-in.
/auth|Authentication|Open the shared sign-in page.`)
group(ops,`
/students|Students|Review converted students and assignments.
/students/:id|Student record|Inspect academics and case history.`,"beta","Compare stage-only conversions and saved summaries across roles in the browser.")
group(ops,`
/applications|Applications|Open the application pipeline.
/leads?view=applications|Application pipeline|Review submissions and outcomes.
/documents|Documents|Review student uploads.
/documents-master|Documents setup|Target document requirements.`,"beta","Visible submission and file review checks are pending.")
group(managers,`
/users|Users|Manage accounts and access.
/branches|Branches|Maintain branch information.
/statuses|Status words|Manage permitted workflow wording.
/alert-settings|Alert settings|Configure alert delivery.
/templates|Message templates|Review communication templates.
/knowledge|AI FAQs and policies|Maintain advisor knowledge.
/supervision|Chat supervision|Inspect conversations.
/escalations|Reported chats|Review escalations.
/change-history|Change history|Inspect recorded configuration changes.
/comms-log|Delivery log|Review communication outcomes.`)
group(managers,"/checklist-builder|Country checklists|Build and version country requirements.","beta","Only Super Admin publishes. Verify activation visibly.")
group(managers,"/automation|Automation|Configure event-based communication.","beta","Rules start disabled and student updates stay off.")
group(["super_admin"],`
/controls|Controls and activity|Manage protected switches and inspect audits.
/branch-coverage|Branch coverage|Approve temporary cover and monitor expiry.`)
group(["counselor"],`
/|Counselor home|Review assigned work.
/leads|Leads to call|Work assigned calls and handoffs.
/chat|Student chat|Answer student messages.
/shortlists|Shortlists|Recommend courses and collect consent.
/profile|Profile|Review staff details.
/notifications|Notifications|Read assignment alerts.
/auth|Authentication|Open shared staff sign-in.
/login|Login|Open shared staff sign-in.`)
group(["counselor"],`
/students|My students|Manage assigned cases.
/checklists|Checklists and status|Activate matching versions and review progress.
/documents|Document review|Approve or reject uploaded files.
/documents/setup|Documents setup|Request documents for assigned students.
/applications|Applications|Start and track consented applications.`,"beta","Visible end-to-end document and application checks are pending.")
group(["telecaller"],`
/|Calling home|Review calling work.
/queue|Call queue|Open assigned leads.
/leads/:id|Lead workspace|Record the call and convert eligible leads.
/converted|Conversion history|Read permitted past work.
/notifications|Notifications|Read assignment updates.
/profile|Profile|Review staff details.
/chat|Chat|Follow assigned conversations.
/login|Login|Open staff sign-in.`)
group([...ops,"telecaller","counselor"],"/whatsapp|WhatsApp inbox|Review inbound conversations.","beta","Student outbound messaging is disabled.")
group(["counselor"],`
/whatsapp/leads|Lead inbox|Read incoming lead messages.
/whatsapp/students|Student inbox|Read incoming student messages.`,"beta","Outbound updates are off for Release 1.")
group(["partner"],`
/|Partner home|Open the referral list.
/referrals|Referrals|Track referred students.`)
group(["student"],`
/|Home|Explore study options.
/r/:code|Referral entry|Carry referral attribution into signup.
/auth|Student sign-in|Create or access a student account.
/chat|Advisor|Verify WhatsApp and complete onboarding.
/universities|University directory|Explore university information.
/services/:slug|Service detail|Read service information.
/destinations/:slug|Destination|Read country guidance.
/student/profile|Profile|Edit personal details.
/student/universities|Universities|Explore matches and save choices.
/student/shortlists|My shortlists|Rank choices and give consent.
/student/messages|Messages|Ask the advisor or staff a question.
/student/chat|Chat shortcut|Open the advisor conversation.
/student/telecaller-chat|Caller chat|Open calling support.
/student/notifications|Notifications|Read case updates.`)
group(["student"],`
/student|Dashboard|Review matches and the next available action.
/student/documents|Documents|Upload or replace authorized files.
/student/applications|My applications|Track university decisions.`,"beta","Visible journey checks remain open for T08–T10.")
const later = "Deferred by the Release 1 scope.";
group(office,"/hr|HR administration|Manage attendance and leave.","beta","Requires HR_ENABLED.","hr");
for (const role of ["telecaller","counselor"] as const)
  group([role],`/attendance|Attendance|Record attendance and review hours.
/leave|Leave|Submit and track leave requests.`,"beta","Requires the role HR switch.",role==="telecaller"?"telecallerHr":"counselorHr");
group([...office,"counselor","telecaller"],"/salary|Salary|Review payroll records.","coming_soon",later);
group(office,"/finance|Finance|Track payments, invoices and commissions.","coming_soon",later);
group(ops,"/partners|Associates|Manage partner agreements and commission terms.","coming_soon",later);
group(["partner"],"/commissions|Commissions|Review earnings and invoices.","coming_soon",later);
group([...ops,"counselor","student"],`
/visa|Visa tracking|Follow visa milestones.
/enrolled|Enrolled|Record enrollment after acceptance.
/whatsapp-updates|WhatsApp updates|Deliver student notifications outside the portal.`,"coming_soon","Release 1 ends at offer acceptance and allows student OTP only.")
group(managers,`
/outreach/config|Email OAuth|Connect an outreach mailbox.
/outreach/templates|AI email templates|Prepare outreach email drafts.`,"coming_soon","Outreach integration is incomplete.")
group(["counselor"],"/availability|Availability|Manage working hours and absence.","coming_soon",later);
export function resolveFeature(portal:Portal, route:string, switches:Partial<Switches>={}) {
  const path = route.split("?")[0].replace(/\/+$/, "") || "/";
  const entries = registry.filter(f=>f.portals.includes(portal));
  const item = entries.find(f=>f.route===route) || entries.find(f=>f.route===path) ||
    entries.find(f=>f.route.includes(":") && new RegExp("^"+f.route.replace(/:[^/]+/g,"[^/]+")+"$").test(path));
  if (item?.flag && !switches[item.flag]) return {...item,status:"coming_soon" as const};
  return item;
}
