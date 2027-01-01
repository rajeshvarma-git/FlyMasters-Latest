import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@admin/lib/api";

type Person = { id: string; name: string; since: string; link: string };
type Item = { level: "now" | "today" | "week"; key: string; title: string; count: number; since: string; link: string; action: string; people: Person[] };
const LEVELS = [["now", "Do now", "border-rose-600"], ["today", "Today", "border-amber-500"], ["week", "This week", "border-sky-600"]] as const;

/** "40 minutes", "5 hours", "3 days". A date that is still to come says so. */
function waiting(since: string) {
  const minutes = Math.round((Date.now() - new Date(since).getTime()) / 60000);
  const size = Math.abs(minutes);
  const text = size < 60 ? `${Math.max(1, size)} min` : size < 2880 ? `${Math.round(size / 60)} hours` : `${Math.round(size / 1440)} days`;
  return minutes < 0 ? `in ${text}` : text;
}

/** The first thing on the Dashboard: what is late or waiting, worst first. A row goes away when the work is done. */
export default function UrgentWork() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => void api<{ items: Item[] }>("/dashboard/urgent").then((r) => { setItems(r.items); setFailed(false); }).catch(() => setFailed(true));
    load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 60000);
    return () => window.clearInterval(timer);
  }, []);
  if (failed && !items) return <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">The list of urgent work could not be loaded. It tries again in a minute.</p>;
  if (!items) return <p role="status" className="mb-5 text-sm text-slate-600">Looking for urgent work…</p>;
  if (!items.length) return <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><strong>Nothing is late.</strong> Nobody waits for you.</p>;
  return (
    <section aria-label="Urgent work" className="mb-6 grid gap-5">
      {LEVELS.map(([level, name, edge]) => {
        const rows = items.filter((item) => item.level === level);
        return rows.length > 0 && (
          <div key={level}>
            <h2 className="mb-2 text-lg font-bold">{name} <span className="text-base font-medium text-slate-600">{rows.reduce((sum, item) => sum + item.count, 0)}</span></h2>
            <ul className={`divide-y divide-slate-200 overflow-hidden rounded-xl border border-l-4 border-slate-200 bg-white ${edge}`}>
              {rows.map((item) => (
                <li key={item.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3">
                  <p className="font-semibold">{item.title}{item.count > 1 && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-sm tabular-nums">{item.count}</span>}</p>
                  <Link to={item.count === 1 && item.people[0] ? item.people[0].link : item.link} className="row-span-2 inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50" aria-label={`${item.action}: ${item.title}`}>{item.action}</Link>
                  <p className="min-w-0 text-sm text-slate-600">
                    {item.people.slice(0, 3).map((person, index) => (
                      <span key={person.id}>{index > 0 && ", "}<Link to={person.link} className="font-medium text-sky-800 underline-offset-2 hover:underline">{person.name}</Link> ({waiting(person.since)})</span>
                    ))}
                    {item.count > 3 && item.people.length > 0 && ` and ${item.count - Math.min(3, item.people.length)} more`}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
