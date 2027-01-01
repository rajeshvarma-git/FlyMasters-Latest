import { FormEvent, useEffect, useState } from "react";

/**
 * A staff member's own details. Used by the telecaller (everything) and the counselor (phone only, their
 * other fields have their own form). Email, role and branch are shown but stay with the managers.
 */
type Api = <T>(path: string, options?: { method?: string; body?: unknown }) => Promise<T>;
type Person = { firstName?: string; lastName?: string; email?: string; phone?: string };
const LANGUAGES = ["Telugu", "English", "Hindi", "Tamil", "Kannada", "Urdu", "Malayalam", "Marathi"];
const field = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-sky-500 read-only:bg-slate-50";
const button = "min-h-11 rounded-xl bg-navy-900 px-5 text-sm font-semibold text-white disabled:opacity-50";

export function OwnDetails({ api, user, role, onSaved }: { api: Api; user: Person; role: string; onSaved: (next: Person) => void }) {
  const [first, setFirst] = useState(user.firstName || "");
  const [last, setLast] = useState(user.lastName || "");
  const [bio, setBio] = useState("");
  const [languages, setLanguages] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api<{ bio: string; languages: string[] }>("/me/staff-profile").then((data) => { setBio(data.bio); setLanguages(data.languages); setReady(true); })
      .catch((error) => setMessage({ ok: false, text: error instanceof Error ? error.message : "Your details could not be loaded." }));
  }, []);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage(null);
    try {
      await api("/me/staff-profile", { method: "PUT", body: { firstName: first.trim(), lastName: last.trim(), bio: bio.trim(), languages } });
      onSaved({ firstName: first.trim(), lastName: last.trim() });
      setMessage({ ok: true, text: "Saved." });
    } catch (error) { setMessage({ ok: false, text: error instanceof Error ? error.message : "Not saved. Try again." }); } finally { setBusy(false); }
  };
  const all = [...new Set([...LANGUAGES, ...languages])];
  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">First name<input className={field} required maxLength={80} autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        <label className="text-sm font-semibold">Last name<input className={field} maxLength={80} autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} /></label>
      </div>
      <fieldset><legend className="text-sm font-semibold">Languages I speak</legend>
        <div className="mt-2 flex flex-wrap gap-2">{all.map((name) => {
          const on = languages.includes(name);
          return <button key={name} type="button" aria-pressed={on} onClick={() => setLanguages(on ? languages.filter((x) => x !== name) : [...languages, name])}
            className={`min-h-10 rounded-full border px-4 text-sm font-medium ${on ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300"}`}>{name}</button>;
        })}</div></fieldset>
      <label className="block text-sm font-semibold">About me<textarea className={field} rows={3} maxLength={1000} value={bio} onChange={(e) => setBio(e.target.value)} /></label>
      <p className="text-sm text-slate-600">Email: {user.email || "Not added"}. Role: {role}. Your manager changes these and your branch.</p>
      {message && <p role={message.ok ? "status" : "alert"} className={`text-sm font-semibold ${message.ok ? "text-emerald-700" : "text-rose-700"}`}>{message.text}</p>}
      <button className={button} disabled={busy || !ready}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}

export function OwnPhone({ api, phone, onSaved }: { api: Api; phone?: string; onSaved: (phone: string) => void }) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault(); event.stopPropagation();
    setBusy(true); setMessage(null);
    try {
      await api("/me/staff-profile", { method: "PUT", body: { phone: number.trim(), password } });
      onSaved(number.trim());
      setOpen(false); setNumber("");
      setMessage({ ok: true, text: "Phone number changed." });
    } catch (error) { setMessage({ ok: false, text: error instanceof Error ? error.message : "Not saved. Try again." }); } finally { setPassword(""); setBusy(false); }
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><span className="block font-semibold">Phone</span>{phone || "Not added"}</p>
        {!open && <button type="button" className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold" onClick={() => { setOpen(true); setMessage(null); }}>Change</button>}
      </div>
      {open && (
        <form onSubmit={save} className="mt-3 space-y-3">
          <label className="block text-sm font-semibold">New phone number<input className={field} type="tel" autoComplete="tel" required value={number} onChange={(e) => setNumber(e.target.value)} placeholder="10 digits" /></label>
          <label className="block text-sm font-semibold">Your password<input className={field} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <p className="text-sm text-slate-600">Sign-in codes go to this number, so check it well.</p>
          <div className="flex gap-2"><button className={button} disabled={busy}>{busy ? "Saving…" : "Change number"}</button>
            <button type="button" className="min-h-11 px-4 text-sm font-semibold" onClick={() => { setOpen(false); setPassword(""); setMessage(null); }}>Cancel</button></div>
        </form>
      )}
      {message && <p role={message.ok ? "status" : "alert"} className={`mt-2 text-sm font-semibold ${message.ok ? "text-emerald-700" : "text-rose-700"}`}>{message.text}</p>}
    </div>
  );
}
