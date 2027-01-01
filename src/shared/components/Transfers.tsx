import { FormEvent, ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { MIN_REASON, NO_REASONS, YES_REASONS, reasonLabel, reasonMissing, reasonsFor, type Reason } from "../transferReasons.mjs";
import { reasonLength } from "../reasonRule.mjs";

type Api = <T = any>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;
export type Why = { reason_code: string; note: string };
export const NO_WHY: Why = { reason_code: "", note: "" };
export const whyMissing = (why: Why, list: Reason[]) => reasonMissing(why.reason_code, why.note, list);
type Step = { step: string; by: string; name: string; at: string; reason_code?: string; note?: string };
export type Request = { id: string; flow?: string; stage?: string; status: string; kind: string; count: number; lead_name?: string; lead_ids?: string[]; source_name?: string; destination_name?: string;
  from_name?: string; to_name?: string; reason?: string; reason_code?: string; note?: string; requested_by?: string; requested_by_name?: string | null; steps?: Step[]; can?: string | null; created_at?: string };

const WORDS: Record<string, string> = { asked: "asked", sent_on: "sent it on", accepted: "said yes", declined: "said no", cancelled: "closed it", reversed: "undid it" };
const button = "min-h-11 rounded-lg px-4 text-[15px] font-semibold disabled:opacity-50 sm:min-h-10";
const dark = `${button} bg-navy-900 text-white`, light = `${button} border border-slate-300 bg-white text-navy-900 hover:border-navy-900`;
const when = (at?: string) => at ? new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "";
const message = (error: unknown) => error instanceof Error ? error.message : "This could not be saved. Please try again.";

/** Pick a reason, then say it in your own words. The same fields for asking, for yes and for no. */
export function ReasonFields({ list, value, onChange, title = "Why?", help }: { list: Reason[]; value: Why; onChange: (why: Why) => void; title?: string; help?: string }) {
  const id = useId(), left = MIN_REASON - reasonLength(value.note);
  return (
    <div className="grid gap-3 text-[15px]">
      <div role="group" aria-label={title}>
        <p className="mb-2 text-[13px] font-semibold">{title}</p>
        <div className="flex flex-wrap gap-2">{list.map((row) => (
          <button key={row.key} type="button" aria-pressed={value.reason_code === row.key} onClick={() => onChange({ ...value, reason_code: row.key })}
            className={`min-h-11 rounded-full border px-4 text-left text-[15px] font-medium sm:min-h-10 ${value.reason_code === row.key ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white hover:border-navy-900"}`}>{row.label}</button>
        ))}</div>
      </div>
      <div>
        <label htmlFor={id} className="mb-1 block text-[13px] font-semibold">In your own words</label>
        <textarea id={id} rows={2} maxLength={500} value={value.note} onChange={(event) => onChange({ ...value, note: event.target.value })} aria-describedby={`${id}-left`}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
        <p id={`${id}-left`} className={`mt-1 text-[13px] ${left > 0 ? "text-slate-600" : "font-semibold text-emerald-700"}`}>{left > 0 ? `${left} more letters needed` : "Good"}{help && <span className="font-normal text-slate-600">. {help}</span>}</p>
      </div>
    </div>
  );
}

/** Who did what, when and why. One line for each step. */
export function TransferSteps({ row }: { row: Request }) {
  const waits = row.status !== "pending" ? "" : row.flow === "person" ? row.to_name : row.stage === "review" ? "somebody to send it on" : `the Branch Head of ${row.destination_name}`;
  return (
    <ol className="mt-2 grid gap-1.5 border-l-2 border-slate-200 pl-3 text-[15px]">
      {(row.steps || []).map((item, index) => (
        <li key={index}><span className="font-semibold">{item.name}</span> {WORDS[item.step] || item.step}<span className="text-[13px] text-slate-600">, {when(item.at)}</span>
          {(item.reason_code || item.note) && <p className="break-words text-slate-700">{[item.reason_code && item.reason_code !== "student_asked" && reasonLabel(item.reason_code), item.note].filter(Boolean).join(": ")}</p>}</li>
      ))}
      {waits && <li className="font-semibold text-amber-800">Waiting for {waits}</li>}
    </ol>
  );
}

const titleOf = (row: Request) => {
  const who = row.lead_name || `${row.count} ${row.kind === "counseling" ? "students" : "leads"}`;
  if (row.flow === "person") return `${who}: ${row.from_name} to ${row.to_name}`;
  return `${who}: ${row.source_name || "no branch"} to ${row.destination_name || "another branch"}`;
};

/** One request: what moves, its steps, and the buttons of the person who can act now. */
export function RequestCard({ row, api, done, records }: { row: Request; api: Api; done: (text: string) => void | Promise<unknown>; records?: ReactNode }) {
  const [open, setOpen] = useState<"yes" | "no" | "">("");
  const [why, setWhy] = useState<Why>(NO_WHY);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const yes = open === "yes", list = yes ? YES_REASONS : NO_REASONS, id = encodeURIComponent(row.id);
  const words = row.can === "send_on" ? ["Send on", "Do not send on"] : row.can === "answer" ? ["Take over", "I cannot"] : ["Approve", "Decline"];
  const send = async (path: string, body: unknown, text: string) => {
    setBusy(true); setProblem("");
    try { await api(path, { method: "POST", body }); setOpen(""); await done(text); }
    catch (error) { setProblem(message(error)); }
    finally { setBusy(false); }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const wrong = whyMissing(why, list);
    if (wrong) { setProblem(wrong); return; }
    void send(row.can === "decide" ? `/super/transfer-requests/${id}/decide` : `/transfers/${id}/answer`, { accept: yes, ...why },
      !yes ? "Saved. Nothing moved." : row.can === "send_on" ? `Sent on to ${row.destination_name}.` : row.can === "answer" ? `${row.lead_name} is in your list now.` : "Approved and moved.");
  };
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 text-navy-900 sm:px-6">
      <h3 className="break-words text-[17px] font-bold">{titleOf(row)}</h3>
      {row.flow === "student" && <p className="text-[13px] text-slate-600">Asked by the student in the app</p>}
      {(row.count > 1 || !row.steps?.length) && records}
      {row.steps?.length ? <TransferSteps row={row} /> : <p className="mt-1 text-[15px] text-slate-700">{row.reason}</p>}
      {row.can === "cancel" && <button type="button" className={`${light} mt-3`} disabled={busy} onClick={() => void send(`/transfers/${id}/cancel`, {}, "Taken back.")}>Take back</button>}
      {row.can && row.can !== "cancel" && !open && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={dark} onClick={() => { setWhy(NO_WHY); setOpen("yes"); }}>{words[0]}</button>
          <button type="button" className={light} onClick={() => { setWhy(NO_WHY); setOpen("no"); }}>{words[1]}</button>
        </div>
      )}
      {open && (
        <form onSubmit={submit} className="mt-4 grid gap-4 border-t border-slate-200 pt-4">
          <ReasonFields list={list} value={why} onChange={(next) => { setWhy(next); setProblem(""); }} title={yes ? `${words[0]}: why?` : `${words[1]}: why?`}
            help={row.flow === "student" && !yes ? "The student reads this" : undefined} />
          {problem && <p role="alert" className="text-[15px] font-semibold text-rose-700">{problem}</p>}
          <div className="flex flex-wrap gap-2"><button type="submit" className={dark} disabled={busy || Boolean(whyMissing(why, list))}>{busy ? "Saving…" : words[yes ? 0 : 1]}</button>
            <button type="button" className={light} disabled={busy} onClick={() => { setOpen(""); setProblem(""); }}>Cancel</button></div>
        </form>
      )}
      {problem && !open && <p role="alert" className="mt-2 text-[15px] font-semibold text-rose-700">{problem}</p>}
    </article>
  );
}

/** Branch Head, Admin and Super Admin: what waits, first what the reader can answer, and what was decided last. */
export function Approvals({ api, records, moved, heading = true }: { api: Api; records?: (row: Request) => ReactNode; moved?: () => unknown; heading?: boolean }) {
  const [items, setItems] = useState<Request[] | null>(null);
  const [failed, setFailed] = useState(""), [said, setSaid] = useState("");
  const box = useRef<HTMLElement>(null);
  const load = useCallback(() => api<{ items: Request[] }>("/super/transfer-requests?status=all").then((data) => { setItems(data.items); setFailed(""); }).catch((error) => setFailed(message(error))), [api]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (items && window.location.hash === "#approvals") box.current?.scrollIntoView({ block: "start" }); }, [Boolean(items)]);
  const waiting = (items || []).filter((row) => row.status === "pending" && (row.can || row.flow !== "person")), mine = waiting.filter((row) => row.can), others = waiting.filter((row) => !row.can);
  const talks = (items || []).filter((row) => row.status === "pending" && row.flow === "person" && !row.can);
  const closed = (items || []).filter((row) => row.status !== "pending").slice(0, 10);
  const done = async (text: string) => { setSaid(text); await load(); await moved?.(); };
  const card = (row: Request) => <RequestCard key={row.id} row={row} api={api} done={done} records={records?.(row)} />;
  if (failed && !items) return <p role="alert" className="my-3 text-[15px] text-rose-700">{failed} <button type="button" className="font-semibold underline" onClick={() => void load()}>Try again</button></p>;
  if (!items) return null;
  return (
    <section ref={box} id="approvals" aria-label="Transfers" className="my-4 grid scroll-mt-4 gap-3">
      {heading && (waiting.length > 0 || talks.length > 0 || closed.length > 0) && <h2 className="text-[17px] font-bold">Transfers{mine.length > 0 && <span className="ml-2 rounded-full bg-amber-100 px-3 py-1 text-[13px] text-amber-900">{mine.length} for you</span>}</h2>}
      {said && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2 text-[15px] font-semibold text-emerald-800">{said}</p>}
      {mine.map(card)}
      {!heading && !mine.length && <p className="text-[15px] text-slate-600">Nothing waits for you.</p>}
      {others.length > 0 && <Fold title={`Waiting for another person (${others.length})`}>{others.map(card)}</Fold>}
      {talks.length > 0 && <Fold title={`Between colleagues (${talks.length})`}>{talks.map(card)}</Fold>}
      {closed.length > 0 && <Fold title="Answered last">{closed.map(card)}</Fold>}
    </section>
  );
}
const Fold = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-1"><summary className="min-h-10 cursor-pointer py-2 text-[15px] font-semibold">{title}</summary><div className="grid gap-3 pb-3">{children}</div></details>
);

/** Telecaller and counselor: what a colleague or a student asks of them. Nothing is shown when nothing waits. */
export function TransferInbox({ api, moved }: { api: Api; moved?: () => unknown }) {
  const [waiting, setWaiting] = useState<Request[]>([]), [said, setSaid] = useState("");
  const load = useCallback(() => api<{ waiting: Request[] }>("/transfers").then((data) => setWaiting(data.waiting)).catch(() => undefined), [api]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 60000);
    return () => window.clearInterval(timer);
  }, [load]);
  if (!waiting.length && !said) return null;
  return (
    <section aria-label="Waiting for your answer" className="mb-4 grid gap-3">
      {waiting.length > 0 && <h2 className="text-[17px] font-bold">Waiting for your answer</h2>}
      {said && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-2 text-[15px] font-semibold text-emerald-800">{said}</p>}
      {waiting.map((row) => <RequestCard key={row.id} row={row} api={api} done={async (text) => { setSaid(text); await load(); await moved?.(); }} />)}
    </section>
  );
}

/** On the page of one person: earlier and open requests, and "Give to a colleague" for the one who has the work. */
export function RecordTransfers({ leadId, api, canAsk = false, changed }: { leadId: string; api: Api; canAsk?: boolean; changed?: () => unknown }) {
  const [items, setItems] = useState<Request[] | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string; load: number }[] | null>(null);
  const [kind, setKind] = useState<"telecalling" | "counseling">("telecalling");
  const [to, setTo] = useState(""), [why, setWhy] = useState<Why>(NO_WHY);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [said, setSaid] = useState("");
  const id = useId(), record = encodeURIComponent(leadId);
  const load = useCallback(() => api<{ items: Request[] }>(`/transfers/record/${record}`).then((data) => setItems(data.items)).catch(() => setItems([])), [api, record]);
  useEffect(() => { void load(); }, [load]);
  const open = (items || []).find((row) => row.status === "pending"), old = (items || []).filter((row) => row !== open);
  const start = async () => {
    setProblem(""); setSaid("");
    try { const data = await api<{ kind: typeof kind; people: NonNullable<typeof people> }>(`/transfers/people?lead=${record}`); setKind(data.kind); setPeople(data.people); }
    catch (error) { setProblem(message(error)); }
  };
  const list = reasonsFor(kind);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setProblem("");
    try { await api("/transfers", { method: "POST", body: { leadId, toId: to, ...why } }); setPeople(null); setTo(""); setWhy(NO_WHY); setSaid("Asked. Nothing moves before the answer."); await load(); await changed?.(); }
    catch (error) { setProblem(message(error)); }
    finally { setBusy(false); }
  };
  if (!items || (!canAsk && !items.length)) return null;
  const done = async (text: string) => { setSaid(text); await load(); await changed?.(); };
  return (
    <section aria-label="Transfer" className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 text-[15px] text-navy-900 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[17px] font-bold">Transfer</h2>
        {canAsk && !open && !people && <button type="button" className={light} onClick={() => void start()}>Give to a colleague</button>}</div>
      {said && <p role="status" className="font-semibold text-emerald-700">{said}</p>}
      {open && <RequestCard row={open} api={api} done={done} />}
      {people && (people.length ? (
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <div><label htmlFor={id} className="mb-1 block text-[13px] font-semibold">Who takes over?</label>
            <select id={id} value={to} onChange={(event) => setTo(event.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 sm:min-h-10">
              <option value="">Choose a colleague</option>{people.map((person) => <option key={person.id} value={person.id}>{person.name} ({person.load} {kind === "counseling" ? "students" : "leads"} now)</option>)}
            </select></div>
          <ReasonFields list={list} value={why} onChange={setWhy} help={why.reason_code === "complaint" ? "Only the Branch Head and Super Admin read this note" : undefined} />
          <div className="flex flex-wrap gap-2"><button type="submit" className={dark} disabled={busy || !to || Boolean(whyMissing(why, list))}>{busy ? "Sending…" : "Ask"}</button>
            <button type="button" className={light} disabled={busy} onClick={() => setPeople(null)}>Cancel</button></div>
        </form>
      ) : <p className="text-slate-600">No other person does this work in your branch. Ask your Branch Head.</p>)}
      {problem && <p role="alert" className="font-semibold text-rose-700">{problem}</p>}
      {!open && !people && !old.length && <p className="text-slate-600">You do not need to keep this one alone. Ask a colleague of your branch to take over.</p>}
      {old.length > 0 && <Fold title={`Earlier (${old.length})`}>{old.map((row) => <RequestCard key={row.id} row={row} api={api} done={done} />)}</Fold>}
    </section>
  );
}
