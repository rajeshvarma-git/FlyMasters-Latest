import { RecordTransfers } from "@shared/components/Transfers";
import {NextDegree,useNextDegree} from "@shared/AcademicDetails";
import {LeadPhone} from "@shared/LeadFields";
import {leadError,indiaToday} from "@shared/leadFields.mjs";
import { LeadTimeline } from "@shared/LeadTimeline";
import { CallingHistory } from "../../../shared/CallingHistory";
import { MatchList } from "@shared/MatchList";
import { RankedChoices } from "@shared/RankedChoices";
import { api } from "@counselor/lib/api";
import { conversionDetails } from "@shared/conversion.mjs";
import { StudySummary } from "@shared/StudySummary";
import { useMemo, useState } from "react";
import { Flame, Mail, Phone, PhoneCall } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@counselor/context/AuthContext";
import { saveCallingDetails, convertLeadAsTelecaller, logLeadCall, reopenLead, useLocalStore, refreshStore } from "@counselor/lib/store";
import type { LeadStatus } from "@counselor/lib/types";
import { Badge } from "@counselor/components/ui/Badge";
import { Button } from "@counselor/components/ui/Button";
import { Card } from "@counselor/components/ui/Card";
import { Input, Label, Select, Textarea } from "@counselor/components/ui/Field";

const STATUSES: LeadStatus[] = ["cold", "warm", "hot"];
import { CLOSING, isClosed } from "@shared/callRules.mjs";
import { callOutcomes } from "../../../shared/callOutcomes.mjs";
import { telecallingLeads } from "@counselor/lib/workload";
const OUTCOMES = callOutcomes.map(([value, label]) => ({ value, label }));

/**
 * LEADS TO CALL — the telecalling half of a counselor's login.
 *
 * Two jobs, two screens, one login:
 *   - Leads to call (this screen): leads Admin gave this person as their TELECALLER. They call, log each
 *     call, set a follow-up, and convert the lead to a student when the details are captured.
 *   - My Students (MyStudents.tsx): students Admin assigned to this person as their COUNSELOR.
 * After "Convert to student" the person leaves this list and waits for Admin to assign a counselor (it can
 * be this same person). Calls are written by the same server handler the Telecaller portal uses
 * (POST /api/counselor/leads/:id/contact), so history looks identical in both portals.
 */
export default function MyLeads() {
  const { user } = useAuth();
  const store = useLocalStore();
  const [params] = useSearchParams();
  const historical = params.get("history");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState("connected");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<LeadStatus>("warm");
  const [follow, setFollow] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [convertedName, setConvertedName] = useState("");

  // The server already limits this list to the person's own leads (branch + alias aware).
  const leads = useMemo(
    () =>
      telecallingLeads(store.leads, user?.id),
    [store.leads, user?.id],
  );
  const selected = leads.find((lead) => lead.id === selectedId) || leads[0] || null;

  const degree=useNextDegree(selected);
  const { missing, phone } = conversionDetails(selected || {});

  const pick = (id: string) => {
    const lead = leads.find((item) => item.id === id);
    setSelectedId(id);
    setOutcome("connected");
    setNote("");
    setError("");
    setFlash("");
    setStatus(((lead?.lead_status as LeadStatus) || "warm") as LeadStatus);
    setFollow(lead?.next_follow_up_date?.slice(0, 10) || "");
    setTime(lead?.next_follow_up_time || "");
  };

  const saveCall = async () => {
    if (!selected) return;
    const invalid=leadError({next_follow_up_date:follow},false,selected.next_follow_up_date);
    if(invalid)return setError(invalid);
    if(outcome==="callback" && (!follow || !time))return setError("Choose the date and the time to call back.");
    setBusy("call");
    setError("");
    setFlash("");
    try {
      await logLeadCall(selected.id, { outcome, note, lead_status: status, next_follow_up_date: CLOSING.includes(outcome) ? null : follow || null,
        next_follow_up_time: outcome === "callback" ? time : null });
      setNote("");
      setFlash("Call saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the call.");
    } finally {
      setBusy("");
    }
  };

  const convert = async () => {
    if (!selected) return;
    setBusy("convert");
    setError("");
    setFlash("");
    const name = `${selected.first_name} ${selected.last_name}`.trim() || "The lead";
    try {
      await convertLeadAsTelecaller(selected.id,degree.value);
      setConvertedName(name);
      setSelectedId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not convert this lead.");
    } finally {
      setBusy("");
    }
  };



  if (historical && store.callingHistory?.some(event => event.leadId === historical)) {
    return <section><Link to="/leads">Back to leads</Link><LeadTimeline key={historical} leadId={historical} inline /></section>;
  }
  return (
    <div>
      <details className="mb-4 rounded-xl border bg-white p-4">
        <summary className="cursor-pointer font-semibold">Converted by me ({store.convertedByMe?.length ?? 0})</summary>
        <p className="my-2 text-sm text-slate-500">Read only. Your conversions stay here after handoff.</p>
        {!store.convertedByMe?.length && <p>No conversions yet.</p>}
        <ul className="divide-y">{store.convertedByMe?.map(student => (
          <li key={student.id} className="py-2">
            <strong>{student.name}</strong> · {new Date(student.at).toLocaleDateString("en-IN")}
            <LeadTimeline leadId={student.id} />
          </li>
        ))}</ul>
      </details>
      <CallingHistory events={store.callingHistory} />
      <div className="mb-6 flex items-center gap-3">
        <PhoneCall className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Leads to call</h1>
          <p className="text-slate-600">
            Leads Admin gave you to call. Log each call and convert when the details are captured. Your students are under{" "}
            <Link to="/students" className="font-medium text-sky-600 underline">My Students</Link>.
          </p>
        </div>
      </div>

      {convertedName ? (
        <Card className="mb-4 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <p className="font-semibold">{convertedName} is now a student.</p>
          <p>Waiting for Admin to assign a counselor (this can be you). Once assigned, they appear under My Students.</p>
        </Card>
      ) : null}

      {leads.length === 0 ? (
        <Card className="p-12 text-center">
          <PhoneCall className="mx-auto mb-3 h-12 w-12 text-slate-300" />
          <p className="font-semibold">No leads to call right now</p>
          <p className="text-sm text-slate-500">
            When Admin gives you a lead to call, it shows up here. If you only counsel, this list stays empty and that is normal.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="grid content-start gap-2">
            {leads.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => pick(lead.id)}
                className={`rounded-xl border p-3 text-left ${selected?.id === lead.id ? "border-sky-500 bg-sky-50" : "border-slate-200 bg-white hover:bg-slate-50"}`}
              >
                <p className="flex items-center gap-2 font-semibold">
                  {lead.lead_status === "hot" && <Flame className="h-4 w-4 text-orange-500" />}
                  {lead.first_name} {lead.last_name}
                </p>
                <p className="text-xs text-slate-500">
                  {(lead.preferred_countries || []).join(", ") || "No country yet"} · {lead.field_of_interest || "No field yet"}
                </p>
                <div className="mt-2"><Badge value={isClosed(lead) ? "closed" : lead.lead_status || "cold"} /></div>
              </button>
            ))}
          </div>

          {selected ? (
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xl font-bold">{selected.first_name} {selected.last_name}</p>
                  <div className="mt-1 flex flex-wrap gap-3 text-sm text-slate-500">
                    <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{selected.email}</span>
                    <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{phone || selected.phone || "No phone"}</span>
                  </div>
                  <p className="mt-2 text-sm">
                    {(selected.preferred_countries || []).join(", ") || "No country yet"} · {selected.field_of_interest || "No field yet"}
                    {selected.academic_score ? ` · ${selected.academic_score}` : ""}
                  </p>
                </div>
                <NextDegree {...degree}/>
                <Button variant="secondary" disabled={!degree.value || !!busy || missing.length > 0 || selected.assigned_telecaller_id !== user?.id} onClick={() => void convert()}>
                  {busy === "convert" ? "Converting…" : "Convert to student"}
                </Button>
              </div>
            <StudySummary lead={selected} />
            <LeadTimeline key={selected.id} leadId={selected.id}/>
            <RecordTransfers key={`moves:${selected.id}`} leadId={selected.id} api={api} canAsk changed={refreshStore} />
            <MatchList leadId={selected.id} api={api} />
            <RankedChoices leadId={selected.id} request={api} />
              <p className="mt-2 text-xs text-slate-500">
                {missing.length ? `Capture ${missing.join(", ")} before converting.` : "After conversion, a counselor must be assigned manually."}
              </p>

              {error ? <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2 text-sm text-rose-700">{error}</p> : null}
              {flash ? <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-700">{flash}</p> : null}

              {selected.assigned_telecaller_id === user?.id && (
                <form key={"details:"+selected.id} className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={async event => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  const invalid=leadError(Object.fromEntries(data));
                  if(invalid)return setError(invalid);
                  setBusy("details");
                  setError("");
                  setFlash("");
                  try {
                    await saveCallingDetails(selected.id, {
                      phone: String(data.get("phone") || ""),
                      ...(String(data.get("email") || "").trim() && { email: String(data.get("email")) }),
                      field_of_interest: String(data.get("field") || ""),
                      preferred_countries: String(data.get("countries") || "").split(",").map(c => c.trim()).filter(Boolean),
                    });
                    setFlash("Lead details saved.");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not save details.");
                  } finally {
                    setBusy("");
                  }
                }}>
                  <LeadPhone value={selected.phone || ""}/>
                  {missing.includes("email") && <label>Email, needed before converting<Input name="email" type="email" /></label>}
                  <label>Field of interest<Input name="field" defaultValue={selected.field_of_interest || ""} /></label>
                  <label>Preferred countries<Input name="countries" placeholder="UK, Canada" defaultValue={selected.preferred_countries.join(", ")} /></label>
                  <div className="self-end"><Button type="submit" disabled={!!busy}>{busy === "details" ? "Saving…" : "Save details"}</Button></div>
                </form>
              )}

              {isClosed(selected) && <p className="mt-4 rounded-lg bg-slate-100 p-3 text-sm">This lead is closed. Nobody has to call.{" "}
                <button type="button" className="font-semibold text-sky-700 underline" disabled={!!busy} onClick={() => {
                  setBusy("reopen"); setError("");
                  reopenLead(selected.id).catch(e => setError(e instanceof Error ? e.message : "Could not open this lead.")).finally(() => setBusy(""));
                }}>Open again</button></p>}
              <h2 className="mt-5 font-semibold">Log this call</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {OUTCOMES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setOutcome(item.value)}
                    className={`rounded-full border px-3 py-1.5 text-sm font-medium ${outcome === item.value ? "border-sky-500 bg-sky-50 text-sky-700" : "border-slate-300 bg-white text-slate-700"}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Lead is now</Label>
                  <Select value={status} onChange={(e) => setStatus(e.target.value as LeadStatus)}>
                    {STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
                  </Select>
                </div>
                <div>
                  <Label>Next follow-up</Label>
                  <Input type="date" min={follow===selected.next_follow_up_date?.slice(0,10) ? undefined : indiaToday()} value={follow} onChange={(e) => setFollow(e.target.value)} />
                </div>
                {outcome === "callback" && <div>
                  <Label>What time?</Label>
                  <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>}
                {CLOSING.includes(outcome) && <p className="text-sm sm:col-span-2">No more calls. This lead moves to Closed. The history stays.</p>}
              </div>
              <div className="mt-3">
                <Label>What did they say?</Label>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={outcome === "other" ? "Enter the reason (required)" : "Budget, intake, documents they have"} />
              </div>
              <div className="mt-3 flex justify-end">
                <Button disabled={busy === "call"} onClick={() => void saveCall()}>{busy === "call" ? "Saving…" : "Save call"}</Button>
              </div>

              <h2 className="mt-5 font-semibold">Call history</h2>
              <LeadTimeline key={"calls:"+selected.id} leadId={selected.id} callsOnly notes={selected.notes || ""} />
              <p className="mt-4 border-t pt-3 text-xs text-slate-500">Call notes are for staff only. Students never see them.</p>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}
