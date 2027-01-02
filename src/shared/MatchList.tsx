import { useCallback, useEffect, useState } from "react";

export type Match = { id: string; university_id: string; university: string; city: string | null; country: string; course: string; group: "top" | "medium" | "low" | "later"; points: number;
  yes: string[]; no: string[]; ask: string[]; check: string[]; budget: "yes" | "no" | "unknown"; scholarship: boolean; partner?: boolean; rank?: number | null; courses: number;
  facts: { id: string; name: string; level?: string; duration?: string; fee_text?: string; ielts?: string; intakes?: string[]; scholarship?: boolean } };
export type Matches = { ask: string[]; missing: string[]; counts: Record<Match["group"], number> } & Record<Match["group"], Match[]>;
type Api = <T>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;
type Props = { leadId: string; api: Api; person?: { id: string; email?: string; has: { university_name: string; course_name?: string }[] }; sent?: () => unknown };

const ASK: Record<string, string> = { country: "the country", level: "the next study", subject: "the subject", marks: "marks", test: "English score", intake: "start month", budget: "budget" };
/** The reasons are written for the student. Staff read the same facts about the student. */
const forStaff = (text: string) => text.replace(/^We are checking /, "").replace(/^You need /, "Needs ").replace(", you have ", ", has ").replace(/You have /, "Has ").replace("Your backlogs are", "Backlogs are").replace(". Add your answer", "").replace(/Add your /, "Ask for the ");
const key = (university: string, course = "") => `${university}|${course}`.trim().toLowerCase();

/** The student's own list, for the staff. With `person` the counselor can send the chosen courses. */
export function MatchList(props: Props) { return <Panel key={props.leadId} {...props} />; }

function Panel({ leadId, api, person, sent }: Props) {
  const [data, setData] = useState<Matches | null>(null);
  const [problem, setProblem] = useState(""), [said, setSaid] = useState("");
  const [off, setOff] = useState<string[]>([]), [more, setMore] = useState(false), [busy, setBusy] = useState(false);
  const load = useCallback(() => { setProblem(""); api<Matches>(`/case/lead/${encodeURIComponent(leadId)}/matches`).then(setData).catch((error) => setProblem(error.message || "The list could not be loaded.")); }, [api, leadId]);
  useEffect(load, [load]);
  // Somebody who only reads sees three. The counselor, who sends them, sees ten.
  const first = (data ? (data.top.length ? data.top : data.medium) : []).slice(0, person ? 10 : 3);
  const there = new Set((person?.has || []).map((row) => key(row.university_name, row.course_name)));
  const chosen = first.filter((row) => !off.includes(row.id) && !there.has(key(row.university, row.course)));
  const send = async () => {
    setBusy(true); setSaid(""); setProblem("");
    let done = 0;
    try {
      for (const [at, row] of chosen.entries()) {
        try {
          await api("/shortlists", { method: "POST", body: { student_id: person!.id, student_email: person!.email || "", university_name: row.university, course_name: row.course, university_id: row.id,
            location: [row.city, row.country].filter(Boolean).join(", "), counselor_notes: "", quiet: at < chosen.length - 1, sent: chosen.length } });
          done += 1;
        } catch (error) { if (!/already on/.test(error instanceof Error ? error.message : "")) throw error; }
      }
      setSaid(`${done} sent. The student sees them in My list.`);
    } catch (error) { setProblem(`${done} sent, then it stopped. ${error instanceof Error ? error.message : "Please try again."}`); }
    finally { setBusy(false); await sent?.(); }
  };
  const line = (row: Match) => (
    <li key={row.id} className="flex items-start gap-3 py-3">
      {person && first.includes(row) && (there.has(key(row.university, row.course)) ? <span className="mt-0.5 w-11 shrink-0 text-[13px] font-semibold text-emerald-700">Sent</span>
        : <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" aria-label={`Send ${row.course} at ${row.university}`} checked={!off.includes(row.id)} onChange={() => setOff((list) => (list.includes(row.id) ? list.filter((id) => id !== row.id) : [...list, row.id]))} />)}
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold">{row.course}</p>
        <p className="break-words text-slate-600">{[row.university, row.city, row.country].filter(Boolean).join(", ")}{row.partner && <span className="ml-2 inline-block rounded-full bg-violet-100 px-2 text-[13px] font-semibold text-violet-800">Partner</span>}</p>
        {row.yes.length > 0 && <p className="text-[13px] text-emerald-700">{row.yes.map(forStaff).join(". ")}.</p>}
        {row.no.length > 0 && <p className="text-[13px] font-semibold text-orange-700">{row.no.map(forStaff).join(". ")}.</p>}
        {row.ask.length + row.check.length > 0 && <p className="text-[13px] text-slate-600">{[row.ask.length ? `Ask the student: ${row.ask.map(forStaff).join(". ")}` : "", row.check.length ? `Check: ${row.check.map(forStaff).join(", ")}` : ""].filter(Boolean).join(". ")}.</p>}
        {(row.facts.fee_text || row.scholarship) && <p className="text-[13px] text-slate-600">{[row.facts.fee_text && `Fee ${row.facts.fee_text.replace(/^['"]|['"]$/g, "")}${row.budget === "no" ? ", above the budget" : ""}`, row.scholarship && "scholarship possible"].filter(Boolean).join(", ")}</p>}
      </div>
    </li>
  );
  return (
    <section aria-label="Best universities" className="my-4 rounded-xl border border-slate-200 bg-white p-4 text-[15px]">
      <h2 className="text-[17px] font-bold">Best universities for this student</h2>
      {!data && !problem && <p role="status" className="mt-1 text-slate-600">Loading…</p>}
      {problem && <p role="alert" className="mt-2 font-semibold text-rose-700">{problem} {!data && <button type="button" className="underline" onClick={load}>Try again</button>}</p>}
      {data && data.ask.length > 0 && <p className="mt-1 text-slate-600">Ask for {data.ask.map((name) => ASK[name]).join(", ")} first. Then the list comes by itself.</p>}
      {data && !data.ask.length && <>
        <p className="mt-1 text-slate-600">{data.top.length ? `${data.top.length} where every condition is met. The student sees the same list.` : data.medium.length ? "No course is fully checked yet. These look good, and something is still not known." : "Nothing fits yet. Try another country or subject with the student."}</p>
        {data.missing.length > 0 && <p className="mt-1 font-semibold text-orange-700">Still needed from the student: {data.missing.map((name) => ASK[name]).join(", ")}.</p>}
        <ul className="mt-1 divide-y divide-slate-200">{first.map(line)}</ul>
        {person && first.length > 0 && <button type="button" disabled={busy || !chosen.length} onClick={() => void send()} className="mt-2 min-h-11 rounded-lg bg-navy-900 px-4 font-semibold text-white disabled:opacity-50 sm:min-h-10">{busy ? "Sending…" : !chosen.length ? "All sent" : chosen.length === 1 ? "Send 1 course" : `Send ${chosen.length} courses`}</button>}
        {said && <p role="status" className="mt-2 font-semibold text-emerald-700">{said}</p>}
        {(data.low.length > 0 || data.top.length > first.length || data.medium.some((row) => !first.includes(row))) && <button type="button" className="mt-3 block min-h-11 text-left font-semibold text-sky-800 underline sm:min-h-10" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Show less" : "Show more"}</button>}
        {more && <>{data.top.length > first.length && <ul className="divide-y divide-slate-200">{data.top.slice(first.length).map(line)}</ul>}<h3 className="mt-3 font-bold">Looks good, something to check ({data.counts.medium})</h3><ul className="divide-y divide-slate-200">{data.medium.filter((row) => !first.includes(row)).slice(0, 15).map(line)}</ul>
          {data.low.length > 0 && <><h3 className="mt-3 font-bold">Not yet, one thing missing ({data.counts.low})</h3><ul className="divide-y divide-slate-200">{data.low.slice(0, 15).map(line)}</ul></>}</>}
      </>}
    </section>
  );
}
