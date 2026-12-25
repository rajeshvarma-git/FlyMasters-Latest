import { useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { AlarmClock } from "lucide-react";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import {
  displayName,
  initials, telecallerLabel,
  isConvertedStudent,
  isWhatsAppLead,
  leadNeedsAssignment,
  leadSourceLabel,
} from "@admin/lib/utils";
import { offerableTo, suspendedLabel } from "@admin/lib/telecallerChoices";
import { useAuth } from "@admin/context/AuthContext";
import { Badge } from "@admin/components/ui/Badge";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Select } from "@admin/components/ui/Field";
import type { Lead } from "@admin/lib/types";

function hoursSince(value?: string | null) {
  if (!value) return null;
  const ms = Date.now() - new Date(value).getTime();
  if (Number.isNaN(ms) || ms < 0) return 0;
  return ms / 3600000;
}

function ageLabel(hours: number | null) {
  if (hours === null) return "Unknown";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${Math.floor(hours / 24)}d ${Math.round(hours % 24)}h`;
}

const SLA_DAYS = 2;

function daysWaiting(student: Lead) {
  const since = student.conversion_date || student.created_at;
  if (!since) return 0;
  const ms = Date.now() - new Date(since).getTime();
  if (Number.isNaN(ms) || ms < 0) return 0;
  return Math.floor(ms / 86400000);
}

function waitingLabel(days: number) {
  if (days === 0) return "Converted today";
  if (days === 1) return "Waiting 1 day";
  return `Waiting ${days} days`;
}

export default function LeadAlerts() {
  const store = useAdminStore();
  const offer = offerableTo(useAuth().user?.role === "super_admin");
  const [params,setParams] = useSearchParams();
  const assignMode = params.get("view")==="assign" ? "counselor" : "telecaller";
  const [selected,setSelected] = useState<string[]>([]);
  const [busy,setBusy] = useState(false);
  const [telecallerId, setTelecallerId] = useState("");
  const [counselorId, setCounselorId] = useState("");
  // Leads whose assign is still saving: the row stays on screen, with its own loading state.
  const [assigning, setAssigning] = useState<Record<string, Lead>>({});
  // Leads whose assign has saved but the shared data has not caught up yet: hidden at once.
  const [assignedIds, setAssignedIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Once the shared data shows a lead as assigned, it no longer needs hiding here.
  useEffect(() => {
    setAssignedIds((prev) => {
      if (!prev.size) return prev;
      const stillWaiting = new Set(store.leads.filter((lead) => leadNeedsAssignment(lead)).map((lead) => lead.id));
      const next = new Set([...prev].filter((id) => stillWaiting.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [store.leads]);

  const pending = useMemo(() => {
    const rows = store.leads.filter((lead) => leadNeedsAssignment(lead) && !assignedIds.has(lead.id));
    // A lead being assigned stays listed until its save returns, even if a poll already shows it assigned.
    for (const lead of Object.values(assigning)) {
      if (!rows.some((row) => row.id === lead.id)) rows.push(lead);
    }
    return rows.sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
  }, [store.leads, assigning, assignedIds]);

  const queues = useMemo(() => ({
    telecaller: pending.filter(lead => !isConvertedStudent(lead)),
    counselor: pending.filter(isConvertedStudent).sort((a,b)=>daysWaiting(b)-daysWaiting(a)),
  }), [pending]);
  const waiting = queues[assignMode];

  const whatsappWaiting = useMemo(
    () => waiting.filter((lead) => isWhatsAppLead(lead) && !isConvertedStudent(lead)),
    [waiting],
  );

  const otherWaiting = useMemo(
    () => waiting.filter((lead) => !whatsappWaiting.some((row) => row.id === lead.id)),
    [waiting, whatsappWaiting],
  );

  const selectedAssignee = assignMode === "telecaller" ? telecallerId : counselorId;

  const load = (id: string) =>
    store.leads.filter((lead) => isConvertedStudent(lead) && lead.assigned_counselor_id === id).length;

  const assign = async (ids: string[], targetId: string) => {
    if (!ids.length || !targetId) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{count:number; skipped:{message:string}[]}>( "/leads/bulk-assign", { method: "POST", body: { ids, counselorId: targetId } });
      setToast("Assigned " + result.count);
      if(result.skipped.length) setError(result.skipped.length + " skipped. " + result.skipped[0].message);
      setSelected([]);
      await refreshStore();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const chosen = queues.counselor.filter(row=>selected.includes(row.id)).map(row=>row.id);
  const assignLead = async (lead: Lead) => {
    const mode = assignMode;
    const assigneeId = mode === "telecaller" ? telecallerId : counselorId;
    if (!assigneeId || assigning[lead.id]) return;
    const assignee = (mode === "telecaller" ? store.telecallers : store.counselors).find((row) => row.id === assigneeId);
    const assigneeName = assignee ? displayName(assignee.first_name, assignee.last_name, assignee.email) : `the ${mode}`;
    const leadName = displayName(lead.first_name, lead.last_name, lead.email);
    setAssigning((prev) => ({ ...prev, [lead.id]: lead }));
    setError("");
    try {
      await api(`/leads/${lead.id}`, {
        method: "PATCH",
        body:
          mode === "telecaller"
            ? { assigned_telecaller_id: assigneeId, expectedState: "lead", expectedCallerId: lead.assigned_telecaller_id || null, status: "assigned" }
            : { assigned_counselor_id: assigneeId, expectedState: "student", expectedCounselorId: null, status: "assigned" },
      });
      setAssignedIds((prev) => new Set(prev).add(lead.id));
      setToast(`Assigned to ${assigneeName}`);
      void refreshStore();

    } catch (err) {
      void refreshStore();
      const reason = err instanceof Error && err.message && err.message !== "Request failed" ? err.message : "";
      setError(
        `Could not assign ${leadName} to ${assigneeName}. ${reason || "The server did not accept the change."} Refresh to check current ownership.`,
      );
    } finally {
      setAssigning((prev) => {
        const next = { ...prev };
        delete next[lead.id];
        return next;
      });
    }
  };

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <AlarmClock className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Assign work</h1>
        </div>
      </div>

      {error && <Card className="mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</Card>}
      <Card className="mb-4 p-4">
        <p className="mb-3 text-sm font-medium text-slate-700">Step 1 — choose who to assign</p>
        <div className="flex flex-wrap gap-2">
          {(["telecaller", "counselor"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setParams(mode==="counselor" ? {view:"assign"} : {})}
              className={`rounded-lg px-4 py-2 text-sm font-medium capitalize ${
                assignMode === mode ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {mode === "telecaller" ? "Leads for telecallers" : "Students for counselors"} ({queues[mode].length})
            </button>
          ))}
        </div>
        <div className="mt-3">
          {assignMode === "telecaller" ? (
            <Select value={telecallerId} onChange={(e) => setTelecallerId(e.target.value)}>
              <option value="">Choose telecaller</option>
              {store.telecallers.filter(offer).map((row) => (
                <option key={row.id} value={row.id}>
                  {displayName(row.first_name, row.last_name, row.email)}
                  {row.can_telecall ? " · Counsellor (can telecall)" : " · Telecaller"}
                  {suspendedLabel(row)}
                </option>
              ))}
            </Select>
          ) : (
            <Select value={counselorId} onChange={(e) => setCounselorId(e.target.value)}>
              <option value="">Choose counselor</option>
              {store.counselors.filter(offer).map((row) => (
                <option key={row.id} value={row.id}>
                  {displayName(row.first_name, row.last_name, row.email)} · Counsellor{suspendedLabel(row)} · {load(row.id)} students
                  {row.specializations?.length ? ` · ${row.specializations.join(", ")}` : ""}
                </option>
              ))}
            </Select>
          )}
        </div>
      </Card>

      {assignMode==="counselor" && <div className="mb-4 flex flex-wrap items-center gap-3">
        <span>{waiting.filter(row=>daysWaiting(row)>=SLA_DAYS).length} waiting {SLA_DAYS}+ days</span>
        <Button disabled={busy || !!Object.keys(assigning).length || !chosen.length || !counselorId}
          onClick={()=>void assign(chosen,counselorId)}>Assign selected ({chosen.length})</Button>
      </div>}
      {whatsappWaiting.length > 0 && (
        <Card className="mb-4 overflow-hidden border-emerald-200">
          <p className="border-b border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
            WhatsApp leads — assign a telecaller first ({whatsappWaiting.length})
          </p>
          {whatsappWaiting.map((lead) => {
            const hours = hoursSince(lead.created_at);
            return (
              <div
                key={lead.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-50 px-4 py-3 last:border-b-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-xs font-bold text-white">
                    {initials(lead.first_name, lead.last_name, lead.email)}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{displayName(lead.first_name, lead.last_name, lead.email)}</p>
                    <p className="text-xs text-slate-500">
                      {lead.whatsapp_number || lead.phone || "—"} · WhatsApp · waiting {ageLabel(hours)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge value="whatsapp" className="normal-case" />
                  <Button
                    size="sm"
                    disabled={Boolean(assigning[lead.id]) || assignMode !== "telecaller" || !telecallerId}
                    onClick={() => void assignLead(lead)}
                  >
                    {assigning[lead.id] ? "Assigning…" : "Assign telecaller"}
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <Card className="overflow-hidden">
        <p className="border-b border-slate-200 px-4 py-3 font-bold">Step 2 — assign waiting {assignMode === "telecaller" ? "leads" : "students"}</p>
        {(whatsappWaiting.length ? otherWaiting : waiting).map((lead) => {
          const hours = hoursSince(lead.created_at);
          const sourceLabel = leadSourceLabel(lead);
          return (
            <div
              key={lead.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0"
            >
              <div className="flex min-w-0 items-center gap-3">
                {assignMode==="counselor" && <input type="checkbox" disabled={busy} checked={selected.includes(lead.id)}
                  aria-label={"Select "+displayName(lead.first_name,lead.last_name,lead.email)}
                  onChange={()=>setSelected(ids=>ids.includes(lead.id)?ids.filter(id=>id!==lead.id):[...ids,lead.id])}/>}
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-xs font-bold text-white">
                  {initials(lead.first_name, lead.last_name, lead.email)}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{displayName(lead.first_name, lead.last_name, lead.email)}</p>
                  <p className="text-xs text-slate-500">
                    {(lead.preferred_countries || []).join(", ") || "No country"} · {sourceLabel} · {assignMode==="telecaller" ? "waiting "+ageLabel(hours) : <>
                      {lead.field_of_interest || "No field"} · Converted by {lead.convertedByName || telecallerLabel(store.telecallers,lead.converted_by_super_admin_id || lead.converted_by_telecaller_id)} ·{" "}
                      <span className={daysWaiting(lead)>=SLA_DAYS?"text-red-700":""}>{waitingLabel(daysWaiting(lead))}</span>
                    </>}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge value={isConvertedStudent(lead) ? "converted" : lead.lead_status || "hot"} />
                {isWhatsAppLead(lead) && <Badge value="whatsapp" className="normal-case" />}
                <Button
                  size="sm"
                  disabled={busy || Boolean(assigning[lead.id]) || !selectedAssignee}
                  onClick={() => void assignLead(lead)}
                >
                  {assigning[lead.id] ? "Assigning…" : `Assign ${assignMode}`}
                </Button>
              </div>
            </div>
          );
        })}
        {waiting.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">No one is waiting for a {assignMode}.</p>
        )}
      </Card>
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-medium text-white shadow-card"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
