import { api } from "@telecaller/lib/api";
import { refreshStore } from "@telecaller/lib/store";
import { toast } from "@telecaller/lib/toast";
import { cn, displayName } from "@telecaller/lib/utils";
import type { Lead } from "@telecaller/lib/types";

const TONE: Record<string, string> = { hot: "bg-orange-100 text-orange-900", warm: "bg-amber-50 text-amber-900", cold: "bg-slate-100 text-slate-700" };

/** Hot, warm or cold. One choice saves it, and one tap takes it back. */
export function Interest({ lead, disabled }: { lead: Lead; disabled?: boolean }) {
  const name = displayName(lead.first_name, lead.last_name, lead.email || "This person"), before = lead.lead_status || "warm";
  const save = async (status: string) => { await api(`/telecaller/leads/${lead.id}`, { method: "PATCH", body: { lead_status: status } }); await refreshStore(); };
  const change = async (value: string) => {
    try { await save(value); toast(`${name} is now ${value}.`, () => save(before).catch(() => toast("That could not be changed back."))); }
    catch (error) { toast(error instanceof Error ? error.message : "That could not be saved."); }
  };
  return (
    <select aria-label={`Interest of ${name}`} value={before} disabled={disabled} onChange={(event) => void change(event.target.value)}
      className={cn("min-h-9 rounded-full border border-transparent px-3 text-[13px] font-semibold hover:border-slate-400", TONE[before] || TONE.warm)}>
      <option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option>
    </select>
  );
}
