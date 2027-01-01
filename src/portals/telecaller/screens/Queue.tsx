import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Phone, Plus, X } from "lucide-react";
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
import { LeadView } from "@telecaller/screens/LeadWorkspace";
import type { Lead } from "@telecaller/lib/types";

type Tab = "call" | "messages" | "later" | "done" | "all" | "closed";
const PAGE = 25;
const COLUMNS = "lg:grid-cols-[24px_minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_96px_132px_132px]";
const TONE: Record<string, string> = { hot: "bg-orange-100 text-orange-900", warm: "bg-amber-50 text-amber-900", cold: "bg-slate-100 text-slate-700" };
const personOf = (lead: Lead) => displayName(lead.first_name, lead.last_name, lead.email || "No name");
const calledToday = (lead: Lead) => Boolean(lead.last_contact_date) && indiaDay(new Date(lead.last_contact_date as string)) === indiaDay();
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
  const [side, setSide] = useState<{ id: string; flow: boolean } | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);
  // A promised time can come while the page is open.
  const [, tick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => tick((n) => n + 1), 30000); return () => window.clearInterval(timer); }, []);

  const mine = useMemo(() => store.leads.filter((lead) => !isConvertedStudent(lead)), [store.leads]);
  const unread = useMemo(() => {
    const ids = new Set<string>();
    const byThread = new Map(store.whatsappConversations.map((row) => [String(row.id), String(row.lead_id)]));
    for (const row of store.whatsappMessages) if (row.direction === "inbound" && !row.is_read) ids.add(byThread.get(String(row.conversation_id)) || "");
    const byChat = new Map(store.conversations.map((row) => [String(row.id), row]));
    for (const row of store.messages) {
      const chat = byChat.get(String(row.conversation_id));
      if (chat && !row.is_read && String(row.sender_id) === String(chat.student_id)) ids.add(String(chat.student_id));
    }
    return ids;
  }, [store.conversations, store.messages, store.whatsappConversations, store.whatsappMessages]);
  const hasMessage = (lead: Lead) => unread.has(String(lead.id)) || unread.has(String(lead.user_id || "-"));

  const tests: Record<Tab, (lead: Lead) => boolean> = {
    call: toCall, messages: hasMessage, later: (lead) => leadGroup(lead) === "later", done: calledToday,
    all: (lead) => !isClosed(lead), closed: (lead) => isClosed(lead),
  };
  const TABS: [Tab, string][] = [["call", "To call now"], ["messages", "New messages"], ["later", "Later"], ["done", "Called today"], ["all", "All open"], ["closed", "Closed"]];
  const countries = [...new Set(mine.flatMap((lead) => lead.preferred_countries || []))].sort();
  const sources = [...new Set(mine.map((lead) => lead.lead_source || ""))].filter(Boolean).sort();
  const filtered = Boolean(query || country || source || status !== "all");
  const clear = () => { setQuery(""); setCountry(""); setSource(""); setStatus("all"); };

  const words = query.trim().toLowerCase();
  const digits = words.replace(/\D/g, "");
  const shown = mine
    .filter(tests[tab])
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

  const nextPerson = (after: string, skipped: boolean) => {
    const at = left.findIndex((lead) => lead.id === after);
    const rest = left.filter((lead) => lead.id !== after);
    if (!rest.length) { setSide(null); if (!skipped) toast("All calls are done. Well done."); return; }
    setSide({ id: (skipped ? rest[Math.max(0, at) % rest.length] : rest[0]).id, flow: true });
  };

  const setInterest = async (lead: Lead, value: string) => {
    const before = lead.lead_status || "warm";
    const save = async (status: string) => { await api(`/telecaller/leads/${lead.id}`, { method: "PATCH", body: { lead_status: status } }); await refreshStore(); };
    try {
      await save(value);
      toast(`${personOf(lead)} is now ${value}.`, () => save(before).catch(() => toast("That could not be changed back.")));
    } catch (error) { toast(error instanceof Error ? error.message : "That could not be saved."); }
  };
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

  const row = (lead: Lead) => {
    const group = leadGroup(lead), last = lastCall(lead), phone = lead.phone || lead.whatsapp_number || "";
    const late = group === "late";
    const open = openRow === lead.id;
    return (
      <li key={lead.id} className={cn("border-t border-slate-200 first:border-t-0", picked.includes(lead.id) && "bg-sky-50")}>
        <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:min-h-16 lg:py-2", COLUMNS)}>
          <input type="checkbox" className="hidden h-4 w-4 accent-sky-700 lg:block" aria-label={`Select ${personOf(lead)}`} checked={picked.includes(lead.id)}
            onChange={(event) => setPicked((now) => event.target.checked ? [...now, lead.id] : now.filter((id) => id !== lead.id))} />
          <div className="min-w-0">
            <button type="button" className="block max-w-full truncate text-left font-semibold hover:text-sky-700 hover:underline" onClick={() => setSide({ id: lead.id, flow: false })}>{personOf(lead)}</button>
            <span className="block truncate text-sm tabular-nums text-slate-600">{phone || "No phone"}</span>
            {hasMessage(lead) && <Link to={lead.whatsapp_number ? `/whatsapp?lead=${lead.id}` : `/chat?lead=${lead.id}`} className="text-sm font-semibold text-emerald-700 underline">New message</Link>}
          </div>
          <div className="hidden min-w-0 text-sm lg:block">
            <span className="block truncate">{(lead.preferred_countries || []).join(", ") || "Country not known"}</span>
            <span className="block truncate text-slate-600">{lead.field_of_interest || "Subject not known"}</span>
          </div>
          <div className="order-3 min-w-0 text-sm lg:order-none">
            <span className={cn("block truncate", last.warn && "font-semibold text-amber-800")}>{last.top}</span>
            <span className="block truncate text-slate-600">{last.sub}</span>
          </div>
          <select aria-label={`Interest of ${personOf(lead)}`} value={lead.lead_status || "warm"} disabled={group === "closed"} onChange={(event) => void setInterest(lead, event.target.value)}
            className={cn("order-2 min-h-10 rounded-full border border-transparent px-3 text-sm font-semibold hover:border-slate-400 lg:order-none", TONE[lead.lead_status] || TONE.warm)}>
            <option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option>
          </select>
          <div className="order-4 text-right text-sm lg:order-none lg:text-left">
            {group === "closed" ? <span className="text-slate-600">{lead.next_follow_up_date ? `Opens ${niceDay(lead.next_follow_up_date)}` : "No more calls"}</span>
              : group === "new" ? <span className="font-semibold text-amber-800">Call now</span>
                : <NextDate lead={lead} late={late} move={(date) => void moveDate([lead.id], date)} />}
          </div>
          <div className="order-5 col-span-2 flex gap-2 lg:order-none lg:col-span-1">
            {group !== "closed" && phone && <a href={`tel:${phone}`} onClick={() => setOpenRow(lead.id)}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-navy-900 text-sm font-bold text-white lg:hidden"><Phone className="h-4 w-4" /> Call</a>}
            <button type="button" aria-expanded={open} onClick={() => group === "closed" ? void reopen(lead) : setOpenRow(open ? "" : lead.id)}
              className={cn("min-h-11 flex-1 rounded-xl border border-navy-900 px-3 text-sm font-bold lg:min-h-10", open ? "bg-navy-900 text-white" : "bg-white text-navy-900 hover:bg-slate-100")}>
              {group === "closed" ? "Open again" : "Record call"}
            </button>
          </div>
        </div>
        {open && group !== "closed" && <div className="border-t border-slate-200 bg-sky-50/60 px-4 py-4"><CallForm lead={lead} onSaved={() => setOpenRow("")} /></div>}
      </li>
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="text-xl font-bold sm:text-2xl">My leads</h1>
        <p className="order-last flex w-full items-center gap-3 text-sm font-medium text-slate-600 sm:order-none sm:w-auto">
          <span aria-hidden className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-slate-200 sm:w-32 sm:flex-none">
            <span className="block h-full bg-emerald-600 transition-all" style={{ width: `${(done / (done + left.length || 1)) * 100}%` }} />
          </span>
          {done} called today, {left.length} to call
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setAdding((now) => !now)}>{adding ? <><X className="h-4 w-4" /> Cancel</> : <><Plus className="h-4 w-4" /> Add lead</>}</Button>
          <Button type="button" disabled={!left.length} onClick={() => setSide({ id: left[0].id, flow: true })}><Phone className="h-4 w-4" /> Start calling</Button>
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
        <Input className="min-w-0 sm:max-w-64" type="search" aria-label="Find a person" placeholder="Name or phone" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }} />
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
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-navy-950 px-4 py-2 text-sm font-semibold text-white">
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
        {tab === "call" ? CALL_GROUPS.map((group) => {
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

      {side && (
        <SidePanel key={side.flow ? "flow" : side.id} flow={side.flow} left={left.length} onClose={() => setSide(null)} onSkip={() => nextPerson(side.id, true)}>
          <LeadView key={side.id} id={side.id} panel next={side.flow ? "Save and next person" : undefined}
            onSaved={side.flow ? () => nextPerson(side.id, false) : undefined}
            onConverted={() => { toast("Converted. A counselor takes over next."); if (side.flow) nextPerson(side.id, false); else setSide(null); }} />
        </SidePanel>
      )}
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

function SidePanel({ flow, left, onClose, onSkip, children }: { flow: boolean; left: number; onClose: () => void; onSkip: () => void; children: React.ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  const leave = useRef(onClose);
  leave.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") leave.current(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); before?.focus?.(); };
  }, []);
  return (
    <div role="dialog" aria-label="Lead" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col bg-slate-50 shadow-2xl">
      <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <p className="mr-auto text-sm font-semibold text-slate-600">{flow ? `${plural(left, "person", "people")} to call` : "Lead"}</p>
        {flow && left > 1 && <Button type="button" variant="secondary" onClick={onSkip}>Skip for now</Button>}
        <button ref={close} type="button" className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold hover:bg-slate-100" onClick={onClose}><X className="h-4 w-4" /> Close</button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-24">{children}</div>
    </div>
  );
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
