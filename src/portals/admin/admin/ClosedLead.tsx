import { useState } from "react";
import { api } from "@admin/lib/api";
import { refreshStore } from "@admin/lib/store";
import type { Lead } from "@admin/lib/types";
import { isClosed } from "@shared/callRules.mjs";
import { callOutcomes } from "@shared/callOutcomes.mjs";

/** Shown on a lead nobody calls any more. A Branch Head, Admin or Super Admin can open it again. */
export function ClosedLead({ lead }: { lead: Lead }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  if (!isClosed(lead)) return null;
  const open = async () => {
    setBusy(true); setProblem("");
    try { await api(`/leads/${lead.id}/reopen`, { method: "POST" }); await refreshStore(); }
    catch (error) { setProblem(error instanceof Error ? error.message : "Could not open this lead."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-300 bg-slate-100 p-4 text-sm">
      <p className="mr-auto"><strong>Closed.</strong> {callOutcomes.find(([key]) => key === lead.closed_reason)?.[1]}{lead.closed_at ? `, ${new Date(lead.closed_at).toLocaleDateString("en-IN")}` : ""}. Nobody gets a reminder to call.</p>
      <button type="button" disabled={busy} className="min-h-10 rounded-lg border border-slate-400 bg-white px-4 font-semibold disabled:opacity-50" onClick={() => void open()}>{busy ? "Opening…" : "Open again"}</button>
      {problem && <p role="alert" className="w-full font-semibold text-rose-700">{problem}</p>}
    </div>
  );
}
