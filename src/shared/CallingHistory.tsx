import { LeadTimeline } from "./LeadTimeline";
import { callOutcomes } from "./callOutcomes.mjs";

export interface CallingEvent {
  id: string;
  at: string;
  label: string;
  leadId?: string;
  kind: string;
  outcome?: string;
  note?: string;
  receiver?: string;
  reason?: string;
}

export function CallingHistory({ events = [] }: { events?: CallingEvent[] }) {
  if (!events.length) return null;
  const newest=new Map<string,string>();
  for(const event of events) if(event.leadId&&!newest.has(event.leadId))newest.set(event.leadId,event.id);
  return (
    <details className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-semibold">My calling history ({events.length})</summary>
      <p className="my-2 text-xs text-slate-500">Your recorded calls and handoffs. Read only.</p>
      <ol className="max-h-72 divide-y overflow-auto">
        {events.map(event => (
          <li key={event.id} className="py-3 text-sm">
            <p className="font-medium">{event.label} · {callOutcomes.find(([key]) => key === event.outcome)?.[1] || event.kind}</p>
            <p className="break-words">{[event.note, event.receiver, event.reason].filter(Boolean).join(" · ")}</p>
            <time className="text-xs text-slate-500" dateTime={event.at}>{new Date(event.at).toLocaleString("en-IN")}</time>
            {event.leadId&&newest.get(event.leadId)===event.id&&<LeadTimeline leadId={event.leadId}/>}
          </li>
        ))}
      </ol>
    </details>
  );
}
