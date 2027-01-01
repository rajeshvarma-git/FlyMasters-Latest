import { useState } from "react";
import { LeadTimeline } from "@shared/LeadTimeline";
import { CallingHistory } from "../../../shared/CallingHistory";
import { useStore } from "@telecaller/lib/store";
import { displayName, formatIndianDate, isConvertedStudent } from "@telecaller/lib/utils";
import { Card } from "@telecaller/components/ui/Card";

/** Leads this telecaller turned into students, newest first. To look at only: a counselor has them now. */
export default function Converted() {
  const store = useStore();
  const [search, setSearch] = useState("");
  const converted = store.leads
    .filter((lead) => isConvertedStudent(lead))
    .sort((a, b) => String(b.conversion_date || "").localeCompare(String(a.conversion_date || "")));
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = converted.filter((lead) => (lead.conversion_date || "").slice(0, 7) === month).length;
  const wants = (lead: (typeof converted)[number]) => [(lead.preferred_countries || []).join(", "), lead.field_of_interest].filter(Boolean).join(", ");
  const words = search.trim().toLowerCase();
  const shown = converted.filter((lead) => `${displayName(lead.first_name, lead.last_name, "")} ${lead.email || ""} ${wants(lead)}`.toLowerCase().includes(words));

  return (
    <div>
      <h1 className="text-2xl font-bold">Converted</h1>
      <p className="mb-4 mt-1 text-[15px] text-slate-600">{thisMonth} this month, {converted.length} in total. A counselor takes care of them now.</p>
      {converted.length > 0 && <input type="search" aria-label="Search converted students" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, country or subject"
        className="mb-4 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-[15px] sm:min-h-10 sm:max-w-sm" />}
      <Card className="mb-4 overflow-hidden">
        {shown.map((lead) => (
          <div key={lead.id} className="border-b border-slate-200 px-4 py-4 last:border-b-0 sm:px-6">
            <p className="break-words text-[15px] font-semibold">{displayName(lead.first_name, lead.last_name, lead.email)}</p>
            <p className="mb-3 text-[13px] text-slate-600">{[wants(lead), lead.conversion_date && `Student since ${formatIndianDate(lead.conversion_date)}`].filter(Boolean).join(". ")}</p>
            <LeadTimeline leadId={lead.id} handedOver />
          </div>
        ))}
        {!shown.length && <p className="p-8 text-center text-[15px] text-slate-600">{converted.length ? "Nobody matches this search." : "Nobody yet. Open a lead and choose Convert to student."}</p>}
      </Card>
      <CallingHistory events={store.callingHistory} />
    </div>
  );
}
