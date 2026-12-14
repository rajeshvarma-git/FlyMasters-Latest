import { callOutcomes } from "./callOutcomes.mjs";

export interface CallingEvent {
  id: string;
  at: string;
  label: string;
  kind: string;
  outcome?: string;
  note?: string;
  receiver?: string;
  reason?: string;
}

export function CallingHistory({ events = [] }: { events?: CallingEvent[] }) {
  if (!events.length) return null;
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
          </li>
        ))}
      </ol>
    </details>
  );
}
