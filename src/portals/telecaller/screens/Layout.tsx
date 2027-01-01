import { MobileMenu } from "@shared/MobileMenu";
import { ScreenState, LoadFailure } from "@shared/ScreenState";
import { ReleaseBadge, ReleaseGate } from "@shared/ReleaseUI";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Bell, CalendarDays, CheckCircle2, Clock, IndianRupee, LogOut, MessageCircle, MoreHorizontal, PhoneCall, User,
} from "lucide-react";
import { useAuth } from "@telecaller/context/AuthContext";
import { displayName, initials, isConvertedStudent } from "@telecaller/lib/utils";
import { useStore, refreshStore } from "@telecaller/lib/store";
import AlertCenter from "@shared/components/AlertCenter";
import { useCaseUnread } from "@shared/lib/useCaseUnread";
import { api } from "@telecaller/lib/api";
import { ToastBar } from "@telecaller/lib/toast";
import { leadGroup, CALL_GROUPS } from "@shared/callRules.mjs";
import { phoneMenu } from "@telecaller/lib/phoneMenu";

const work = [
  { to: "/queue", label: "My leads", icon: PhoneCall },
  { to: "/chat", label: "Student Chat", icon: MessageCircle },
  { to: "/converted", label: "Converted", icon: CheckCircle2 },
  { to: "/notifications", label: "Notifications", icon: Bell },
];
const profileItem = { to: "/profile", label: "My Profile", icon: User };
// Shown only when the server says telecaller HR is switched on.
const hrItems = [
  { to: "/attendance", label: "Attendance", icon: Clock },
  { to: "/leave", label: "Leave", icon: CalendarDays },
  { to: "/salary", label: "Salary", icon: IndianRupee },
];

export default function Layout() {
  const { user, signOut } = useAuth();
  const store = useStore();
  // Three states, not two. "unknown" is a question that could not be asked - a cold start, a dropped
  // request - and it used to be indistinguishable from "HR is off", which is why the three items
  // appearing locally and not on the deployed site took an afternoon to explain. The items stay hidden
  // either way, because the server would refuse the routes, but the reason is now said out loud.
  const [hr, setHr] = useState<"unknown" | "on" | "off">("unknown");
  useEffect(() => {
    let alive = true;
    const ask = async (attempt = 1): Promise<void> => {
      try {
        const data = await api<{ hr: boolean }>("/telecaller/me/features");
        if (alive) setHr(data.hr ? "on" : "off");
      } catch (error) {
        // One retry: this runs on first paint, and a container waking up answers the first request badly.
        if (attempt < 2) {
          await new Promise((resolve) => { setTimeout(resolve, 1500); });
          return ask(attempt + 1);
        }
        console.error(
          "[telecaller] Could not read /api/telecaller/me/features, so Attendance, Leave and Salary stay hidden. " +
            "This is NOT the same as HR being switched off: GET /api/version reports features.telecallerHr to settle which it is.",
          error,
        );
        if (alive) setHr("unknown");
      }
      return undefined;
    };
    void ask();
    return () => { alive = false; };
  }, []);
  const me = [profileItem, ...hrItems.filter(item => hr === "on" || item.to === "/salary")];
  const all = [...work, ...me];
  // People to call now. The full number of leads told nobody what to do next.
  const open = store.leads.filter((lead) => !isConvertedStudent(lead) && CALL_GROUPS.includes(leadGroup(lead))).length;
  // Same count as the per-student badges in Student Chat.
  const unreadChats = useCaseUnread();
  const unreadNotices = store.notifications.filter((n) => !n.is_read).length;

  const badge = (label: string) => {
    if (label === "My leads" && open > 0) return { n: open, tone: "bg-sky-500" };
    if (label === "Student Chat" && unreadChats > 0) return { n: unreadChats, tone: "bg-sky-500" };
    if (label === "Notifications" && unreadNotices > 0) return { n: unreadNotices, tone: "bg-rose-500" };
    return null;
  };

  const link = (item: (typeof all)[number]) => {
    const b = badge(item.label);
    return (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) =>
          `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
            isActive ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5"
          }`
        }
      >
        <item.icon className="h-4 w-4" />
        <span className="flex-1">{item.label}<ReleaseBadge portal="telecaller" route={item.to}/></span>
        {b && <span className={`rounded-full ${b.tone} px-1.5 text-[10px] font-bold text-white`}>{b.n}</span>}
      </NavLink>
    );
  };

  // Phone bottom bar: four work pages, the rest under More. More closes when the page changes.
  const phoneItems = phoneMenu(work, me);
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMoreOpen(false); }, [pathname]);
  const moreActive = phoneItems.more.some((item) => pathname === item.to || pathname.startsWith(item.to + "/"));

  const [phone, setPhone] = useState(()=>window.matchMedia("(max-width: 767px)").matches);
  useEffect(()=>{
    const media=window.matchMedia("(max-width: 767px)");
    const sync=()=>setPhone(media.matches);
    media.addEventListener("change",sync);
    return ()=>media.removeEventListener("change",sync);
  },[]);
  const sidebar=(
      <aside className="hidden w-60 shrink-0 flex-col bg-navy-950 md:sticky md:top-0 md:flex md:h-screen">
        <div className="flex items-center gap-3 px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500 text-white">
            <PhoneCall className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Telecaller</p>
            <p className="break-words text-xs text-slate-400">{displayName(user?.firstName, user?.lastName, user?.email)}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Work</p>
          {work.map(link)}
          <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wide text-slate-500">Me</p>
          {me.map(link)}
        </nav>
        <div className="flex items-center gap-2 border-t border-white/10 px-3 py-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
            {initials(user?.firstName, user?.lastName, user?.email)}
          </div>
          <div className="flex-1"><AlertCenter fetchJson={api} /></div>
          <button onClick={signOut} className="rounded-lg p-2 text-slate-300 transition hover:bg-white/10" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>
  );
  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Left sidebar replaces the old top header; same pattern as the counselor portal. */}
      {phone ? <div className="flex min-w-0 items-center gap-2 px-4">
        <MobileMenu>{sidebar}</MobileMenu>
        <span className="min-w-0 break-words text-sm md:hidden">{displayName(user?.firstName,user?.lastName,user?.email)}</span>
      </div> : sidebar}

      <ToastBar />
      <main className="min-w-0 flex-1 px-4 py-5 pb-20 md:pb-5">
        <div className={pathname === "/queue" ? "mx-auto max-w-6xl" : "mx-auto max-w-5xl"}>
          {store.error && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <LoadFailure message={store.error} retry={()=>void refreshStore()}/>
            </div>
          )}
          <ReleaseGate portal="telecaller"><ScreenState><Outlet /></ScreenState></ReleaseGate>
        </div>
      </main>

      {/* Phones: four work pages and More. Every other page, and Sign out, is inside More. */}
      {moreOpen && <div className="fixed inset-0 z-20 md:hidden" aria-hidden="true" onClick={() => setMoreOpen(false)} />}
      <nav aria-label="Main menu" className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden">
        {phoneItems.bar.map((item) => {
          const b = badge(item.label);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                `relative flex min-w-0 flex-col items-center gap-1 whitespace-nowrap px-0.5 py-2.5 text-[11px] font-semibold tracking-tight ${
                  isActive ? "text-sky-600" : "text-slate-500"
                }`
              }
            >
              <item.icon className="h-5 w-5" />
              {item.label}
              {b && <span className={`absolute right-3 top-1 rounded-full ${b.tone} px-1 text-[9px] font-bold text-white`}>{b.n}</span>}
            </NavLink>
          );
        })}
        <button
          type="button"
          aria-expanded={moreOpen} aria-controls="telecaller-more"
          onClick={() => setMoreOpen((value) => !value)}
          className={`flex min-w-0 flex-col items-center gap-1 whitespace-nowrap px-0.5 py-2.5 text-[11px] font-semibold tracking-tight ${
            moreOpen || moreActive ? "text-sky-600" : "text-slate-500"
          }`}
        >
          <MoreHorizontal className="h-5 w-5" />
          More
        </button>
        {moreOpen && (
          <div id="telecaller-more" data-more-menu className="absolute bottom-full right-2 mb-2 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
            {phoneItems.more.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 whitespace-nowrap rounded-lg px-3 text-sm font-medium ${
                    isActive ? "bg-sky-50 text-sky-700" : "text-slate-700"
                  }`
                }
              >
                <item.icon className="h-5 w-5 shrink-0" />
                <span>{item.label}<ReleaseBadge portal="telecaller" route={item.to}/></span>
              </NavLink>
            ))}
            <button type="button" onClick={signOut} className="flex min-h-[44px] w-full items-center gap-3 whitespace-nowrap rounded-lg border-t border-slate-100 px-3 text-sm font-medium text-slate-700">
              <LogOut className="h-5 w-5 shrink-0" />
              Sign out
            </button>
          </div>
        )}
      </nav>
    </div>
  );
}
