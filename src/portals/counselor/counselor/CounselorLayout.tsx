import { ScreenState, LoadFailure } from "@shared/ScreenState";
import { ReleaseBadge, ReleaseGate } from "@shared/ReleaseUI";
import { telecallingLeads } from "@counselor/lib/workload";
import { NavLink, Outlet } from "react-router-dom";
import {
  BookOpen,
  Bell,
  Calendar,
  Clock,
  DollarSign,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Phone,
  Target,
  User,
  Users,
  X,
  ClipboardCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@counselor/context/AuthContext";
import { displayName, initials } from "@counselor/lib/utils";
import { Button } from "@counselor/components/ui/Button";
import { useLocalStore, refreshStore } from "@counselor/lib/store";
import NotificationBell from "@counselor/counselor/NotificationBell";
import AlertCenter from "@shared/components/AlertCenter";
import { useCaseUnread } from "@shared/lib/useCaseUnread";
import { askServerAboutHr, type HrState } from "@counselor/lib/hr";
import { api } from "@counselor/lib/api";
import { DialogHost } from "@shared/DialogHost";

// Two jobs, one login: "Telecalling" (leads Admin gave you to call) and "Counseling" (students assigned to you).
const work: { to: string; label: string; icon: typeof Phone; end?: boolean; section: string }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, section: "Overview" },
  { to: "/leads", label: "Leads to call", icon: Phone, section: "Telecalling" },
  { to: "/students", label: "My Students", icon: Users, section: "Counseling" },
  { to: "/shortlists", label: "Shortlists", icon: Target, section: "Counseling" },
  { to: "/chat", label: "Student Chat", icon: MessageCircle, section: "Counseling" },
  { to: "/checklists", label: "Checklists & status", icon: ClipboardCheck, section: "Counseling" },
  { to: "/documents", label: "Documents", icon: FileText, section: "Counseling" },
  { to: "/applications", label: "Applications", icon: BookOpen, section: "Counseling" },
  { to: "/notifications", label: "Notifications", icon: Bell, section: "Counseling" },
];

const profileItem = { to: "/profile", label: "My Profile", icon: User };
const hrItems = [
  { to: "/leave", label: "Leave", icon: Calendar },
  { to: "/attendance", label: "Attendance", icon: Clock },
  { to: "/salary", label: "Salary", icon: DollarSign },
];

export default function CounselorLayout() {
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  // Asked once per page load and shared with the route guard, so the tab and the page it opens can
  // never disagree about whether HR is on.
  const [hr, setHr] = useState<HrState>("unknown");
  useEffect(() => {
    let alive = true;
    void askServerAboutHr().then((answer) => { if (alive) setHr(answer); });
    return () => { alive = false; };
  }, []);
  const account = [profileItem, ...hrItems.filter(item => hr === "on" || item.to === "/salary")];
  const store = useLocalStore();
  const unread = store.notifications.filter((item) => item.user_id === user?.id && !item.is_read).length;
  const unreadChats = useCaseUnread();
  const openLeadCount = telecallingLeads(store.leads || [], user?.id).length;
  const pendingApps = (store.applications || []).filter(
    (item) => ["draft", "in_progress", "pending_counselor", "submitted", "returned"].includes(item.status),
  ).length;

  const Nav = () => (
    <>
      <div className="flex items-center gap-3 border-b border-white/10 p-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-white">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Counselor Portal</p>
          <p className="text-xs text-slate-400">Fly Masters</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto py-4">
        {work.map((item, index) => (
          <div key={item.to}>
            {index === 0 || work[index - 1].section !== item.section ? (
              <p className={`px-4 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 ${index === 0 ? "" : "pt-4"}`}>{item.section}</p>
            ) : null}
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
            {item.label}<ReleaseBadge portal="counselor" route={item.to}/>
            {item.label === "Leads to call" && openLeadCount > 0 && (
              <span className="ml-auto rounded-full bg-sky-500 px-1.5 text-[10px] font-bold text-white">{openLeadCount}</span>
            )}
            {item.label === "Applications" && pendingApps > 0 && (
              <span className="ml-auto rounded-full bg-sky-500 px-1.5 text-[10px] font-bold text-white">{pendingApps}</span>
            )}
            {item.label === "Student Chat" && unreadChats > 0 && (
              <span className="ml-auto rounded-full bg-violet-500 px-1.5 text-[10px] font-bold text-white">{unreadChats}</span>
            )}
            {item.label === "Notifications" && unread > 0 && (
              <span className="ml-auto rounded-full bg-gold-500 px-1.5 text-[10px] font-bold text-navy-950">{unread}</span>
            )}
          </NavLink>
          </div>
        ))}
        <p className="px-4 pb-2 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Account</p>
        {account.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `mx-2 mb-1 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5"
              }`
            }
          >
            <item.icon className="h-4 w-4" />
            {item.label}<ReleaseBadge portal="counselor" route={item.to}/>
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
            {initials(user?.firstName, user?.lastName, user?.email)}
          </div>
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-white">{displayName(user?.firstName, user?.lastName)}</p>
            <p className="text-xs text-slate-400">Counselor</p>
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
      <Button
        variant="ghost"
        size="sm"
        className="fixed left-3 top-3 z-50 md:hidden"
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </Button>
      <aside className="hidden w-64 flex-col bg-navy-950 md:flex">
        <Nav />
      </aside>
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setOpen(false)} />
          <aside className="fixed left-0 top-0 z-50 flex h-full w-64 flex-col bg-navy-950 md:hidden">
            <Nav />
          </aside>
        </>
      )}
      <main className="flex-1 overflow-y-auto p-4 pt-14 md:p-8 md:pt-8">
        <div className="mb-4 flex justify-end md:mb-6">
          <NotificationBell />
          <AlertCenter fetchJson={api} />
        </div>
        {store.loadError && (store.loadError.endsWith("Sign in again.") ?
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
            <p>{store.loadError}</p>
            <button type="button" className="mt-2 min-h-10 rounded bg-slate-900 px-4 text-white"
              onClick={async()=>{await signOut(false); window.location.assign("/staff");}}>Sign in again</button>
          </div> : <LoadFailure message={store.loadError} retry={()=>void refreshStore()}/>)}
        <ReleaseGate portal="counselor"><ScreenState><Outlet /></ScreenState></ReleaseGate>
      </main>
    </div>
  );
}
