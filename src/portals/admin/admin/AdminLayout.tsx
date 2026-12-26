import { ScreenState, LoadFailure } from "@shared/ScreenState";
import { ReleaseBadge, ReleaseGate } from "@shared/ReleaseUI";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  ArrowRightLeft,
  BookOpen,
  Bell,
  BellRing,
  Building2,
  CalendarDays,
  ChevronDown,
  FileCheck2,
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
  PhoneCall,
  Shield,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { activeItem, dashboard, groupTotal, openAfterMove, refusedPage, showsDashboard, visibleGroups, type Counts } from "@admin/admin/adminMenu";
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
import { DialogHost } from "@shared/DialogHost";

/** Icons by address. The items, their names and their role rules live in adminMenu.ts. */
const icons: Record<string, typeof Shield> = {
  "/": LayoutDashboard,
  "/leads": PhoneCall, "/alerts": AlarmClock, "/students": GraduationCap, "/documents": FileCheck2,
  "/staff-directory": Activity, "/users": Users, "/transfer-work": ArrowRightLeft, "/branch-coverage": Building2,
  "/branches": Building2, "/partners": Handshake,
  "/hr?tab=leave": Wallet, "/hr?tab=attendance": CalendarDays,
  "/student-chat": Eye, "/supervision": Eye, "/escalations": Flag,
  "/templates": MessageSquareText, "/automation": Workflow, "/comms-log": ScrollText, "/knowledge": BookOpen,
  "/universities": Plane, "/documents-master": FileText, "/checklist-builder": ClipboardList, "/statuses": ListChecks,
  "/notifications": Bell, "/alert-settings": BellRing, "/controls": ShieldCheck,
  "/change-history": History, "/help": HelpCircle,
};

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
  const location = useLocation();
  const store = useAdminStore(location.pathname);
  const pendingDocs = store.documents.filter((item) => item.status === "uploaded" || item.status === "pending").length;
  const pendingLeave = store.leave.filter((item) => item.status === "pending").length;
  const unassigned = store.leads.filter((item) => isConvertedStudent(item) && !item.assigned_counselor_id).length;
  const noTelecaller = store.leads.filter((item) => openLeadNeedsOwner(item)).length;
  const unreadChats = useCaseUnread(60000);

  const viewer = { role: user?.role, hrLive: Boolean(hr && hr.status !== "coming_soon"), developer: isDeveloper };
  const menu = visibleGroups(viewer);
  const withDashboard = showsDashboard(viewer);
  // Exactly one item stands for the current page. Detail pages count as their list.
  const current = activeItem(menu, location.pathname, location.search, withDashboard);
  // Tied to the address, never to the label, so a renamed item keeps its count.
  const counts: Counts = {
    "/alerts": noTelecaller + unassigned, "/documents": pendingDocs,
    "/student-chat": unreadChats, "/hr?tab=leave": pendingLeave,
  };
  // The group of the current page opens by itself, also after a refresh or Back. One open at a time.
  const [openGroup, setOpenGroup] = useState<string | null>(() => openAfterMove(menu, current, null));
  const menuKey = menu.map((group) => group.title).join("|");
  useEffect(() => {
    setOpenGroup((previous) => openAfterMove(menu, current, previous));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search, current, menuKey]);
  const badge = (count: number, label: string) => count > 0 && (
    <span className="ml-auto rounded-full bg-rose-500 px-1.5 text-[11px] font-bold leading-5 text-white" aria-label={`${count} ${label}`}>{count}</span>
  );
  const itemClass = (active: boolean) =>
    `mx-2 mb-1 flex !min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? "bg-white/10 font-semibold text-white" : "text-slate-300 hover:bg-white/5"}`;

  // Called as a function, not rendered as a nested component: a component defined inside render is a new type on
  // every render, which would reset the bell (and close its list) each time the store refreshes.
  const renderNav = (place: "side" | "drawer") => (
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
      <nav className="flex-1 overflow-y-auto py-3" aria-label="Admin menu">
        {withDashboard && (
          <Link to={dashboard.to} onClick={() => setOpen(false)} aria-current={current === dashboard.to ? "page" : undefined}
            className={itemClass(current === dashboard.to)}>
            <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
            {dashboard.label}
          </Link>
        )}
        {menu.map((group, index) => {
          const isOpen = openGroup === group.title;
          const total = groupTotal(group, counts);
          const panel = `${place}-menu-${index}`;
          return (
            <div key={group.title} className="mt-1">
              <button type="button" id={`${panel}-button`} aria-expanded={isOpen} aria-controls={panel}
                onClick={() => setOpenGroup(isOpen ? null : group.title)}
                className="flex !min-h-[44px] w-full items-center gap-2 px-4 text-left text-sm font-semibold text-slate-200 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">
                <span className="flex-1">{group.title}</span>
                {!isOpen && badge(total, "waiting in " + group.title)}
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
              <div id={panel} role="group" aria-labelledby={`${panel}-button`} hidden={!isOpen} className="pb-1">
                {group.items.map((item) => {
                  const Icon = icons[item.to] || HelpCircle;
                  return (
                    <Link key={item.to} to={item.to} onClick={() => setOpen(false)}
                      aria-current={current === item.to ? "page" : undefined} className={itemClass(current === item.to)}>
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {item.label}<ReleaseBadge portal={user?.role as import("@shared/releaseStatus").Portal} route={item.to}/>
                      {badge(counts[item.to] || 0, "waiting")}
                    </Link>
                  );
                })}
                {group.title === "System" && user?.role === "super_admin" && <div className="px-5 py-2 text-sm text-slate-300">
                  <button type="button" className="!min-h-[44px] underline" disabled={testing} onClick={testError}>{testing ? "Sending…" : "Send test error"}</button>
                  <div role="status">{testResult}</div>
                </div>}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
            {initials(user?.firstName, user?.lastName, user?.email)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-medium text-white">{displayName(user?.firstName, user?.lastName)}</p>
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
      <DialogHost />
      <Button variant="ghost" size="sm" className="fixed left-3 top-3 z-50 md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <X /> : <Menu />}
      </Button>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-navy-950 md:flex">
        {renderNav("side")}
      </aside>
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setOpen(false)} />
          <aside className="fixed left-0 top-0 z-50 flex h-full w-64 flex-col bg-navy-950 md:hidden">
            {renderNav("drawer")}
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
        {store.phase==="ready" && (refusedPage(user?.role, location.pathname, location.search)
          // A page outside this role's menu: only the message. The page and its form are never drawn.
          ? <section role="alert" className="mx-auto my-8 max-w-xl rounded-xl border bg-white p-6 text-slate-900">
              <h1 className="text-xl font-semibold">This page is not available for your role</h1>
              <p className="my-3 text-sm text-slate-600">Ask a Super Admin if you need access.</p>
              <Link to={withDashboard ? "/" : "/hr"} className="font-medium text-sky-800 underline">{withDashboard ? "Back to the dashboard" : "Back to HR"}</Link>
            </section>
          : <ReleaseGate portal={user?.role as import("@shared/releaseStatus").Portal}><ScreenState><Outlet /></ScreenState></ReleaseGate>)}
        </div>
      </main>
    </div>
  );
}
