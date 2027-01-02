import { useEffect, useState } from "react";
import { HOME_FOR_ROLE, setSession, setStoredUser, type PortalRole } from "./lib/session";

const KEY = "fm_demo", STUDENT = "flymasters.student.session.v2";
type Person = { key: string; first: string; says: string; role: string };
const read = () => { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } };
const post = async (path: string, body: unknown) => {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The demo could not be opened. Please try again.");
  return data;
};

/** One secret link, no password. The key stays after the # so that it is never sent in an address. */
export default function DemoEntry() {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [until, setUntil] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => {
    const key = window.location.hash.slice(1) || read();
    if (window.location.hash) window.history.replaceState(null, "", "/demo");
    if (!key) { setProblem("Open the demo with the full link you received."); return; }
    try { sessionStorage.setItem(KEY, key); } catch { /* the link works again when it is opened again */ }
    post("/api/demo/open", { key }).then((data) => { setPeople(data.people); setUntil(data.expires_at); })
      .catch((error) => { try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } setProblem(error.message); });
  }, []);
  const enter = async (person: Person) => {
    setBusy(person.key); setProblem("");
    try {
      const data = await post("/api/demo/enter", { key: read(), person: person.key });
      if (data.role === "student") { localStorage.setItem(STUDENT, JSON.stringify(data.session)); window.location.href = "/student"; return; }
      setSession(data); setStoredUser(data.user);
      window.location.href = HOME_FOR_ROLE[data.role as PortalRole] || "/staff";
    } catch (error) { setProblem(error instanceof Error ? error.message : "Please try again."); setBusy(""); }
  };
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-navy-900">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold">Fly Masters demo</h1>
        <p className="mt-2 text-[15px] text-slate-600">Choose who you want to be. All people here are made up, and nothing you do reaches a real person.</p>
        {problem && <p role="alert" className="mt-6 rounded-lg bg-rose-50 px-4 py-3 text-[15px] font-semibold text-rose-700">{problem}</p>}
        {!people && !problem && <p role="status" className="mt-6 text-[15px] text-slate-600">Opening…</p>}
        {people && <ul className="mt-6 grid gap-3 sm:grid-cols-2">{people.map((person) => (
          <li key={person.key}><button type="button" disabled={Boolean(busy)} onClick={() => void enter(person)}
            className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-navy-900 disabled:opacity-60">
            <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-100 text-[17px] font-bold text-sky-800">{person.first[0]}</span>
            <span className="min-w-0"><span className="block text-[17px] font-bold">{person.says}</span><span className="block text-[13px] text-slate-600">{busy === person.key ? "Opening…" : person.first}</span></span>
          </button></li>
        ))}</ul>}
        {until && <p className="mt-6 text-[13px] text-slate-600">This link works until {new Date(until).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}.</p>}
      </div>
    </main>
  );
}

/** A small tab on the right edge of every demo page, with the way back to the list of people. It moves nothing on the page. */
export function DemoBar() {
  if (!read() || window.location.pathname.startsWith("/demo")) return null;
  return (
    <a href="/demo" aria-label="Demo. Change person" style={{ writingMode: "vertical-rl" }}
      className="fixed right-0 top-1/2 z-[90] flex min-h-36 w-7 -translate-y-1/2 items-center justify-center rounded-l-lg bg-amber-300 text-[13px] font-bold text-amber-950 shadow">Demo: change person</a>
  );
}
