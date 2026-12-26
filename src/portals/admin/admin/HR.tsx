import { FormEvent, useState } from "react";
import { countDays } from "@shared/leaveWords";
import { useSearchParams } from "react-router-dom";
import { hrTab } from "@admin/admin/adminMenu";
import { Wallet } from "lucide-react";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import { displayName } from "@admin/lib/utils";
import { Badge } from "@admin/components/ui/Badge";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Input, Label, Select, Textarea } from "@admin/components/ui/Field";

type Person = { id: string; auth_user_id?: string | null; first_name?: string; last_name?: string; email?: string; role?: string };

const ROLE_LABEL: Record<string, string> = { counselor: "Counselor", telecaller: "Telecaller", branch_head: "Branch head" };

/** Everyone who has HR records: counselors plus telecallers and branch heads (deduped by email). */
function employeesOf(counselors: Person[], users: Person[]): Person[] {
  const out: Person[] = counselors.map((row) => ({ ...row, role: "counselor" }));
  const seen = new Set(out.map((row) => String(row.email || "").toLowerCase()).filter(Boolean));
  for (const user of users) {
    if (!["telecaller", "branch_head", "counselor"].includes(String(user.role))) continue;
    const mail = String(user.email || "").toLowerCase();
    if (mail && seen.has(mail)) {
      // A promoted counselor keeps their counselor entry, but is also a telecaller by login: remember that role.
      const existing = out.find((row) => String(row.email || "").toLowerCase() === mail);
      if (existing && user.role === "telecaller") existing.role = "telecaller";
      continue;
    }
    if (mail) seen.add(mail);
    out.push(user);
  }
  return out;
}

function staffName(people: Person[], id: string) {
  const found = people.find((row) => row.id === id || row.auth_user_id === id);
  return found ? displayName(found.first_name, found.last_name, found.email || "Staff") : "Staff member";
}

export default function HR() {
  const store = useAdminStore();
  const people = employeesOf(store.counselors as Person[], store.users as unknown as Person[]);
  // The tab lives in the address, so the menu, a refresh and Back all agree. Plain /hr opens Leave.
  const [params, setParams] = useSearchParams();
  const tab = hrTab(params.toString());
  const setTab = (next: "leave" | "attendance") => setParams((current) => {
    const copy = new URLSearchParams(current);
    copy.set("tab", next);
    return copy;
  });
  const [busy, setBusy] = useState(false);
  const [comments, setComments] = useState("");

  const decide = async (id: string, status: "approved" | "rejected") => {
    setBusy(true);
    try {
      await api(`/leave/${id}`, { method: "PATCH", body: { status, comments } });
      setComments("");
      await refreshStore();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <Wallet className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">{tab === "leave" ? "Leave" : "Attendance"}</h1>
        </div>
      </div>
      <div className="mb-4 flex gap-2">
        {(["leave", "attendance"] as const).map((item) => (
          <Button key={item} size="sm" variant={tab === item ? "primary" : "secondary"} onClick={() => setTab(item)}>
            {item === "leave" ? "Leave" : "Attendance"}
          </Button>
        ))}
      </div>

      {tab === "leave" && (
        <div className="grid gap-3">
          <label className="text-sm text-slate-600" htmlFor="leave-comment">Comment to send with your decision (optional)</label>
          <Textarea id="leave-comment" placeholder="Optional comment to the employee" value={comments} onChange={(e) => setComments(e.target.value)} />
          {store.leave.map((row) => (
            <Card key={row.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{staffName(people, row.counselor_id)}</p>
                  <p className="text-sm text-slate-500">{row.leave_type} · {row.start_date} to {row.end_date} · {countDays(row.total_days)}</p>
                  {row.reason && <p className="mt-2 text-sm">{row.reason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge value={row.status} />
                  {row.status === "pending" && (
                    <>
                      <Button size="sm" disabled={busy} onClick={() => void decide(row.id, "approved")}>Approve</Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => void decide(row.id, "rejected")}>Reject</Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
          {store.leave.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">No leave requests.</Card>}
        </div>
      )}

      {tab === "attendance" && (
        <div className="grid gap-3">
          {store.attendance.map((row) => (
            <Card key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{staffName(people, row.counselor_id)}</p>
                <p className="text-sm text-slate-500">
                  {String(row.date).slice(0, 10)} · in {row.clock_in || "—"} · out {row.clock_out || "—"} · {row.total_hours == null ? "—" : `${Number(row.total_hours).toFixed(2)} hrs`}
                </p>
              </div>
              <Badge value={row.clock_out ? "approved" : row.clock_in ? "assigned" : "pending"}>{row.clock_out ? "Clocked out" : row.clock_in ? "On shift" : "Not clocked in"}</Badge>
            </Card>
          ))}
          {store.attendance.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">No attendance records.</Card>}
        </div>
      )}

    </div>
  );
}
