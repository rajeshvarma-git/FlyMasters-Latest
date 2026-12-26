import { FormEvent, useState } from "react";
import { api } from "@admin/lib/api";
import { refreshStore } from "@admin/lib/store";
import { Button } from "@admin/components/ui/Button";
import { Input } from "@admin/components/ui/Field";

type Contact = { id: string; first_name?: string; last_name?: string; phone?: string };

/** Corrects the name or phone of a lead or student. Not shown once they have a login: they change it themselves. */
export default function LeadContactEdit({ lead, hasLogin }: { lead: Contact; hasLogin: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  if (hasLogin) return null;

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const body: Record<string, string> = {};
    for (const key of ["first_name", "last_name", "phone"] as const) {
      const value = String(data.get(key) || "").trim();
      if (value !== (lead[key] || "")) body[key] = value;
    }
    if (!Object.keys(body).length) return setOpen(false);
    setBusy(true);
    setError("");
    try {
      await api(`/leads/${encodeURIComponent(lead.id)}/contact`, { method: "PATCH", body });
      await refreshStore().catch(() => undefined);
      setOpen(false);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the details.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) return (
    <div className="mt-1 flex items-center gap-3 text-sm">
      <button type="button" className="font-semibold text-sky-700 underline" onClick={() => { setOpen(true); setSaved(false); }}>Edit name or phone</button>
      {saved && <span role="status" className="text-emerald-700">Saved.</span>}
    </div>
  );
  return (
    <form className="mt-2 max-w-xl space-y-2 rounded-xl border bg-slate-50 p-3" autoComplete="off" onSubmit={(e) => void save(e)}>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block text-sm">First name<Input name="first_name" required maxLength={80} defaultValue={lead.first_name || ""} /></label>
        <label className="block text-sm">Last name<Input name="last_name" maxLength={80} defaultValue={lead.last_name || ""} /></label>
        <label className="block text-sm">Phone<Input name="phone" type="tel" defaultValue={lead.phone || ""} placeholder="+91 98765 43210" /></label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
        <Button size="sm" type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
