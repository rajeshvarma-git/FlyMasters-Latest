import { adminNotificationTarget } from "@admin/lib/notificationLink";
import { markAdminNotificationsRead } from "@admin/lib/store";
// // import { Link } from "react-router-dom";
// // import { BookOpen, FileText, GraduationCap, Phone, PhoneCall, Target, Users, Wallet } from "lucide-react";
// // import { format } from "date-fns";
// // import { useAdminStore } from "@admin/lib/store";
// // import { counselorLabel, displayName, isConvertedStudent, telecallerLabel } from "@admin/lib/utils";
// // import { Badge } from "@admin/components/ui/Badge";
// // import { Card } from "@admin/components/ui/Card";

// // export default function Dashboard() {
// //   const store = useAdminStore();
// //   const leads = store.leads.filter((lead) => !isConvertedStudent(lead));
// //   const students = store.leads.filter((lead) => isConvertedStudent(lead));
// //   const unassignedCounselor = students.filter((lead) => !lead.assigned_counselor_id);
// //   const unassignedTelecaller = leads.filter((lead) => !lead.assigned_telecaller_id);
// //   const hot = leads.filter((lead) => lead.lead_status === "hot");
// //   const pendingDocs = store.documents.filter((item) => !item.archived && (item.status === "uploaded" || item.status === "pending"));
// //   const pendingApps = store.applications.filter((item) => item.status === "pending_counselor" || item.status === "submitted");
// //   const pendingLeave = store.leave.filter((item) => item.status === "pending");
// //   const rate = store.leads.length ? Math.round((students.length / store.leads.length) * 100) : 0;
// //   const today = format(new Date(), "yyyy-MM-dd");
// //   const clockedIn = store.attendance.filter((row) => row.date === today && row.clock_in && !row.clock_out);

// //   const stats = [
// //     { label: "Leads", value: leads.length, icon: PhoneCall, to: "/leads" },
// //     { label: "Students", value: students.length, icon: GraduationCap, to: "/students" },
// //     { label: "Need counselor", value: unassignedCounselor.length, icon: Target, to: "/unassigned" },
// //     { label: "Hot leads", value: hot.length, icon: Flame, to: "/leads" },
// //     { label: "No telecaller", value: unassignedTelecaller.length, icon: Phone, to: "/leads" },
// //     { label: "Docs to review", value: pendingDocs.length, icon: FileText, to: "/documents" },
// //     { label: "Applications", value: pendingApps.length, icon: BookOpen, to: "/applications" },
// //     { label: "Conversion", value: `${rate}%`, icon: Users, to: "/students" },
// //   ];

// //   const recent = [...store.leads]
// //     .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))
// //     .slice(0, 8);

// //   return (
// //     <div>
// //       <div>
// //         <h1 className="text-2xl font-bold">Operations overview</h1>
// //         <p className="text-slate-600">Telecaller → convert → country counselor → documents & applications.</p>
// //       </div>

// //       <Card className="mt-4 border-sky-100 bg-sky-50/50 p-4 text-sm text-slate-700">
// //         <strong>Flymaster flow:</strong> User connects to telecaller → details captured → convert to student → admin assigns country counselor → checklist, applications, shortlist.
// //       </Card>

// //       <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
// //         {stats.map((item) => (
// //           <Link key={item.label} to={item.to}>
// //             <Card className="p-4 transition hover:-translate-y-0.5">
// //               <item.icon className="h-5 w-5 text-sky-500" />
// //               <p className="mt-3 text-2xl font-bold">{item.value}</p>
// //               <p className="text-sm text-slate-500">{item.label}</p>
// //             </Card>
// //           </Link>
// //         ))}
// //       </div>

// //       <div className="mt-6 grid gap-4 lg:grid-cols-2">
// //         <Card className="p-5">
// //           <div className="mb-3 flex items-center justify-between">
// //             <h2 className="font-semibold">Latest leads & students</h2>
// //             <Link to="/leads" className="text-sm text-sky-600">Open telecaller CRM</Link>
// //           </div>
// //           {recent.length === 0 && <p className="text-sm text-slate-500">No leads yet. They appear here from AI chat, signups, and telecallers.</p>}
// //           {recent.map((lead) => (
// //             <div key={lead.id} className="flex items-center justify-between gap-3 border-t py-3 first:border-0">
// //               <div>
// //                 <p className="font-medium">{displayName(lead.first_name, lead.last_name, lead.email)}</p>
// //                 <p className="text-xs text-slate-500">
// //                   {lead.preferred_countries.join(", ") || "No country"} ·{" "}
// //                   {isConvertedStudent(lead)
// //                     ? counselorLabel(store.counselors, lead.assigned_counselor_id)
// //                     : telecallerLabel(store.telecallers, lead.assigned_telecaller_id)}
// //                 </p>
// //               </div>
// //               <Badge value={isConvertedStudent(lead) ? "converted" : (lead.lead_status || "warm")} />
// //             </div>
// //           ))}
// //         </Card>

// //         <Card className="p-5">
// //           <h2 className="font-semibold">Counselors on shift today</h2>
// //           <p className="mt-1 text-sm text-slate-500">{clockedIn.length} clocked in · {unassignedCounselor.length} students need assignment</p>
// //           <div className="mt-4 space-y-3">
// //             {store.counselors.slice(0, 8).map((counselor) => {
// //               const assigned = store.leads.filter(
// //                 (lead) => isConvertedStudent(lead) && (lead.assigned_counselor_id === counselor.id || lead.assigned_counselor_id === counselor.auth_user_id),
// //               );
// //               const onShift = clockedIn.some((row) => row.counselor_id === counselor.id);
// //               return (
// //                 <div key={counselor.id} className="flex items-center justify-between rounded-xl border px-3 py-2">
// //                   <div>
// //                     <p className="text-sm font-medium">{displayName(counselor.first_name, counselor.last_name, counselor.email)}</p>
// //                     <p className="text-xs text-slate-500">
// //                       {assigned.length} {assigned.length === 1 ? "student" : "students"} · {(counselor.specializations || []).join(", ") || "General"}
// //                     </p>
// //                   </div>
// //                   <Badge value={onShift ? "assigned" : "cold"} />
// //                 </div>
// //               );
// //             })}
// //             {store.counselors.length === 0 && <p className="text-sm text-slate-500">No counselors yet.</p>}
// //           </div>
// //         </Card>
// //       </div>
// //     </div>
// //   );
// // }

// import { Link } from "react-router-dom";
// import { BookOpen, FileText, GraduationCap, Phone, PhoneCall, Target } from "lucide-react";
// import { format } from "date-fns";
// import { useAdminStore } from "@admin/lib/store";
// import { counselorLabel, counselorOwns, displayName, isConvertedStudent, telecallerLabel } from "@admin/lib/utils";
// import { Badge } from "@admin/components/ui/Badge";
// import { Card } from "@admin/components/ui/Card";

// export default function Dashboard() {
//   const store = useAdminStore();
//   const leads = store.leads.filter((lead) => !isConvertedStudent(lead));
//   const students = store.leads.filter((lead) => isConvertedStudent(lead));
//   const unassignedCounselor = students.filter((lead) => !lead.assigned_counselor_id);
//   const unassignedTelecaller = leads.filter((lead) => !lead.assigned_telecaller_id);
//   const hot = leads.filter((lead) => lead.lead_status === "hot");
//   const pendingDocs = store.documents.filter((item) => !item.archived && (item.status === "uploaded" || item.status === "pending"));
//   const pendingApps = store.applications.filter((item) => item.status === "pending_counselor" || item.status === "submitted");
//   const rate = store.leads.length ? Math.round((students.length / store.leads.length) * 100) : 0;
//   const today = format(new Date(), "yyyy-MM-dd");
//   const clockedIn = store.attendance.filter((row) => row.date === today && row.clock_in && !row.clock_out);

//   const stats = [
//     { label: "Leads", value: leads.length, icon: PhoneCall, to: "/leads" },
//     { label: "Students", value: students.length, icon: GraduationCap, to: "/students" },
//     { label: "Need counselor", value: unassignedCounselor.length, icon: Target, to: "/unassigned" },
//     { label: "Hot leads", value: hot.length, icon: Flame, to: "/leads" },
//     { label: "No telecaller", value: unassignedTelecaller.length, icon: Phone, to: "/leads" },
//     { label: "Docs to review", value: pendingDocs.length, icon: FileText, to: "/documents" },
//     { label: "Applications", value: pendingApps.length, icon: BookOpen, to: "/applications" },
//     { label: "Conversion", value: `${rate}%`, icon: Users, to: "/students" },
//   ];

//   const recent = [...store.leads]
//     .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))
//     .slice(0, 8);

//   return (
//     <div>
//       <div>
//         <h1 className="text-2xl font-bold">Operations overview</h1>
//         <p className="text-slate-600">Telecaller → convert → country counselor → documents & applications.</p>
//       </div>

//       <Card className="mt-4 border-sky-100 bg-sky-50/50 p-4 text-sm text-slate-700">
//         <strong>Flymaster flow:</strong> User connects to telecaller → details captured → convert to student → admin assigns country counselor → checklist, applications, shortlist.
//       </Card>

//       <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
//         {stats.map((item) => (
//           <Link key={item.label} to={item.to}>
//             <Card className="p-4 transition hover:-translate-y-0.5">
//               <item.icon className="h-5 w-5 text-sky-500" />
//               <p className="mt-3 text-2xl font-bold">{item.value}</p>
//               <p className="text-sm text-slate-500">{item.label}</p>
//             </Card>
//           </Link>
//         ))}
//       </div>

//       <div className="mt-6 grid gap-4 lg:grid-cols-2">
//         <Card className="p-5">
//           <div className="mb-3 flex items-center justify-between">
//             <h2 className="font-semibold">Latest leads & students</h2>
//             <Link to="/leads" className="text-sm text-sky-600">Open telecaller CRM</Link>
//           </div>
//           {recent.length === 0 && <p className="text-sm text-slate-500">No leads yet. They appear here from AI chat, signups, and telecallers.</p>}
//           {recent.map((lead) => (
//             <div key={lead.id} className="flex items-center justify-between gap-3 border-t py-3 first:border-0">
//               <div>
//                 <p className="font-medium">{displayName(lead.first_name, lead.last_name, lead.email)}</p>
//                 <p className="text-xs text-slate-500">
//                   {lead.preferred_countries.join(", ") || "No country"} ·{" "}
//                   {isConvertedStudent(lead)
//                     ? counselorLabel(store.counselors, lead.assigned_counselor_id)
//                     : telecallerLabel(store.telecallers, lead.assigned_telecaller_id)}
//                 </p>
//               </div>
//               <Badge value={isConvertedStudent(lead) ? "converted" : (lead.lead_status || "warm")} />
//             </div>
//           ))}
//         </Card>

//         <Card className="p-5">
//           <h2 className="font-semibold">Counselors on shift today</h2>
//           <p className="mt-1 text-sm text-slate-500">{clockedIn.length} clocked in · {unassignedCounselor.length} students need assignment</p>
//           <div className="mt-4 space-y-3">
//             {store.counselors.slice(0, 8).map((counselor) => {
//               const assigned = store.leads.filter(
//                 (lead) => isConvertedStudent(lead) && counselorOwns(counselor, lead.assigned_counselor_id),
//               );
//               const onShift = clockedIn.some((row) => row.counselor_id === counselor.id);
//               return (
//                 <div key={counselor.id} className="flex items-center justify-between rounded-xl border px-3 py-2">
//                   <div>
//                     <p className="text-sm font-medium">{displayName(counselor.first_name, counselor.last_name, counselor.email)}</p>
//                     <p className="text-xs text-slate-500">
//                       {assigned.length} {assigned.length === 1 ? "student" : "students"} · {(counselor.specializations || []).join(", ") || "General"}
//                     </p>
//                   </div>
//                   <Badge value={onShift ? "assigned" : "cold"} />
//                 </div>
//               );
//             })}
//             {store.counselors.length === 0 && <p className="text-sm text-slate-500">No counselors yet.</p>}
//           </div>
//         </Card>
//       </div>
//     </div>
//   );
// }

import { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, FileText, GraduationCap, LayoutDashboard, PhoneCall, Target } from "lucide-react";
import { format } from "date-fns";
import { useAdminStore } from "@admin/lib/store";
import { counselorLabel, displayName, isConvertedStudent, openLeadNeedsOwner, telecallerLabel } from "@admin/lib/utils";
import { Badge } from "@admin/components/ui/Badge";
import { Card } from "@admin/components/ui/Card";
import { HR_ENABLED } from "@shared/lib/features";
import { leadsCalledBy, studentsCounseledBy } from "@shared/workload";

export default function Dashboard() {
  const store = useAdminStore();
  const [workTab, setWorkTab] = useState<"counselors" | "telecallers">("counselors");
  const staffLabel = (id?: string) => {
    const person = store.users.find(user => user.id === id);
    return person ? [person.first_name, person.last_name].filter(Boolean).join(" ") || person.email : id || "Unassigned";
  };
  const exceptions = store.notifications.filter(n => !n.is_read &&
    (n.title === "Super Admin exception · Counselor already assigned" || n.title === "Action required · Preselected counselor unavailable"));
  const leads = store.leads.filter((lead) => !isConvertedStudent(lead));
  const students = store.leads.filter((lead) => isConvertedStudent(lead));
  const unassignedCounselor = students.filter((lead) => !lead.assigned_counselor_id);
  const stranded = store.leads.filter((lead) => openLeadNeedsOwner(lead));
  const pendingDocs = store.documents.filter((item) => !item.archived && (item.status === "uploaded" || item.status === "pending"));
  const pendingApps = store.applications.filter((item) => item.status === "pending_counselor" || item.status === "submitted");
  const monthKey = new Date().toISOString().slice(0, 7);
  const convertedThisMonth = students.filter(
    (lead) => String(lead.conversion_date || "").slice(0, 7) === monthKey,
  ).length;
  const today = format(new Date(), "yyyy-MM-dd");
  const clockedIn = store.attendance.filter((row) => row.date === today && row.clock_in && !row.clock_out);

  // Every tile opens a view that shows the records it counted. "Hot leads" was removed: it was a subset
  // of "Leads" (the same list, one filter apart), so it read as a duplicate tile.
  const stats = [
    { label: "Leads", value: leads.length, icon: PhoneCall, to: "/leads?owner=all" },
    { label: "Students", value: students.length, icon: GraduationCap, to: "/students" },
    { label: "Need counselor", value: unassignedCounselor.length, icon: Target, to: "/students?view=assign" },
    { label: "Converted this month", value: convertedThisMonth, icon: GraduationCap, to: "/students?converted=month" },
    { label: "Docs to review", value: pendingDocs.length, icon: FileText, to: "/documents?status=uploaded" },
    { label: "Applications to review", value: pendingApps.length, icon: BookOpen, to: "/leads?view=applications&status=needs_review" },
  ];

  // Two lists, shown as tabs: counselors by the students they hold, telecallers by the open leads they hold.
  const counselorRows = store.counselors.map((row) => ({
    id: row.id,
    name: displayName(row.first_name, row.last_name, row.email),
    note: (row.specializations || []).join(", ") || "General",
    count: studentsCounseledBy(store.leads, [row.id, row.auth_user_id]).length,
    unit: "student",
  }));
  const telecallerRows = store.telecallers.map((row) => ({
    id: row.id,
    name: displayName(row.first_name, row.last_name, row.email),
    note: row.can_telecall ? "Counselor who also telecalls" : "Telecaller",
    count: leadsCalledBy(store.leads, [row.id]).length,
    unit: "lead",
  }));
  const workload = workTab === "counselors" ? counselorRows : telecallerRows;

  const recent = [...store.leads]
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))
    .slice(0, 8);

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <LayoutDashboard className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
        </div>
      </div>

      {!!store.assignmentActivity?.length && (
        <details className="mb-4 rounded-xl border bg-white p-4">
          <summary className="cursor-pointer font-semibold">Recent assignments and handoffs</summary>
          <ol className="max-h-72 divide-y overflow-auto">
            {store.assignmentActivity.map(event => {
              const lead = store.leads.find(row => row.id === event.entity_id);
              return <li className="py-2 text-sm" key={event.id}>
                <strong>{lead?.first_name || "Case"} {lead?.last_name}</strong> · {event.kind} · {staffLabel(event.actor_id)} ({event.actor_role})
                <p>{event.from ? staffLabel(event.from) : "Unassigned"} → {staffLabel(event.to)} {event.reason && " · " + event.reason}</p>
                <time className="text-xs text-slate-500">{new Date(event.created_at).toLocaleString("en-IN")}</time>
              </li>;
            })}
          </ol>
        </details>
      )}
      {exceptions.length > 0 && (
        <Card className="mb-4 border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Super Admin assignments · {exceptions.length} unread</strong>
          {exceptions.slice(0, 3).map(item => (
            <p key={item.id} className="mt-1">{item.message}{" "}
              <Link className="font-semibold underline" to={adminNotificationTarget(item.action_url) || "/notifications"}
                onClick={() => void markAdminNotificationsRead({ ids: [item.id] })}>Review student</Link>
            </p>
          ))}
          <Link className="mt-2 inline-block underline" to="/notifications">All notifications</Link>
        </Card>
      )}
      {stranded.length > 0 && (
        <Card className="mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <strong>{stranded.length} lead{stranded.length === 1 ? "" : "s"} waiting for assignment.</strong>{" "}
          Student portal signups appear here until you assign a telecaller or counselor.{" "}
          <Link to="/alerts" className="font-semibold underline">Open Lead alerts</Link>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <Link key={item.label} to={item.to}>
            <Card className="p-4 transition hover:-translate-y-0.5">
              <item.icon className="h-5 w-5 text-sky-500" />
              <p className="mt-3 text-2xl font-bold">{item.value}</p>
              <p className="text-sm text-slate-500">{item.label}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Latest leads &amp; students</h2>
            <Link to="/leads" className="-my-1 py-1 text-sm text-sky-600">Open lead list</Link>
          </div>
          {recent.length === 0 && <p className="text-sm text-slate-500">Nothing yet. Leads appear here from signups and AI chat.</p>}
          {recent.map((lead) => (
            <div key={lead.id} className="flex items-center justify-between gap-3 border-t py-3 first:border-0">
              <div>
                <p className="font-medium">{displayName(lead.first_name, lead.last_name, lead.email)}</p>
                <p className="text-xs text-slate-500">
                  {lead.preferred_countries.join(", ") || "No country"} ·{" "}
                  {isConvertedStudent(lead)
                    ? counselorLabel(store.counselors, lead.assigned_counselor_id)
                    : telecallerLabel(store.telecallers, lead.assigned_telecaller_id)}
                </p>
              </div>
              <Badge value={isConvertedStudent(lead) ? "converted" : (lead.lead_status || "warm")} />
            </div>
          ))}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Employees workload</h2>
            <Link to="/team-status" className="-my-1 py-1 text-sm text-sky-600">View all</Link>
          </div>
          <div className="mb-3 flex gap-2" role="tablist" aria-label="Employees workload">
            {([
              ["counselors", `Counselors (${counselorRows.length})`],
              ["telecallers", `Telecallers (${telecallerRows.length})`],
            ] as const).map(([key, label]) => (
              <button
                key={key} type="button" role="tab" aria-selected={workTab === key} onClick={() => setWorkTab(key)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${workTab === key ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mb-3 text-xs text-slate-500">
            {workTab === "counselors" ? "Students each counselor holds" : "Open leads each telecaller holds"}
            {HR_ENABLED ? ` · ${clockedIn.length} clocked in` : ""}
          </p>
          <div className="space-y-3">
            {workload.slice(0, 10).map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{row.name}</p>
                  <p className="truncate text-xs text-slate-500">{row.note}</p>
                </div>
                <p className="shrink-0 text-right text-sm font-semibold text-navy-900">
                  {row.count} <span className="text-xs font-normal text-slate-500">{row.unit}{row.count === 1 ? "" : "s"}</span>
                </p>
              </div>
            ))}
            {workload.length === 0 && <p className="text-sm text-slate-500">{workTab === "counselors" ? "No counselors yet." : "No telecallers yet."}</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
