import { FormEvent, useEffect, useState } from "react";
import { normalizePhone } from "@shared/identity.mjs";
import { api } from "@admin/lib/api";
import { refreshStore } from "@admin/lib/store";
import { displayName } from "@admin/lib/utils";
import type { AdminUser, Counselor } from "@admin/lib/types";
import { Button } from "@admin/components/ui/Button";
import { Input, Textarea } from "@admin/components/ui/Field";
import { askConfirm } from "@shared/dialogs";

/** Name, phone and (for a counselor) specializations and bio of one employee. */
export default function StaffProfileForm({ user, counselor, onClose }: {
  user: AdminUser; counselor?: Counselor; onClose: (message?: string) => void;
}) {
  const isCounselor = user.role === "counselor";
  const [firstName, setFirstName] = useState(user.first_name || "");
  const [lastName, setLastName] = useState(user.last_name || "");
  const [phone, setPhone] = useState(user.phone || "");
  const [bio, setBio] = useState(counselor?.bio || "");
  const [countries, setCountries] = useState<string[]>(counselor?.specializations || []);
  const [options, setOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isCounselor) return;
    void api<Array<{ name: string }>>("/university-catalog/countries")
      .then((rows) => setOptions(rows.map((row) => String(row.name || "").trim()).filter(Boolean)))
      .catch(() => setOptions([]));
  }, [isCounselor]);

  const name = displayName(user.first_name, user.last_name, user.email);
  const phoneChanged = phone.trim() !== (user.phone || "");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const number = normalizePhone(phone);
    if (phoneChanged && !number) return setError("Enter a valid Indian mobile number or use + and the country code.");
    if (isCounselor && !countries.length) return setError("Choose at least one country specialization.");
    if (phoneChanged && !(await askConfirm(`Change ${name}'s phone number to ${number}? WhatsApp sign-in codes for this login will go to the new number.`))) return;
    setBusy(true);
    setError("");
    try {
      await api(`/users/${encodeURIComponent(user.id)}/profile`, { method: "PUT", body: {
        firstName, lastName, ...(phoneChanged && { phone: number }), ...(isCounselor && { bio, specializations: countries }),
      } });
      await refreshStore().catch(() => undefined);
      onClose(`Profile saved for ${displayName(firstName, lastName, user.email)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the profile.");
      setBusy(false);
    }
  };

  return (
    <form className="w-full space-y-3 rounded-xl border bg-slate-50 p-4" autoComplete="off" noValidate onSubmit={(e) => void save(e)}
      aria-label={`Edit profile of ${name}`}>
      <fieldset disabled={busy} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm font-medium">First name
            <Input className="mt-1" required value={firstName} maxLength={80} onChange={(e) => setFirstName(e.target.value)} /></label>
          <label className="block text-sm font-medium">Last name
            <Input className="mt-1" value={lastName} maxLength={80} onChange={(e) => setLastName(e.target.value)} /></label>
          <label className="block text-sm font-medium">Phone
            <Input className="mt-1" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" /></label>
        </div>
        {isCounselor && <>
          <fieldset>
            <legend className="text-sm font-medium">Country specializations</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {[...new Set([...options, ...countries])].sort((a, b) => a.localeCompare(b)).map((country) => (
                <label key={country} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm">
                  <input type="checkbox" checked={countries.includes(country)}
                    onChange={(e) => setCountries((list) => e.target.checked ? [...list, country] : list.filter((v) => v !== country))} />
                  {country}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium">Bio
            <Textarea className="mt-1" value={bio} maxLength={1000} onChange={(e) => setBio(e.target.value)} /></label>
        </>}
        <p className="text-xs text-slate-500">The email is the login name, so it is not changed here.</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Save profile"}</Button>
          <Button type="button" variant="secondary" onClick={() => onClose()}>Cancel</Button>
        </div>
      </fieldset>
    </form>
  );
}
