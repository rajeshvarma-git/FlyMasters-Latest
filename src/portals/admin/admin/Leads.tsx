import {AddLead} from "./AddLead";
import { LeadImport } from "./LeadImport";
import { isClosed } from "@shared/callRules.mjs";
import CaseAccess from "./CaseAccess";

import { useEffect, useMemo, useState } from "react";
import { Flame, Mail, Phone, PhoneCall, Shield } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useAdminStore } from "@admin/lib/store";
import { counselorLabel, displayName, formatWhen, isConvertedStudent, isWhatsAppLead, leadSourceLabel, telecallerLabel } from "@admin/lib/utils";
import { Badge } from "@admin/components/ui/Badge";
import { Card } from "@admin/components/ui/Card";
import { Input, Select } from "@admin/components/ui/Field";

const STATUSES = ["cold", "warm", "hot"];
// "all" exists so a link can land on the whole set of open leads. The dashboard counts every open
// lead, and without this the tile for 5 leads opened a tab showing only the ones with no counselor.
type OwnerFilter = "all" | "telecaller" | "counselor";

function parseOwner(value: string | null): OwnerFilter {
  if (value === "counselor") return "counselor";
  if (value === "all") return "all";
  return "telecaller";
}

/** Both filters live in the URL so a link can open an exact view, and the back button works. */
function parseStatus(value: string | null): string {
  return value && (STATUSES.includes(value) || value === "closed") ? value : "all";
}

function isOpenLead(lead: { entity_type?: string; lead_status?: string }) {
  return !isConvertedStudent(lead);
}

export default function Leads() {
  const store = useAdminStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(() => parseStatus(searchParams.get("status")));
  const [owner, setOwner] = useState<OwnerFilter>(() => parseOwner(searchParams.get("owner")));

  useEffect(() => {
    setOwner(parseOwner(searchParams.get("owner")));
    setStatus(parseStatus(searchParams.get("status")));
  }, [searchParams]);

  const openLeads = useMemo(
    () => store.leads.filter((lead) => isOpenLead(lead)),
    [store.leads],
  );

  const telecallerLeads = useMemo(
    () => openLeads.filter((lead) => !lead.assigned_counselor_id),
    [openLeads],
  );

  const counselorLeads = useMemo(
    () => openLeads.filter((lead) => Boolean(lead.assigned_counselor_id)),
    [openLeads],
  );

  /** Keeps the status in the URL as well, so a filtered view can be linked to and shared. */
  const selectStatus = (next: string) => {
    setStatus(next);
    const params = new URLSearchParams(searchParams);
    if (next === "all") params.delete("status");
    else params.set("status", next);
    setSearchParams(params, { replace: true });
  };

  const selectOwner = (next: OwnerFilter) => {
    setOwner(next);
    const params = new URLSearchParams(searchParams);
    if (next === "telecaller") params.delete("owner");
    else params.set("owner", next);
    setSearchParams(params, { replace: true });
  };

  const leads = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = owner === "all" ? openLeads : owner === "counselor" ? counselorLeads : telecallerLeads;
    return pool
      .filter((lead) => status === "closed" ? isClosed(lead) : status === "all" || (lead.lead_status === status && !isClosed(lead)))
      .filter((lead) =>
        `${lead.first_name} ${lead.last_name} ${lead.email} ${lead.phone} ${lead.field_of_interest}`.toLowerCase().includes(q),
      )
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }, [counselorLeads, openLeads, owner, query, status, telecallerLeads]);

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <PhoneCall className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Leads</h1>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-start gap-3"><AddLead /><LeadImport /></div>
      <CaseAccess />
      {store.error && (
        <Card className="mb-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {store.error}
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {/* On a narrow phone the strip scrolls sideways. A tab is never squeezed until its label breaks. */}
        <div role="tablist" aria-label="Lead owner" className="inline-flex max-w-full !flex-nowrap overflow-x-auto rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            role="tab" aria-selected={owner === "all"}
            onClick={() => selectOwner("all")}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
              owner === "all" ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-navy-900"
            }`}
          >
            All
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                owner === "all" ? "bg-sky-100 text-sky-800" : "bg-slate-200 text-slate-600"
              }`}
            >
              {openLeads.length}
            </span>
          </button>
          <button
            type="button"
            role="tab" aria-selected={owner === "telecaller"}
            onClick={() => selectOwner("telecaller")}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
              owner === "telecaller" ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-navy-900"
            }`}
          >
            <PhoneCall className="h-4 w-4" />
            Telecaller
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                owner === "telecaller" ? "bg-sky-100 text-sky-800" : "bg-slate-200 text-slate-600"
              }`}
            >
              {telecallerLeads.length}
            </span>
          </button>
          <button
            type="button"
            role="tab" aria-selected={owner === "counselor"}
            onClick={() => selectOwner("counselor")}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
              owner === "counselor" ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-navy-900"
            }`}
          >
            <Shield className="h-4 w-4" />
            Counselor
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                owner === "counselor" ? "bg-sky-100 text-sky-800" : "bg-slate-200 text-slate-600"
              }`}
            >
              {counselorLeads.length}
            </span>
          </button>
        </div>
        <Input className="max-w-sm" placeholder="Search name, email, phone..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-40" value={status} onChange={(e) => selectStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
          <option value="closed">closed</option>
        </Select>
      </div>

      <div className="grid gap-4">
        {leads.map((lead) => (
          <Card key={lead.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-lg font-semibold">
                  {lead.lead_status === "hot" && <Flame className="h-4 w-4 text-orange-500" />}
                  <Link to={`/leads/${lead.id}`} className="hover:text-sky-600 hover:underline">
                    {displayName(lead.first_name, lead.last_name, lead.email)}
                  </Link>
                  <Link
                    to={`/student-chat?lead=${encodeURIComponent(lead.id)}`}
                    className="rounded-full border border-sky-200 px-2 py-0.5 text-xs font-medium text-sky-700 hover:bg-sky-50"
                    title="The student's AI, telecaller, counselor and WhatsApp conversation with their answers"
                  >
                    Conversation
                  </Link>
                </p>
                <div className="mt-1 flex flex-wrap gap-3 text-sm text-slate-500">
                  <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{lead.email || "No email yet"}</span>
                  {lead.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{lead.phone}</span>}
                  {!lead.referred_by_name && (lead.referral_status === "unavailable" || lead.referral_code_submitted) && (
                    <span className="text-xs text-amber-800">{lead.referral_status === "unavailable" ? "Referral lookup unavailable" : "Referral unconfirmed"}</span>
                  )}
                  {lead.referred_by_name && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800" title={`Code ${lead.referral_code_entered || ""}`}>
                      Referred by {lead.referred_by_name} ({lead.referred_by_type || "partner"})
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm">
                  {(lead.preferred_countries || []).join(", ") || "No country"} · {lead.field_of_interest || "No field"} · {lead.academic_score || "No score"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {lead.assigned_telecaller_id || !lead.assigned_counselor_id ? (
                    <>
                      Telecaller: {telecallerLabel(store.telecallers, lead.assigned_telecaller_id)}
                      {lead.assigned_telecaller_id && lead.assigned_telecaller_at && (
                        <> · assigned {formatWhen(lead.assigned_telecaller_at)}</>
                      )}
                    </>
                  ) : (
                    <>
                      Counselor: {counselorLabel(store.counselors, lead.assigned_counselor_id)}
                      {lead.assigned_counselor_id && lead.assigned_counselor_at && (
                        <> · assigned {formatWhen(lead.assigned_counselor_at)}</>
                      )}
                    </>
                  )}
                  {" · "}
                  source {leadSourceLabel(lead)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isWhatsAppLead(lead) && <Badge value="whatsapp" className="normal-case" />}
                <Badge value={isClosed(lead) ? "closed" : lead.lead_status || "warm"} />
              </div>
            </div>
          </Card>
        ))}
        {leads.length === 0 && (
          <Card className="p-8 text-center text-sm text-slate-500">
            {owner === "counselor"
              ? "No counselor-assigned open leads match this filter."
              : "No telecaller open leads match this filter."}
          </Card>
        )}
      </div>
    </div>
  );
}