import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, CalendarDays, FileText, GraduationCap, MessageCircle, Phone, StickyNote, UserCheck, UserRound } from "lucide-react";
import { displayEvents } from "@shared/LeadTimeline";
import { describeEvent, displayKind, displayRole } from "@shared/timelineWords";
import { indiaDay } from "@shared/callRules.mjs";
import { api } from "@telecaller/lib/api";
import { refreshStore } from "@telecaller/lib/store";
import { toast } from "@telecaller/lib/toast";
import { clock, cn, niceDay } from "@telecaller/lib/utils";
import { Button } from "@telecaller/components/ui/Button";
import { Card } from "@telecaller/components/ui/Card";

type Event = { id: string; source_key?: string | null; kind: string; actor_name: string; actor_role: string; occurred_at: string; detail: Record<string, string> };
type Chat = { id: string; sender_role: string; created_at: string; message: string };
type Item = { id: string; kind: string; at: string; title: string; text: string; who: string; student: boolean };
const TABS = [["all", "All"], ["call", "Calls"], ["message", "Messages"], ["document", "Documents"], ["note", "Notes"]] as const;
const ICON: Record<string, typeof Phone> = { call: Phone, message: MessageCircle, document: FileText, note: StickyNote, "follow-up": CalendarDays, university: GraduationCap, conversion: UserCheck, details: UserRound };
const TINT: Record<string, string> = { call: "bg-sky-100 text-sky-800", message: "bg-emerald-100 text-emerald-800", note: "bg-amber-100 text-amber-900", document: "bg-violet-100 text-violet-800" };
const FIRST = 8;
const day = (at: string) => indiaDay(new Date(at));
const time = (at: string) => clock(new Date(new Date(at).getTime() + 330 * 60000).toISOString().slice(11, 16));
const box = "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100";

/** Calls, messages, documents, notes and changes of one lead, newest first, with a filter for every kind. */
export function LeadActivity({ leadId, name, stamp, canMessage, view, setView, draft, setDraft }: {
  leadId: string; name: string; stamp: string; canMessage: boolean; view: string; setView: (view: string) => void; draft: string; setDraft: (text: string) => void;
}) {
  const [data, setData] = useState<{ events: Event[]; chat: Chat[] } | null>(null);
  const [failed, setFailed] = useState("");
  const [older, setOlder] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api<{ events: Event[]; chat: Chat[] }>(`/lead-activity/${encodeURIComponent(leadId)}`)
    .then((result) => { setData(result); setFailed(""); })
    .catch((error) => setFailed(error instanceof Error ? error.message : "The history could not be loaded.")), [leadId]);
  useEffect(() => { void load(); }, [load, stamp]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => window.clearInterval(timer);
  }, [load]);
  // Opening the messages marks them as read, the same as in Student Chat.
  useEffect(() => {
    if (view !== "message" || !canMessage) return;
    void api(`/case/lead/${encodeURIComponent(leadId)}`).then(() => refreshStore()).catch(() => undefined);
  }, [view, leadId, canMessage]);

  const items = useMemo<Item[]>(() => {
    if (!data) return [];
    const events = displayEvents(data.events).filter((event) => event.kind !== "message").map((event) => ({
      id: event.id, kind: event.kind, at: event.occurred_at, title: displayKind(event.kind), text: describeEvent(event.detail).replace(/\b\d{4}-\d{2}-\d{2}\b/g, (date) => niceDay(date)),
      who: event.actor_role === "student" ? name : (/^unknown/i.test(event.actor_name || "") ? "" : event.actor_name) || displayRole(event.actor_role || "") || "Fly Masters", student: event.actor_role === "student",
    }));
    const chat = data.chat.map((row) => ({ id: `m:${row.id}`, kind: "message", at: row.created_at, title: "Message", text: row.message,
      who: row.sender_role === "student" ? name : displayRole(row.sender_role) || "Fly Masters", student: row.sender_role === "student" }));
    return [...events, ...chat].sort((a, b) => b.at.localeCompare(a.at));
  }, [data, name]);
  const kinds = [...new Set(items.map((item) => item.kind))].sort((a, b) => displayKind(a).localeCompare(displayKind(b)));
  const match = (key: string) => (item: Item) => key === "all" || (key === "student" ? item.student : item.kind === key);
  const shown = items.filter(match(view));
  const page = older ? shown : shown.slice(0, FIRST);
  const count = (key: string) => items.filter(match(key)).length;

  const saveNote = async (event: FormEvent) => {
    event.preventDefault();
    if (!note.trim() || busy) return;
    setBusy(true);
    try { await api(`/telecaller/leads/${leadId}/note`, { method: "POST", body: { text: note } }); setNote(""); toast("Note added."); await Promise.all([load(), refreshStore()]); }
    catch (error) { toast(error instanceof Error ? error.message : "The note could not be saved."); }
    finally { setBusy(false); }
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    try {
      await api(`/case/lead/${encodeURIComponent(leadId)}/messages`, { method: "POST", body: { message: draft.trim(), client_message_id: crypto.randomUUID() } });
      setDraft(""); toast("Message sent."); await Promise.all([load(), refreshStore()]);
    } catch (error) { toast(error instanceof Error ? error.message : "The message could not be sent."); }
    finally { setBusy(false); }
  };

  return (
    <Card className="px-4 pb-5 pt-1 sm:px-6">
      <div role="tablist" aria-label="Activity" className="flex overflow-x-auto border-b border-slate-200">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => { setView(key); setOlder(false); }}
            className={cn("min-h-11 shrink-0 whitespace-nowrap border-b-[3px] px-3 text-[15px] font-semibold", view === key ? "border-navy-900 text-navy-900" : "border-transparent text-slate-600 hover:text-navy-900")}>
            {label} <span className="ml-1 font-normal tabular-nums">{count(key)}</span>
          </button>
        ))}
      </div>
      <select aria-label="Event type" value={view} onChange={(event) => { setView(event.target.value); setOlder(false); }}
        className="mt-3 min-h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-[15px] sm:min-h-10">
        <option value="all">All events ({items.length})</option>
        <option value="student" disabled={!count("student")}>Only what {name} did ({count("student")})</option>
        {kinds.map((kind) => <option key={kind} value={kind}>{displayKind(kind)} ({count(kind)})</option>)}
        {!["all", "student", ...kinds].includes(view) && <option value={view}>{displayKind(view)} (0)</option>}
      </select>

      {(view === "all" || view === "note") && (
        <form onSubmit={(event) => void saveNote(event)} className="mt-3 flex items-end gap-2">
          <textarea aria-label="Note for staff" rows={1} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a note. Only staff see it" className={box} />
          <Button type="submit" variant="secondary" disabled={busy || !note.trim()}>Add note</Button>
        </form>
      )}
      {failed && !data ? <p role="alert" className="py-6 text-[15px] text-rose-700">{failed} <button type="button" className="font-semibold underline" onClick={() => void load()}>Try again</button></p>
        : !data ? <p role="status" className="py-6 text-[15px] text-slate-600">Loading…</p>
          : view === "message" ? (
            <>
              <ol className="grid max-h-[28rem] gap-2 overflow-y-auto py-4">
                {shown.slice().reverse().map((item) => (
                  <li key={item.id} className={cn("max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-[15px]", item.student ? "justify-self-start bg-slate-100" : "justify-self-end bg-emerald-50")}>
                    {item.text}<span className="block text-[13px] text-slate-600">{item.who}, {niceDay(day(item.at))} {time(item.at)}</span>
                  </li>
                ))}
                {!shown.length && <li className="text-[15px] text-slate-600">No messages yet.</li>}
              </ol>
              {canMessage ? (
                <>
                  <form onSubmit={(event) => void send(event)} className="flex items-end gap-2">
                    <textarea id="lead-message" aria-label={`Message to ${name}`} rows={draft.length > 90 ? 5 : 2} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={`Message to ${name}`} className={box} />
                    <Button type="submit" disabled={busy || !draft.trim()}>{busy ? "Sending…" : "Send"}</Button>
                  </form>
                  <p className="mt-2 text-[13px] text-slate-600">{name} gets it in the app, and on WhatsApp when the number is connected. <Link className="font-semibold text-sky-700 underline" to={`/chat?lead=${leadId}`}>Open in Student Chat</Link></p>
                </>
              ) : <p className="text-[15px] text-slate-600">{name} has no app account and did not write on WhatsApp yet, so a message from here does not arrive. Please call.</p>}
            </>
          ) : (
            <>
              <ol className="mt-1">
                {page.map((item, index) => {
                  const Icon = ICON[item.kind] || ArrowLeftRight;
                  const head = index === 0 || day(page[index - 1].at) !== day(item.at);
                  return (
                    <li key={item.id}>
                      {head && <p className="pb-1 pt-4 text-[13px] font-semibold text-slate-600">{niceDay(day(item.at))}</p>}
                      <div className={cn("grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 py-2.5 sm:grid-cols-[2rem_minmax(0,1fr)_auto]", !head && "border-t border-slate-200")}>
                        <span className={cn("grid h-8 w-8 place-items-center rounded-lg", TINT[item.kind] || "bg-slate-100 text-slate-600")}><Icon className="h-4 w-4" aria-hidden /></span>
                        <div className="min-w-0 text-[15px]"><p className="font-semibold">{item.title}</p>{item.text && <p className={cn("break-words", item.kind === "message" && "line-clamp-3")}>{item.text}</p>}</div>
                        <p className="col-start-2 text-[13px] text-slate-600 sm:col-start-3">{item.who}, {time(item.at)}</p>
                      </div>
                    </li>
                  );
                })}
                {!shown.length && <li className="py-6 text-[15px] text-slate-600">Nothing here yet.</li>}
              </ol>
              {shown.length > page.length && <button type="button" className="min-h-10 text-[15px] font-semibold text-sky-700 hover:underline" onClick={() => setOlder(true)}>Show {shown.length - page.length} older</button>}
            </>
          )}
    </Card>
  );
}
