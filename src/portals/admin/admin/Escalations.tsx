import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Flag } from "lucide-react";
import { useAutoRefresh } from "@shared/hooks/useAutoRefresh";
import { api } from "@admin/lib/api";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Label, Textarea } from "@admin/components/ui/Field";
import { aboutLabel, reasonLabel, reportReason } from "../../../shared/reportReasons.mjs";

/**
 * What students report. A manager never sees a report about themselves, and a report about money,
 * personal details or an office goes to the Super Admin only. The server decides that (studentReports.mjs).
 */
type Report = {
  id: string; student_name: string; lead_id: string | null; about: string; about_name: string; restricted: boolean;
  reported_message: string; reason: string; category: string; status: string; resolution_note: string; student_reply: string;
  created_at: string; handled_by: string | null;
};
const STATES: Record<string, { label: string; tone: string }> = {
  open: { label: "New", tone: "bg-rose-100 text-rose-800" },
  reviewing: { label: "Checking", tone: "bg-amber-100 text-amber-900" },
  resolved: { label: "Solved", tone: "bg-emerald-100 text-emerald-800" },
  dismissed: { label: "Closed", tone: "bg-slate-100 text-slate-700" },
};

export default function Escalations() {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [status, setStatus] = useState("open");
  const [error, setError] = useState("");
  const load = () => api<{ escalations: Report[] }>(`/comms/escalations${status ? `?status=${status}` : ""}`)
    .then((data) => { setRows(data.escalations); setError(""); })
    .catch((err) => setError(err instanceof Error ? err.message : "Could not load the reports"));
  useEffect(() => { setRows(null); void load(); }, [status]);
  useAutoRefresh(load);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Flag className="h-5 w-5 text-sky-600" /> Student reports</h1>
        <p className="mt-1 max-w-2xl text-slate-600">Do not tell the person a report is about. They cannot see it in the app.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {[...Object.entries(STATES).map(([code, item]) => [code, item.label]), ["", "All"]].map(([code, label]) => (
          <Button key={code} size="sm" variant={status === code ? "primary" : "secondary"} aria-pressed={status === code} onClick={() => setStatus(code)}>{label}</Button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {rows?.map((row) => <ReportCard key={row.id} row={row} done={load} />)}
      {rows && !rows.length && <Card className="p-8 text-center text-slate-600">{status === "open" ? "No new reports." : "Nothing here."}</Card>}
    </div>
  );
}

function ReportCard({ row, done }: { row: Report; done: () => Promise<void> }) {
  const [note, setNote] = useState(row.resolution_note);
  const [reply, setReply] = useState(row.student_reply);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (status: string) => {
    if (status === "resolved" && !reply.trim()) return setError("Write an answer for the student first.");
    setBusy(true); setError("");
    try {
      await api(`/comms/escalations/${row.id}`, { method: "PATCH", body: { status, resolution_note: note.trim(), student_reply: reply.trim() } });
      await done();
    } catch (err) { setError(err instanceof Error ? err.message : "Not saved. Try again."); } finally { setBusy(false); }
  };
  const open = ["open", "reviewing"].includes(row.status);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold">{reasonLabel(row.category)}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATES[row.status]?.tone}`}>{STATES[row.status]?.label}</span>
        {reportReason(row.category)?.level === "now" && open && <span className="text-sm font-semibold text-rose-700">Answer now</span>}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {row.lead_id ? <Link className="font-semibold underline" to={`/leads/${row.lead_id}`}>{row.student_name || "Student"}</Link> : row.student_name || "Student"}
        {row.about && <>, about {aboutLabel(row.about).toLowerCase().replace("my ", "the ").replace("calls me", "calls")}{row.about_name ? ` (${row.about_name})` : ""}</>}
        , {new Date(row.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
      </p>
      {row.reason !== reasonLabel(row.category) && <p className="mt-3 whitespace-pre-wrap">{row.reason}</p>}
      {row.reported_message && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">{row.reported_message}</p>}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div><Label htmlFor={`reply-${row.id}`}>Answer to the student</Label><Textarea id={`reply-${row.id}`} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="What will happen now?" /></div>
        <div><Label htmlFor={`note-${row.id}`}>Note for managers only</Label><Textarea id={`note-${row.id}`} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you found and did" /></div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {open ? <>
          <Button size="sm" disabled={busy} onClick={() => void save("resolved")}>Solved, send answer</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void save("reviewing")}>Save, still checking</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save("dismissed")}>Close</Button>
        </> : <Button size="sm" variant="secondary" disabled={busy} onClick={() => void save("reviewing")}>Open again</Button>}
      </div>
    </Card>
  );
}
