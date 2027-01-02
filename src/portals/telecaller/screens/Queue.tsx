import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MessageCircle, Phone, Plus, X } from "lucide-react";
import { LeadFields } from "@shared/LeadFields";
import { leadError } from "@shared/leadFields.mjs";
import { callOutcomes } from "@shared/callOutcomes.mjs";
import { CALL_GROUPS, GROUP_NAMES, callOrder, indiaDay, isClosed, leadGroup } from "@shared/callRules.mjs";
import { CallingHistory } from "../../../shared/CallingHistory";
import { api } from "@telecaller/lib/api";
import { refreshStore, useStore } from "@telecaller/lib/store";
import { toast } from "@telecaller/lib/toast";
import { clock, cn, dayInLine, daysSince, displayName, isConvertedStudent, niceDay, sourceName } from "@telecaller/lib/utils";
import { Button } from "@telecaller/components/ui/Button";
import { Card } from "@telecaller/components/ui/Card";
import { Input, Select } from "@telecaller/components/ui/Field";
import { CallForm } from "@telecaller/components/CallForm";
import { TransferInbox } from "@shared/components/Transfers";
import { Interest } from "@telecaller/components/Interest";
import { conversionDetails } from "@shared/conversion.mjs";
import type { Lead } from "@telecaller/lib/types";

type Tab = "call" | "messages" | "later" | "done" | "ready" | "all" | "closed";
const PAGE = 25;
const COLUMNS = "lg:grid-cols-[24px_minmax(0,1fr)_minmax(0,0.85fr)_minmax(0,1.6fr)_92px_128px_168px]";
const personOf = (lead: Lead) => displayName(lead.first_name, lead.last_name, lead.email || "No name");
const calledToday = (lead: Lead) => Boolean(lead.last_contact_date) && indiaDay(new Date(lead.last_contact_date as string)) === indiaDay();
/** Everything a student needs is written, and somebody talked to them. */
const ready = (lead: Lead) => !isClosed(lead) && lead.last_call_outcome === "connected" && !conversionDetails(lead).missing.length;
const toCall = (lead: Lead) => CALL_GROUPS.includes(leadGroup(lead));
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function lastCall(lead: Lead) {
  if (!lead.last_contact_date) {
    const age = daysSince(lead.created_at);
    return { top: "Not called yet", sub: age === null ? "" : age === 0 ? "Came today" : `Came ${plural(age, "day", "days")} ago`, warn: false };
  }
  const label = callOutcomes.find(([key]) => key === lead.last_call_outcome)?.[1] || "Called";
  const tries = Number(lead.no_answer_count || 0);
  const day = niceDay(indiaDay(new Date(lead.last_contact_date)));
  return tries > 2 ? { top: `No answer, ${tries} times`, sub: day, warn: true } : { top: label, sub: day, warn: false };
}

export default function Queue() {
  const store = useStore();
  const [tab, setTab] = useState<Tab>("call");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [country, setCountry] = useState("");
  const [source, setSource] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [openRow, setOpenRow] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);
  // A promised time can come while the page is open.
  const [, tick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => tick((n) => n + 1), 30000); return () => window.clearInterval(timer); }, []);

  const mine = useMemo(() => store.leads.filter((lead) => !isConvertedStudent(lead)), [store.leads]);
  const hasMessage = (lead: Lead) => Number(lead.unread || 0) > 0;
  const tests: Record<Tab, (lead: Lead) => boolean> = {
    call: toCall, messages: hasMessage, later: (lead) => leadGroup(lead) === "later", done: calledToday, ready,
    all: (lead) => !isClosed(lead), closed: (lead) => isClosed(lead),
  };
  const TABS: [Tab, string][] = [["call", "To call now"], ["messages", "New messages"], ["later", "Later"], ["done", "Called today"], ["ready", "Ready to convert"], ["all", "All open"], ["closed", "Closed"]];
  const countries = [...new Set(mine.flatMap((lead) => lead.preferred_countries || []))].sort();
  const sources = [...new Set(mine.map((lead) => lead.lead_source || ""))].filter(Boolean).sort();
  const filtered = Boolean(query || country || source || status !== "all");
  const clear = () => { setQuery(""); setCountry(""); setSource(""); setStatus("all"); };

  const words = query.trim().toLowerCase();
  const digits = words.replace(/\D/g, "");
  const shown = mine
    // A search looks at everybody, not only at the open tab.
    .filter((lead) => words || tests[tab](lead))
    .filter((lead) => status === "all" || (lead.lead_status || "warm") === status)
    .filter((lead) => !country || (lead.preferred_countries || []).includes(country))
    .filter((lead) => !source || lead.lead_source === source)
    .filter((lead) => !words || `${lead.first_name} ${lead.last_name} ${lead.email}`.toLowerCase().includes(words)
      || (digits.length > 2 && `${lead.phone} ${lead.whatsapp_number || ""}`.replace(/\D/g, "").includes(digits)))
    .sort((a, b) => tab === "call" || tab === "all" ? callOrder(a, b)
      : tab === "later" ? String(a.next_follow_up_date || "9").localeCompare(String(b.next_follow_up_date || "9"))
        : String(b.last_contact_date || "").localeCompare(String(a.last_contact_date || "")));
  const left = mine.filter(toCall).sort((a, b) => callOrder(a, b));
  const done = mine.filter(calledToday).length;
  const page = shown.slice(0, limit);
  const go = (next: Tab) => { setTab(next); setLimit(PAGE); setOpenRow(""); setPicked([]); };

  const moveDate = async (ids: string[], date: string) => {
    setMoving(true);
    try {
      const { moved, skipped } = await api<{ moved: number; skipped: number }>("/telecaller/next-call", { method: "POST", body: { ids, date } });
      await refreshStore();
      setPicked([]);
      toast(`${plural(moved, "person", "people")} moved to ${dayInLine(date)}.${skipped ? ` ${skipped} not moved: never called, or closed.` : ""}`);
    } catch (error) { toast(error instanceof Error ? error.message : "The date could not be changed."); }
    finally { setMoving(false); }
  };
  const reopen = async (lead: Lead) => {
    try { await api(`/telecaller/leads/${lead.id}/reopen`, { method: "POST" }); await refreshStore(); toast(`${personOf(lead)} is open again.`); }
    catch (error) { toast(error instanceof Error ? error.message : "This lead could not be opened."); }
  };

  const openLead = (lead: Lead, view?: string) => navigate(`/leads/${lead.id}`, { state: { ids: shown.map((row) => row.id), view } });

  const row = (lead: Lead) => {
    const group = leadGroup(lead), last = lastCall(lead), phone = lead.phone || lead.whatsapp_number || "";
    const late = group === "late", fresh = group === "active";
    const open = openRow === lead.id;
    return (
      <li key={lead.id} className={cn("border-t border-slate-200 first:border-t-0", picked.includes(lead.id) && "bg-sky-50")}>
        <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:min-h-16 lg:py-2", COLUMNS)}>
          <input type="checkbox" className="hidden h-4 w-4 accent-sky-700 lg:block" aria-label={`Select ${personOf(lead)}`} checked={picked.includes(lead.id)}
            onChange={(event) => setPicked((now) => event.target.checked ? [...now, lead.id] : now.filter((id) => id !== lead.id))} />
          <div className="min-w-0">
            <Link to={`/leads/${lead.id}`} state={{ ids: shown.map((row) => row.id) }} className="block max-w-full truncate text-[15px] font-semibold hover:text-sky-700 hover:underline">{personOf(lead)}</Link>
            <span className="block truncate text-sm tabular-nums text-slate-600">{phone || "No phone"}</span>
          </div>
          <div className="hidden min-w-0 text-sm lg:block">
            <span className="block truncate">{(lead.preferred_countries || []).join(", ") || "Country not known"}</span>
            <span className="block truncate text-slate-600">{lead.field_of_interest || "Subject not known"}</span>
          </div>
          <div className="order-3 min-w-0 text-sm lg:order-none">
            <span className={cn("block truncate", last.warn && "font-semibold text-amber-800")}>{last.top}{lead.last_contact_date ? `, ${last.sub}` : ""}</span>
            <span className="block truncate text-[13px] text-slate-600" title={lead.last_note || undefined}>
              {fresh ? <b className="font-semibold text-emerald-700">{lead.step} </b> : lead.document_problem ? <b className="font-semibold text-amber-800">Document problem </b> : ready(lead) ? <b className="font-semibold text-emerald-700">Ready to convert </b> : null}
              {lead.last_note || (last.warn ? "Try a message" : lead.last_contact_date ? "" : last.sub)}
            </span>
          </div>
          <div className="order-2 lg:order-none">{group === "closed" ? <span className="text-[13px] text-slate-600">Closed</span> : <Interest lead={lead} />}</div>
          <div className="order-4 text-right text-sm lg:order-none lg:text-left">
            {group === "closed" ? <span className="text-slate-600">{lead.next_follow_up_date ? `Opens ${niceDay(lead.next_follow_up_date)}` : "No more calls"}</span>
              : group === "new" ? <span className="font-semibold text-amber-800">Call now</span>
                : <NextDate lead={lead} late={late} move={(date) => void moveDate([lead.id], date)} />}
          </div>
          <div className="order-5 col-span-2 flex gap-2 lg:order-none lg:col-span-1">
            {group !== "closed" && phone && <a href={`tel:${phone}`} onClick={() => setOpenRow(lead.id)}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-navy-900 text-[15px] font-semibold text-white lg:hidden"><Phone className="h-4 w-4" /> Call</a>}
            {group !== "closed" && <button type="button" title="Messages" aria-label={`Messages with ${personOf(lead)}${lead.unread ? `, ${lead.unread} new` : ""}`} onClick={() => openLead(lead, "message")}
              className={cn("grid min-h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-300 bg-white hover:border-navy-900 lg:min-h-10 lg:w-10", lead.unread && "border-emerald-600 text-emerald-700")}><MessageCircle className="h-4 w-4" aria-hidden /></button>}
            <button type="button" aria-expanded={open} onClick={() => group === "closed" ? void reopen(lead) : setOpenRow(open ? "" : lead.id)}
              className={cn("min-h-11 flex-1 whitespace-nowrap rounded-lg border px-3 text-[15px] font-semibold lg:min-h-10", open ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-navy-900 hover:border-navy-900")}>
              {group === "closed" ? "Open again" : "Record call"}
            </button>
          </div>
        </div>
        {open && group !== "closed" && <div className="border-t border-slate-200 bg-sky-50/60 px-4 py-4">
          {lead.last_note && <p className="mb-3 text-[15px]"><span className="text-slate-600">Last note:</span> {lead.last_note}</p>}
          <CallForm lead={lead} onSaved={() => setOpenRow("")} />
          <button type="button" className="mt-2 min-h-10 text-[15px] font-semibold text-sky-700 hover:underline" onClick={() => openLead(lead)}>Open full profile</button>
        </div>}
      </li>
    );
  };

  return (
    <div>
      <TransferInbox api={api} moved={refreshStore} />
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="text-2xl font-bold">My leads</h1>
        <p className="order-last flex w-full items-center gap-3 text-sm font-medium text-slate-600 sm:order-none sm:w-auto">
          <span aria-hidden className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-slate-200 sm:w-32 sm:flex-none">
            <span className="block h-full bg-emerald-600 transition-all" style={{ width: `${(done / (done + left.length || 1)) * 100}%` }} />
          </span>
          {done} called today, {left.length} to call
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setAdding((now) => !now)}>{adding ? <><X className="h-4 w-4" /> Cancel</> : <><Plus className="h-4 w-4" /> Add lead</>}</Button>
          <Button type="button" disabled={!left.length} onClick={() => navigate(`/leads/${left[0].id}?calling=1`)}><Phone className="h-4 w-4" /> Start calling</Button>
        </div>
      </div>

      {adding && <AddLead onDone={() => setAdding(false)} />}

      <div role="tablist" aria-label="My leads" className="mb-3 flex overflow-x-auto border-b border-slate-200">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => go(key)}
            className={cn("min-h-11 shrink-0 whitespace-nowrap border-b-[3px] px-3 text-sm font-semibold", tab === key ? "border-navy-900 text-navy-900" : "border-transparent text-slate-600 hover:text-navy-900")}>
            {label} <span className="ml-1 font-medium tabular-nums">{mine.filter(tests[key]).length}</span>
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <Input className="min-w-0 sm:max-w-64" type="search" aria-label="Find a person" placeholder="Name, phone or email" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }} />
        <Select className="min-w-0 flex-1 basis-28 sm:max-w-40" aria-label="Interest" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">Interest</option><option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option>
        </Select>
        {countries.length > 1 && <Select className="min-w-0 flex-1 basis-28 sm:max-w-44" aria-label="Country" value={country} onChange={(event) => setCountry(event.target.value)}>
          <option value="">Country</option>{countries.map((name) => <option key={name}>{name}</option>)}
        </Select>}
        {sources.length > 1 && <Select className="min-w-0 flex-1 basis-28 sm:max-w-44" aria-label="Came from" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">Came from</option>{sources.map((key) => <option key={key} value={key}>{sourceName(key)}</option>)}
        </Select>}
        {filtered && <Button type="button" variant="ghost" onClick={clear}>Clear</Button>}
      </div>

      {picked.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-navy-950 px-4 py-2 text-sm font-semibold text-white">
          {picked.length} selected. Move the next call to
          {([[0, "Today"], [1, "Tomorrow"], [7, "Next week"]] as [number, string][]).map(([days, label]) => (
            <button key={days} type="button" disabled={moving} className="min-h-9 rounded-lg bg-white px-3 text-navy-950 disabled:opacity-50" onClick={() => void moveDate(picked, indiaDay(new Date(), days))}>{label}</button>
          ))}
          <button type="button" className="min-h-9 px-3 underline" onClick={() => setPicked([])}>Cancel</button>
        </div>
      )}

      <Card className="overflow-hidden">
        {page.length > 0 && (
          <div className={cn("hidden items-center gap-x-3 border-b border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 lg:grid", COLUMNS)}>
            <input type="checkbox" className="h-4 w-4 accent-sky-700" aria-label="Select all shown" checked={page.every((lead) => picked.includes(lead.id))}
              onChange={(event) => setPicked(event.target.checked ? page.slice(0, 100).map((lead) => lead.id) : [])} />
            <span>Person</span><span>Wants</span><span>Last call</span><span>Interest</span><span>Next call</span><span />
          </div>
        )}
        {tab === "call" && !words ? CALL_GROUPS.map((group) => {
          const all = shown.filter((lead) => leadGroup(lead) === group), rows = page.filter((lead) => leadGroup(lead) === group);
          return rows.length > 0 && (
            <section key={group} className="border-t border-slate-200 first:border-t-0">
              <h2 className="bg-slate-100 px-4 py-2 text-sm font-bold">{GROUP_NAMES[group]} <span className="ml-1 font-medium text-slate-600">{all.length}</span></h2>
              <ul>{rows.map(row)}</ul>
            </section>
          );
        }) : <ul>{page.map(row)}</ul>}
        {!shown.length && (
          <div className="p-10 text-center text-sm text-slate-600">
            <p className="text-base font-bold text-navy-900">{!mine.length ? "No leads yet" : filtered ? "Nobody matches" : tab === "call" ? "All calls are done. Well done." : "Nobody here"}</p>
            <p className="mt-1">{!mine.length ? "Add a lead, or wait for your Branch Head to give you one."
              : filtered ? <button type="button" className="font-semibold text-sky-700 underline" onClick={clear}>Clear the filters</button>
                : tab === "call" ? "Look at Later if you have time." : ""}</p>
          </div>
        )}
      </Card>
      {shown.length > limit && <div className="mt-3 text-center"><Button type="button" variant="secondary" onClick={() => setLimit((now) => now + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more, {shown.length - limit} left</Button></div>}

      <div className="mt-6"><CallingHistory events={store.callingHistory} /></div>
    </div>
  );
}

/** The next call date in the row. A tap turns it into a date field. */
function NextDate({ lead, late, move }: { lead: Lead; late: boolean; move: (date: string) => void }) {
  const [edit, setEdit] = useState(false);
  const date = lead.next_follow_up_date?.slice(0, 10) || "";
  if (edit) return <input type="date" autoFocus aria-label="Next call date" min={indiaDay()} defaultValue={date >= indiaDay() ? date : indiaDay()}
    className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
    onKeyDown={(event) => { if (event.key === "Escape") setEdit(false); if (event.key === "Enter") event.currentTarget.blur(); }}
    onBlur={(event) => { setEdit(false); const value = event.target.value; if (value && value !== date && value >= indiaDay()) move(value); }} />;
  return <button type="button" title="Change the next call" onClick={() => setEdit(true)}
    className={cn("min-h-10 rounded-lg text-left font-semibold hover:underline", late && "text-amber-800")}>
    {!date ? "No date" : late ? `Late, ${niceDay(date)}` : `${niceDay(date)}${lead.next_follow_up_time ? `, ${clock(lead.next_follow_up_time)}` : ""}`}
  </button>;
}

function AddLead({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [duplicate, setDuplicate] = useState("");
  const [branches, setBranches] = useState<{ id: string; name: string; is_active: boolean }[]>([]);
  useEffect(() => {
    void api<{ branches: typeof branches }>("/branches").then((r) => setBranches(r.branches.filter((b) => b.is_active)))
      .catch(() => setProblem("Could not load branches."));
  }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setDuplicate("");
    const invalid = leadError(data, true);
    if (invalid) return setProblem(invalid);
    setBusy(true);
    setProblem("");
    try {
      const created = await api<Lead>("/telecaller/leads", { method: "POST", body: { ...data, branchId: data.branchId || undefined } });
      await refreshStore();
      onDone();
      navigate(`/leads/${created.id}`);
    } catch (error) {
      if (error instanceof Error && "duplicate" in error) setDuplicate(String(error.duplicate));
      setProblem(error instanceof Error ? error.message : "Could not add the lead.");
    } finally { setBusy(false); }
    return undefined;
  };
  return (
    <Card className="mb-4 p-5">
      <p className="mb-3 font-semibold">Add a lead</p>
      {problem && <p role="alert" className="mb-3 text-sm font-semibold text-rose-700">{problem} {duplicate && <Link className="underline" to={duplicate}>Open existing lead</Link>}</p>}
      <form onSubmit={(event) => void save(event)} className="grid gap-3 sm:grid-cols-2">
        <LeadFields branches={branches} />
        <div className="sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add to my leads"}</Button></div>
      </form>
    </Card>
  );
}
