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
  for (const line of rows.trim().split("\n").filter(Boolean)) {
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

/branches|Branches|Maintain branch information.
/statuses|Status words|Manage permitted workflow wording.

/templates|Message templates|Review communication templates.
/knowledge|AI FAQs and policies|Maintain advisor knowledge.
/supervision|Chat supervision|Inspect conversations.
/escalations|Reported chats|Review escalations.

`)
group(managers,"/checklist-builder|Country checklists|Build and version country requirements.","beta","Only Super Admin publishes. Verify activation visibly.")
group(managers,"/automation|Automation|Configure event-based communication.","beta","Rules start disabled and student updates stay off.")
group(["super_admin"],`
/controls|Controls and activity|Manage protected switches and inspect audits.
`)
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
group(ops,"/partners|Agents & freelancers|Create partner accounts and referral links.","live","Commission terms stay Phase 2.");
group(["partner"],"/commissions|Commissions|Review earnings and invoices.","coming_soon",later);
group([...ops,"counselor","student"],`
/visa|Visa tracking|Follow visa milestones.
/enrolled|Enrolled|Record enrollment after acceptance.
/whatsapp-updates|WhatsApp updates|Deliver student notifications outside the portal.`,"coming_soon","Release 1 ends at offer acceptance and allows student OTP only.")
group(managers,`
/outreach/config|Email OAuth|Connect an outreach mailbox.
/outreach/templates|AI email templates|Prepare outreach email drafts.`,"coming_soon","Outreach integration is incomplete.")
group(["counselor"],"/availability|Availability|Manage working hours and absence.","coming_soon",later);
group(ops,"/branch-coverage|Branch coverage|Approve temporary cover and monitor expiry.")
group(ops,"/users|Users|Manage accounts and access.")
group(ops,"/alert-settings|Alert settings|Configure alert delivery.")
group(ops,"/comms-log|Delivery log|Review communication outcomes.")
group(ops,"/change-history|Change history|Inspect recorded configuration changes.")
group(managers,"/transfer-work|Transfer work|Reassign selected records.")
group([...ops,"telecaller"],"/signup|Staff signup|Open the account entry screen.","beta","Provision staff through authorized user management.")
group(["student"],"/travel|Travel packages|Browse trips and submit inquiries.","beta","Supplier fulfillment has not been verified.")
group(["student"],"/dashboard|Dashboard shortcut|Open the signed-in student dashboard.","beta","Use the canonical student links for onboarding checks.")
group(office,`/hr?tab=leave|Leave administration|Review leave requests.
/hr?tab=attendance|Attendance administration|Inspect attendance records.`,"beta","Requires HR_ENABLED.","hr")
group(ops,`/students/:id?tab=overview|Record summary|Read contact and academic details.
/students/:id?tab=checklist|Checklist and status|Activate matching requirements.
/students/:id?tab=documents|Student files|Review uploaded evidence.
/students/:id?tab=applications|Student applications|Review university submissions.
/students/:id?tab=shortlists|Student choices|Check ranked choices.
/students/:id?tab=chat|Counselor chat|Read the assigned conversation.
/students/:id?tab=telecaller|Caller chat|Read calling messages.
/students/:id?tab=ai|Advisor chat|Inspect advisor history.`,"beta","Verify one-click tab changes and live summary refresh.")
export function resolveFeature(portal:Portal, route:string, switches:Partial<Switches>={}) {
  const path = route.toLowerCase().split("?")[0].replace(/\/+$/, "") || "/";
  const entries = registry.filter(f=>f.portals.includes(portal));
  // A hidden menu must never make a deferred component mount on a direct URL.
  const blocked = registry.find(f=>f.status==="coming_soon" && f.route===path);
  const item = entries.find(f=>f.route===route) || entries.find(f=>f.route===path) ||
    entries.find(f=>f.route.includes(":") && new RegExp("^"+f.route.replace(/:[^/]+/g,"[^/]+")+"$").test(path));
  if (!item && blocked) return blocked;
  if (item?.flag && !switches[item.flag]) return {...item,status:"coming_soon" as const};
  return item;
}

group(managers,"/dashboard/admin|Legacy Admin|Open the older admin workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/analytics|Legacy Analytics|Open the older analytics workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/bulk-lead-assignment|Legacy Bulk Lead Assignment|Open the older bulk lead assignment workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/chat|Legacy Chat|Open the older chat workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/chat/active|Legacy Active|Open the older active workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/chat/analytics|Legacy Analytics|Open the older analytics workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/chat/history|Legacy History|Open the older history workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/countries|Legacy Countries|Open the older countries workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/db-test|Legacy Db Test|Open the older db test workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/debug|Legacy Debug|Open the older debug workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/document-review|Legacy Document Review|Open the older document review workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/documents|Legacy Documents|Open the older documents workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/hr|Legacy Hr|Open the older hr workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/lead-lifecycle|Legacy Lead Lifecycle|Open the older lead lifecycle workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/leads|Legacy Leads|Open the older leads workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing|Legacy Marketing|Open the older marketing workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing/analytics|Legacy Analytics|Open the older analytics workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing/campaigns|Legacy Campaigns|Open the older campaigns workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing/engagement|Legacy Engagement|Open the older engagement workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing/flows|Legacy Flows|Open the older flows workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing/templates|Legacy Templates|Open the older templates workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/marketing/upload|Legacy Upload|Open the older upload workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/media|Legacy Media|Open the older media workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/outreach|Legacy Outreach|Open the older outreach workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/outreach/analytics|Legacy Analytics|Open the older analytics workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/outreach/config|Legacy Config|Open the older config workspace.","coming_soon","Mailbox and AI integration are deferred.")
group(managers,"/dashboard/admin/outreach/conversations|Legacy Conversations|Open the older conversations workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/outreach/prospects|Legacy Prospects|Open the older prospects workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/outreach/templates|Legacy Templates|Open the older templates workspace.","coming_soon","Mailbox and AI integration are deferred.")
group(managers,"/dashboard/admin/shortlist|Legacy Shortlist|Open the older shortlist workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/test-prep|Legacy Test Prep|Open the older test prep workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel|Legacy Travel|Open the older travel workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-analytics|Legacy Travel Analytics|Open the older travel analytics workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-documents|Legacy Travel Documents|Open the older travel documents workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-emails|Legacy Travel Emails|Open the older travel emails workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-inquiries|Legacy Travel Inquiries|Open the older travel inquiries workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-inventory|Legacy Travel Inventory|Open the older travel inventory workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-leads|Legacy Travel Leads|Open the older travel leads workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-news|Legacy Travel News|Open the older travel news workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-offers|Legacy Travel Offers|Open the older travel offers workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-packages|Legacy Travel Packages|Open the older travel packages workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/travel-services|Legacy Travel Services|Open the older travel services workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/unassigned-students|Legacy Unassigned Students|Open the older unassigned students workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/universities|Legacy Universities|Open the older universities workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/users|Legacy Users|Open the older users workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/website|Legacy Website|Open the older website workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/admin/whatsapp|Legacy Whatsapp|Open the older whatsapp workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/analytics|Legacy Analytics|Open the older analytics workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/chat-history|Legacy Chat History|Open the older chat history workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/documents|Legacy Documents|Open the older documents workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/favorites|Legacy Favorites|Open the older favorites workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
group(managers,"/dashboard/shortlists|Legacy Shortlists|Open the older shortlists workspace.","beta","Legacy dashboard, separate from the staff portal. Verify data parity before use.")
