import { useEffect, useState } from "react";
import { api } from "@admin/lib/api";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";

type State = { on: boolean; expires_at: string | null; key?: string };

/** Super Admin: a link that opens the demo without a password, for a few days. */
export function DemoAccess() {
  const [state, setState] = useState<State | null>(null);
  const [days, setDays] = useState("7"), [busy, setBusy] = useState(false), [said, setSaid] = useState("");
  useEffect(() => { void api<State>("/super/demo").then(setState).catch((error) => setSaid(error.message)); }, []);
  const save = async (body: object) => {
    setBusy(true); setSaid("");
    try { setState(await api<State>("/super/demo", { method: "POST", body })); }
    catch (error) { setSaid(error instanceof Error ? error.message : "The demo could not be changed."); }
    finally { setBusy(false); }
  };
  const link = state?.key ? `${window.location.origin}/demo#${state.key}` : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setSaid("Copied."); }
    catch { (document.getElementById("demo-link") as HTMLInputElement | null)?.select(); setSaid("Press Ctrl and C to copy."); }
  };
  if (!state) return said ? <Card className="p-5"><p role="alert">{said}</p></Card> : null;
  return (
    <Card className="p-5 text-[15px]">
      <h2 className="text-[17px] font-bold text-navy-900">Demo without a password</h2>
      <p className="mt-1 max-w-3xl text-slate-600">One link for client reviews and testing. It opens the real screens as a student, telecaller, counselor or Branch Head, in a separate QA Demo branch with made-up people. It cannot see real people, send messages or change settings. Anybody who has the link can use it.</p>
      <p className={`mt-2 font-semibold ${state.on ? "text-emerald-700" : "text-slate-600"}`}>{state.on && state.expires_at ? `On until ${new Date(state.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}` : "Off"}</p>
      {link && <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-72 text-[13px] font-semibold" htmlFor="demo-link">Your link. It is shown only now, so copy it
          <input id="demo-link" readOnly value={link} onFocus={(event) => event.target.select()} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-[15px] font-normal sm:min-h-10" /></label>
        <Button type="button" onClick={() => void copy()}>Copy link</Button>
      </div>}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-[13px] font-semibold">Works for<select value={days} onChange={(event) => setDays(event.target.value)} className="mt-1 block min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-[15px] font-normal sm:min-h-10">
          {["1", "3", "7", "14", "30"].map((value) => <option key={value} value={value}>{value === "1" ? "1 day" : `${value} days`}</option>)}</select></label>
        <Button type="button" variant={state.on ? "secondary" : "primary"} disabled={busy} onClick={() => void save({ on: true, days: Number(days) })}>{busy ? "Please wait…" : state.on ? "New link, start again" : "Make the demo link"}</Button>
        {state.on && <Button type="button" variant="secondary" disabled={busy} onClick={() => void save({ on: false })}>Close the demo</Button>}
      </div>
      {state.on && <p className="mt-2 text-[13px] text-slate-600">A new link stops the old one and starts the made-up people again. While the demo is on, they are also counted in your own lists and totals. Closing it removes them.</p>}
      {said && <p role="status" className="mt-2 font-semibold">{said}</p>}
    </Card>
  );
}
