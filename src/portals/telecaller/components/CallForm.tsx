import { useState } from "react";
import { callOutcomes } from "@shared/callOutcomes.mjs";
import { CLOSING, NEXT_DAYS, indiaDay, indiaTime } from "@shared/callRules.mjs";
import { api } from "@telecaller/lib/api";
import { refreshStore } from "@telecaller/lib/store";
import { toast } from "@telecaller/lib/toast";
import { clock, cn, dayInLine, displayName } from "@telecaller/lib/utils";
import type { Lead } from "@telecaller/lib/types";

const DAYS: [number, string][] = [[0, "Today"], [1, "Tomorrow"], [3, "In 3 days"], [7, "Next week"]];
const TIMES = ["11:00", "13:30", "16:00", "18:30"];
const INTEREST = [["hot", "Hot"], ["warm", "Warm"], ["cold", "Cold"]];

/** A busy phone: try again in about an hour, or tomorrow when the working day is over. */
function soon() {
  const hour = Number(indiaTime().slice(0, 2)) + 1;
  if (hour >= 19) return { date: indiaDay(new Date(), 1), time: "" };
  return { date: indiaDay(), time: `${String(Math.max(10, hour)).padStart(2, "0")}:00` };
}

export async function takeCallBack(id: string) {
  try {
    await api(`/telecaller/leads/${id}/contact/undo`, { method: "POST" });
    await refreshStore();
    toast("The call is taken back.");
  } catch (error) {
    toast(error instanceof Error ? error.message : "The call could not be taken back.");
  }
}

const chip = (on: boolean) => cn(
  "min-h-11 rounded-full border px-4 text-sm font-semibold transition sm:min-h-10",
  on ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-navy-900",
);

/** The one small form for a call result. The list and the lead page both use it. */
export function CallForm({ lead, save = "Save call", onSaved }: { lead: Lead; save?: string; onSaved?: () => void }) {
  const [outcome, setOutcome] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [interest, setInterest] = useState(lead.lead_status || "warm");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const closing = CLOSING.includes(outcome);
  const name = displayName(lead.first_name, lead.last_name, "This person");

  const send = async (result: string, next: { date: string; time: string }) => {
    setBusy(true);
    setProblem("");
    try {
      await api(`/telecaller/leads/${lead.id}/contact`, {
        method: "POST",
        body: {
          outcome: result, note: note.trim(), lead_status: result === "connected" ? interest : undefined,
          next_follow_up_date: next.date || null, next_follow_up_time: next.time || null,
        },
      });
      const label = callOutcomes.find(([key]) => key === result)?.[1] || "";
      toast(`${name}: ${label}. ${CLOSING.includes(result) ? "Closed." : `Next call ${dayInLine(next.date)}${next.time ? `, ${clock(next.time)}` : ""}.`}`,
        () => takeCallBack(lead.id));
      onSaved?.();
      await refreshStore();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The call could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const choose = (value: string) => {
    setProblem("");
    // These two need no answer from the telecaller, so one tap saves them.
    if (value === "no_answer") return void send(value, { date: indiaDay(new Date(), NEXT_DAYS.no_answer), time: "" });
    if (value === "busy") return void send(value, soon());
    setOutcome(value);
    setTime("");
    setDate(CLOSING.includes(value) ? "" : indiaDay(new Date(), NEXT_DAYS[value] ?? 1));
    return undefined;
  };
  const submit = () => {
    if (outcome === "other" && !note.trim()) return setProblem("Write what happened.");
    if (!closing && !date) return setProblem("Choose the next call date.");
    if (date && date < indiaDay()) return setProblem("Choose today or a later date.");
    if (outcome === "callback" && !time) return setProblem("Choose what time to call back.");
    return void send(outcome, { date, time });
  };

  return (
    <form className="grid gap-4" onClick={() => problem && setProblem("")} onSubmit={(event) => { event.preventDefault(); if (outcome && !busy) submit(); }}>
      <div role="group" aria-label="What happened on the call" className="flex flex-wrap gap-2">
        {callOutcomes.map(([value, label]) => (
          <button key={value} type="button" disabled={busy} aria-pressed={outcome === value} className={chip(outcome === value)} onClick={() => choose(value)}>{label}</button>
        ))}
      </div>
      {outcome === "connected" && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Interest</legend>
          <div className="flex flex-wrap gap-2">{INTEREST.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={interest === value} className={chip(interest === value)} onClick={() => setInterest(value)}>{label}</button>
          ))}</div>
        </fieldset>
      )}
      {outcome && !closing && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Next call</legend>
          <div className="flex flex-wrap gap-2">
            {DAYS.map(([days, label]) => {
              const value = indiaDay(new Date(), days);
              return <button key={days} type="button" aria-pressed={date === value} className={chip(date === value)} onClick={() => setDate(value)}>{label}</button>;
            })}
            <input type="date" aria-label="Another date" min={indiaDay()} value={date} onChange={(event) => setDate(event.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm sm:min-h-10" />
          </div>
        </fieldset>
      )}
      {outcome === "callback" && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">What time?</legend>
          <div className="flex flex-wrap gap-2">
            {TIMES.map((value) => <button key={value} type="button" aria-pressed={time === value} className={chip(time === value)} onClick={() => setTime(value)}>{clock(value)}</button>)}
            <input type="time" aria-label="Another time" value={time} onChange={(event) => setTime(event.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm sm:min-h-10" />
          </div>
        </fieldset>
      )}
      {closing && <p className="text-sm">No more calls. {name} moves to Closed. The history stays.</p>}
      {outcome && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-56 text-sm font-semibold">{outcome === "other" ? "What happened?" : "Note, if needed"}
            <input value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)}
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 font-normal" />
          </label>
          <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-navy-900 px-5 text-sm font-bold text-white hover:bg-navy-800 disabled:opacity-50">
            {busy ? "Saving…" : save}
          </button>
        </div>
      )}
      {problem && <p role="alert" className="text-sm font-semibold text-rose-700">{problem}</p>}
    </form>
  );
}
