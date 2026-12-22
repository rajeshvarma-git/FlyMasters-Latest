import { ScreenState, LoadFailure } from "@shared/ScreenState";
import { ReleaseBadge, ReleaseGate } from "@shared/ReleaseUI";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  ArrowRightLeft,
  BookOpen,
  Bell,
  BellRing,
  Building2,
  FileText,
  Activity,
  Flag,
  Eye,
  History,
  ListChecks,
  MessageSquareText,
  ScrollText,
  Workflow,
  Handshake,
  Receipt,
  ClipboardList,
  GraduationCap,
  AlarmClock,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Plane,
  Phone,
  PhoneCall,
  Shield,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@admin/lib/api";
import { captureException } from "@sentry/react";
import { useAuth } from "@admin/context/AuthContext";
import { displayName, initials, isConvertedStudent, openLeadNeedsOwner } from "@admin/lib/utils";
import { Button } from "@admin/components/ui/Button";
import { useAdminStore, refreshStore } from "@admin/lib/store";
import NotificationBell from "@admin/components/NotificationBell";
import AlertCenter from "@shared/components/AlertCenter";
import { useCaseUnread } from "@shared/lib/useCaseUnread";
import { useFeature } from "@shared/ReleaseUI";

/**
 * Menu visibility by role.
 *
 * Branch heads get the operational screens for their own branches (the data
 * itself is scoped server-side, this only hides what is irrelevant).
 * Accountants get HR and finance only — the CRM document limits them to
 * payroll, commissions, invoices and payouts.
 */
const ALL = ["admin", "super_admin", "branch_head", "accountant"];
const OPERATIONS = ["admin", "super_admin", "branch_head"];
const ADMIN_ONLY = ["admin", "super_admin"];

const groups = [
  {
    title: "Overview",
    roles: OPERATIONS,
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/alerts", label: "Lead Alerts", icon: AlarmClock, end: false },
    ],
  },
  {
    title: "CRM",
    roles: OPERATIONS,
    items: [
      { to: "/leads", label: "Leads & Applications", icon: PhoneCall, end: false },
      { to: "/telecallers", label: "Telecallers", icon: Phone, end: false },
      { to: "/students", label: "Students & Counselors", icon: GraduationCap, end: false },
      { to: "/team-status", label: "Team status", icon: Activity, end: false },
      { to: "/branch-coverage", label: "Branch coverage", icon: Building2, end: false },
      { to: "/transfer-work", label: "Transfer work", icon: ArrowRightLeft, end: false, roles: ADMIN_ONLY },
    ],
  },
  {
    title: "People",
    roles: OPERATIONS,
    items: [
      { to: "/users", label: "Users", icon: Users, end: false },
      { to: "/branches", label: "Branches", icon: Building2, end: false, roles: ADMIN_ONLY },
      { to: "/partners", label: "Agents & Freelancers", icon: Handshake, end: false, roles: OPERATIONS },
    ],
  },
  {
    title: "HR",
    roles: ALL,
    items: [
      { to: "/hr", label: "HR", icon: Wallet, end: false },
    ],
  },
  {
    // CRM 2.6 — what the Super Admin configures once and every branch then uses.
    title: "Catalog & setup",
    roles: OPERATIONS,
    items: [
      { to: "/universities", label: "Universities", icon: Plane, end: false },
      { to: "/documents-master", label: "Documents setup", icon: FileText, end: false, roles: OPERATIONS },
      { to: "/checklist-builder", label: "Country checklists", icon: ClipboardList, end: false, roles: ADMIN_ONLY },
      { to: "/statuses", label: "Status words", icon: ListChecks, end: false, roles: ADMIN_ONLY },
    ],
  },
  {
    // CRM 2.7 — everything that leaves the platform as a message.
    title: "Communication",
    roles: OPERATIONS,
    items: [
      { to: "/templates", label: "Message templates", icon: MessageSquareText, end: false, roles: ADMIN_ONLY },
      { to: "/knowledge", label: "AI FAQs & policies", icon: BookOpen, end: false, roles: ADMIN_ONLY },
      { to: "/automation", label: "Automation", icon: Workflow, end: false, roles: ADMIN_ONLY },
      { to: "/comms-log", label: "Delivery log", icon: ScrollText, end: false },
      { to: "/student-chat", label: "Student chats", icon: Eye, end: false },
      { to: "/supervision", label: "Chat supervision", icon: Eye, end: false, roles: ADMIN_ONLY },
      { to: "/escalations", label: "Reported chats", icon: Flag, end: false, roles: ADMIN_ONLY },
    ],
  },
  {
    title: "System",
    roles: OPERATIONS,
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell, end: false },
      { to: "/alert-settings", label: "Alerts", icon: BellRing, end: false },
      { to: "/deletion-requests", label: "Deletion requests", icon: ShieldCheck, end: false, roles: ["super_admin"] },
      { to: "/controls", label: "Controls & activity", icon: ShieldCheck, end: false, roles: ["super_admin"] },
      { to: "/change-history", label: "Change history", icon: History, end: false, developerOnly: true },
      { to: "/help", label: "Help", icon: HelpCircle, end: false },
    ],
  },
];

export default function AdminLayout() {
  const { user, signOut } = useAuth();
  const [testing,setTesting]=useState(false);
  const [testResult,setTestResult]=useState("");
  async function testError(){
    if(testing)return;
    setTesting(true);setTestResult("");
    try {await api("/config/test-error",{method:"POST",body:{}});}
    catch(error){
      if(!(error instanceof Error) || !error.message.includes("Manual monitoring test")){
        setTestResult("Test could not start. Check your session.");return;
      }
      try {throw new Error("FlyMasters manual browser test");}
      catch(browserError){captureException(browserError,{tags:{signal:"manual_test",portal:"admin"}});}
      setTestResult("Test triggered. Check both Sentry projects.");
    } finally {setTesting(false);}
  }
  const hr = useFeature("admin", "/hr");
  const [open, setOpen] = useState(false);
  // The configuration history is the developer's, not the whole office's.
  // The server decides; this only hides the menu entry so nobody meets a 403.
  const [isDeveloper, setIsDeveloper] = useState(false);
  useEffect(() => {
    void api<{ developer: boolean }>("/me/capabilities")
      .then((data) => setIsDeveloper(Boolean(data.developer)))
      .catch(() => setIsDeveloper(false));
  }, []);
  const store = useAdminStore(useLocation().pathname);
  const pendingDocs = store.documents.filter((item) => item.status === "uploaded" || item.status === "pending").length;
  const pendingLeave = store.leave.filter((item) => item.status === "pending").length;
  const unassigned = store.leads.filter((item) => isConvertedStudent(item) && !item.assigned_counselor_id).length;
  const noTelecaller = store.leads.filter((item) => openLeadNeedsOwner(item)).length;
  const unreadChats = useCaseUnread(60000);

  // Called as a function, not rendered as a nested component: a component defined inside render is a new type on
  // every render, which would reset the bell (and close its list) each time the store refreshes.
  const renderNav = () => (
    <>
      <div className="flex items-center gap-3 border-b border-white/10 p-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-white">
          <Shield className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Admin Portal</p>
          <p className="text-xs text-slate-400">Fly Masters</p>
        </div>
        {/* The one bell: at the top of the sidebar so it is always in view, never scrolled away. */}
        <NotificationBell placement="side" light />
      </div>
      <nav className="flex-1 overflow-y-auto py-4">
        {groups
          .filter((group) => !group.roles || group.roles.includes(String(user?.role)))
          .map((group) => ({
            ...group,
            items: group.items.filter(
              (item: any) =>
                (item.to !== "/hr" || (hr && hr.status !== "coming_soon")) &&
                (!item.roles || item.roles.includes(String(user?.role))) &&
                (!item.developerOnly || isDeveloper),
            ),
          }))
          .filter((group) => group.items.length > 0)
          .map((group) => (
          <div key={group.title} className="mb-3">
            <p className="px-4 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.title}</p>
            {group.title==="System" && user?.role==="super_admin" && <div className="px-5 py-2 text-sm">
              <button type="button" disabled={testing} onClick={testError}>{testing?"Sending…":"Send test error"}</button>
              <div role="status">{testResult}</div>
            </div>}
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `mx-2 mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                    isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5"
                  }`
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}<ReleaseBadge portal={user?.role as import("@shared/releaseStatus").Portal} route={item.to}/>
                {item.label === "Documents" && pendingDocs > 0 && (
                  <span className="ml-auto rounded-full bg-sky-500 px-1.5 text-[10px] font-bold text-white">{pendingDocs}</span>
                )}
                {item.label === "Counselors" && unassigned > 0 && (
                  <span className="ml-auto rounded-full bg-gold-500 px-1.5 text-[10px] font-bold text-navy-950">{unassigned}</span>
                )}
                {item.label === "Lead Alerts" && noTelecaller > 0 && (
                  <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{noTelecaller}</span>
                )}
                {item.label === "Student chats" && unreadChats > 0 && (
                  <span className="ml-auto rounded-full bg-violet-500 px-1.5 text-[10px] font-bold text-white">{unreadChats}</span>
                )}
                {item.label === "HR" && pendingLeave > 0 && (
                  <span className="ml-auto rounded-full bg-gold-500 px-1.5 text-[10px] font-bold text-navy-950">{pendingLeave}</span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
            {initials(user?.firstName, user?.lastName, user?.email)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{displayName(user?.firstName, user?.lastName)}</p>
            <p className="text-xs capitalize text-slate-400">{user?.role?.replace("_", " ")}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-slate-300 hover:bg-white/10"
          onClick={() => {
            void signOut();
          }}
        >
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Button variant="ghost" size="sm" className="fixed left-3 top-3 z-50 md:hidden" onClick={() => setOpen(!open)}>
        {open ? <X /> : <Menu />}
      </Button>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy-950 md:flex">
        {renderNav()}
      </aside>
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setOpen(false)} />
          <aside className="fixed left-0 top-0 z-50 flex h-full w-64 flex-col bg-navy-950 md:hidden">
            {renderNav()}
          </aside>
        </>
      )}
      <main className="flex-1 overflow-y-auto">
        {/* No top header: the bell lives at the top of the sidebar. */}
        <AlertCenter fetchJson={api} />
        <div className="p-4 pt-14 md:p-8 md:pt-8">
        {store.error && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <LoadFailure message={store.error} retry={()=>void refreshStore()}/>
          </div>
        )}
        {store.temporaryCoverage?.map(row=><div key={row.id} className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Temporary casework access · {row.branch_name} · Ends {new Date(row.ends_at).toLocaleString()}
        </div>)}
        {store.phase==="loading" && <div role="status" className="animate-pulse rounded-xl p-6 bg-slate-100">Loading admin records…</div>}
        {store.phase==="ready" && <ReleaseGate portal={user?.role as import("@shared/releaseStatus").Portal}><ScreenState><Outlet /></ScreenState></ReleaseGate>}
        </div>
      </main>
    </div>
  );
}
