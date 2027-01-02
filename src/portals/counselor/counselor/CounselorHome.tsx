import { counselingStudents, telecallingConversionRate, telecallingLeads } from "@counselor/lib/workload";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, GraduationCap, LogIn, LogOut, Phone, Target, Timer, TrendingUp, Users } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@counselor/context/AuthContext";
import { addAttendance, refreshStore, updateAttendance, useLocalStore } from "@counselor/lib/store";
import { Badge } from "@counselor/components/ui/Badge";
import { Button } from "@counselor/components/ui/Button";
import { Card } from "@counselor/components/ui/Card";
import { HR_ENABLED } from "@shared/lib/features";
import { TransferInbox } from "@shared/components/Transfers";
import { api } from "@counselor/lib/api";
import { showAlert } from "@shared/dialogs";

export default function CounselorHome() {
  const { user } = useAuth();
  const store = useLocalStore();
  const [elapsed, setElapsed] = useState("");
  const [busy, setBusy] = useState(false);

  // Two kinds of work, counted exactly as their own screens list them (see lib/workload.ts).
  const students = counselingStudents(store.leads, user?.id);
  const openLeads = telecallingLeads(store.leads, user?.id);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
  const todayAttendance = store.attendance.find((row) => row.counselor_id === user?.id && row.date === today) || null;

  useEffect(() => {
    if (!todayAttendance?.clock_in || todayAttendance.clock_out) {
      setElapsed("");
      return;
    }
    const tick = () => {
      const start = new Date(`${todayAttendance.date}T${todayAttendance.clock_in}`);
      const diff = Date.now() - start.getTime();
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setElapsed(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [todayAttendance]);

  const clockIn = () => {
    if (!user || todayAttendance?.clock_in) return;
    setBusy(true);
    const now = new Date();
    addAttendance({
      counselor_id: user.id,
      date: format(now, "yyyy-MM-dd"),
      clock_in: format(now, "HH:mm:ss"),
      clock_out: null,
      total_hours: null,
      status: "present",
    });
    setBusy(false);
  };

  const clockOut = () => {
    if (!user || !todayAttendance?.clock_in) return;
    setBusy(true);
    const now = new Date();
    const time = format(now, "HH:mm:ss");
    const clockInAt = new Date(`${todayAttendance.date}T${todayAttendance.clock_in}`);
    const clockOutAt = new Date(`${todayAttendance.date}T${time}`);
    updateAttendance(todayAttendance.id, {
      clock_out: time,
      total_hours: (clockOutAt.getTime() - clockInAt.getTime()) / 3600000,
    }).catch((error) => showAlert(error instanceof Error ? error.message : "Could not clock out."));
    setBusy(false);
  };

  const leads = [...students, ...openLeads];
  // Applications and shortlists belong to the students this person counsels, not to leads they only called.
  const mine = (userId: string) => students.some((lead) => lead.user_id === userId || lead.id === userId);
  const myApplications = store.applications.filter((row) => mine(row.user_id));
  const pendingApplications = myApplications.filter((row) => row.status === "pending_counselor" || row.status === "submitted");
  const myShortlists = store.shortlists.filter((row) => mine(row.student_id));
  const nameOf = (userId: string) => {
    const lead = leads.find((row) => row.user_id === userId || row.id === userId);
    return lead ? `${lead.first_name || ""} ${lead.last_name || ""}`.trim() || lead.email : "Student";
  };
  const followUps = openLeads.filter((lead) => lead.next_follow_up_date?.slice(0, 10) === today);
  const rate = telecallingConversionRate(store.leads, user?.id, store.convertedByMe);

  const stats = useMemo(() => [
    { label: "Assigned leads", value: openLeads.length, icon: Phone },
    { label: "My students", value: students.length, icon: Users },
    { label: "Applications", value: myApplications.length, icon: BookOpen },
    { label: "Shortlisted", value: myShortlists.length, icon: GraduationCap },
    { label: "Follow-ups today", value: followUps.length, icon: Target },
    { label: "Conversion rate", value: students.length ? `${rate}%` : "—", icon: TrendingUp },
  ], [openLeads.length, students.length, myApplications.length, myShortlists.length, followUps.length, rate]);

  return (
    <div>
      <TransferInbox api={api} moved={refreshStore} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Good to see you, {user?.firstName || "Counselor"}</h1>
          <p className="text-slate-600">Your counselor workspace on this computer.</p>
        </div>
        {HR_ENABLED && (
        <Card className="min-w-[240px] px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold"><Timer className="h-4 w-4 text-sky-500" /> Shift timer</p>
          {todayAttendance?.clock_in && !todayAttendance.clock_out && (
            <p className="mt-1 font-mono text-xl font-bold">{elapsed || "00:00:00"}</p>
          )}
          {todayAttendance?.clock_out && (
            <p className="mt-1 text-sm text-slate-500">Done · {todayAttendance.total_hours?.toFixed(2)} hrs</p>
          )}
          {!todayAttendance?.clock_in && <p className="mt-1 text-sm text-slate-500">Not clocked in</p>}
          <div className="mt-2 flex gap-2">
            {!todayAttendance?.clock_in && (
              <Button size="sm" disabled={busy} onClick={clockIn}><LogIn className="h-4 w-4" /> Clock in</Button>
            )}
            {todayAttendance?.clock_in && !todayAttendance.clock_out && (
              <Button size="sm" variant="danger" disabled={busy} onClick={clockOut}><LogOut className="h-4 w-4" /> Clock out</Button>
            )}
          </div>
        </Card>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        {stats.map((item) => (
          <Card key={item.label} className="p-4">
            <item.icon className="h-5 w-5 text-sky-500" />
            <p className="mt-3 text-2xl font-bold">{item.value}</p>
            <p className="text-sm text-slate-500">{item.label}</p>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Applications needing review ({pendingApplications.length})</h2>
            <Link to="/applications" className="text-sm text-sky-600">Open Applications</Link>
          </div>
          {pendingApplications.length === 0 && <p className="text-sm text-slate-500">No applications waiting.</p>}
          {pendingApplications.slice(0, 5).map((row) => (
            <div key={row.id} className="border-t py-3 first:border-0">
              <p className="font-medium">{nameOf(row.user_id)}</p>
              <p className="text-xs text-slate-500">{row.university_name} — {row.course_name}</p>
            </div>
          ))}
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Shortlisted candidates ({myShortlists.length})</h2>
            <Link to="/shortlists" className="text-sm text-sky-600">Open Shortlists</Link>
          </div>
          {myShortlists.length === 0 && <p className="text-sm text-slate-500">No shortlists yet.</p>}
          {myShortlists.slice(0, 5).map((row) => (
            <div key={row.id} className="border-t py-3 first:border-0">
              <p className="font-medium">{nameOf(row.student_id)}</p>
              <p className="text-xs text-slate-500">{row.university_name} — {row.course_name}</p>
            </div>
          ))}
        </Card>
      </div>

      <Card className="mt-6 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Today's follow-ups</h2>
          <Link to="/leads" className="text-sm text-sky-600">Open Leads to call</Link>
        </div>
        {followUps.length === 0 && <p className="text-sm text-slate-500">Nothing due today.</p>}
        {followUps.map((lead) => (
          <div key={lead.id} className="flex items-center justify-between border-t py-3 first:border-0">
            <div>
              <p className="font-medium">{lead.first_name} {lead.last_name}</p>
              <p className="text-xs text-slate-500">{lead.preferred_countries.join(", ")} · {lead.field_of_interest}</p>
            </div>
            <Badge value={lead.lead_status || "cold"} />
          </div>
        ))}
      </Card>
    </div>
  );
}
