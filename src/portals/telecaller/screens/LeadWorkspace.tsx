import { LeadTimeline } from "@shared/LeadTimeline";
import {LeadPhone} from "@shared/LeadFields";
import {leadError} from "@shared/leadFields.mjs";
import { NextDegree,useNextDegree,convertWithDegree } from "@shared/AcademicDetails";
import { RankedChoices } from "@shared/RankedChoices";
import { conversionDetails } from "@shared/conversion.mjs";
import { StudySummary } from "@shared/StudySummary";
import { FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Mail, MessageCircle, Phone, Smartphone, UserCheck } from "lucide-react";
import { api } from "@telecaller/lib/api";
import { refreshStore, useStore } from "@telecaller/lib/store";
import { displayName, formatNotesDates, hasStudentPortalAccount, isConvertedStudent, isPortalSignup, isWhatsAppLead } from "@telecaller/lib/utils";
import { Badge } from "@telecaller/components/ui/Badge";
import { Button } from "@telecaller/components/ui/Button";
import { Card } from "@telecaller/components/ui/Card";
import { Input, Label } from "@telecaller/components/ui/Field";

import { CallForm } from "@telecaller/components/CallForm";
import { toast } from "@telecaller/lib/toast";
import { isClosed } from "@shared/callRules.mjs";
import { callOutcomes as OUTCOMES } from "../../../shared/callOutcomes.mjs";

export default function LeadWorkspace() {
  const { id = "" } = useParams();
  return <LeadView key={id} id={id} />;
}

/** One person: the call, the details, the history. A page of its own, and the side panel of the list. */
export function LeadView({ id, panel = false, next, onSaved, onConverted }: {
  id: string; panel?: boolean; next?: string; onSaved?: () => void; onConverted?: () => void;
}) {
  const navigate = useNavigate();
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  // Conversion is confirmed on the page (a second click), not with a browser pop-up: the pop-up froze
  // the screen for automated acceptance runs and hid the action from anyone reviewing a recording.
  const [confirmingConvert, setConfirmingConvert] = useState(false);

  const lead = store.leads.find((row) => row.id === id) || null;
  const degree=useNextDegree(lead);

  if (!lead || isConvertedStudent(lead)) {
    return (
      <div>
        {!panel && <Link to="/queue" className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-sky-600">
          <ArrowLeft className="h-4 w-4" /> Back to my leads
        </Link>}
        <Card className="p-8 text-center text-sm text-slate-500">
          {id && store.callingHistory?.some(event => event.leadId === id)
            ? <LeadTimeline key={id} leadId={id} inline />
            : 'This lead is not in your queue. It may have been reassigned to someone else.'}
        </Card>
      </div>
    );
  }

  const whatsappConversation = store.whatsappConversations.find((row) => String(row.lead_id) === String(lead.id));
  // An email made up by the app for a WhatsApp lead is not a real one. An account keeps its own email.
  const standIn = /@lead\.flymasters\.local$/i.test(lead.email || "");
  const hasOwnEmail = isPortalSignup(lead) && Boolean(lead.email) && !standIn;
  const closed = isClosed(lead);
  const canWhatsApp = Boolean(whatsappConversation || lead.phone || lead.whatsapp_number);
  const { missing } = conversionDetails(lead);

  const flash = (message: string) => {
    setSaved(message);
    window.setTimeout(() => setSaved(""), 2500);
  };

  const saveDetails = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const invalid=leadError(Object.fromEntries(data),false,lead?.next_follow_up_date);
    if(invalid)return setError(invalid);
    setBusy(true);
    setError("");
    try {
      await api(`/telecaller/leads/${lead.id}/details`, {
        method: "PATCH",
        body: {
          first_name: String(data.get("first_name") || ""),
          last_name: String(data.get("last_name") || ""),
          ...(data.has("email") && String(data.get("email") || "").trim() && { email: String(data.get("email")) }),
          phone: String(data.get("phone") || ""),
          field_of_interest: String(data.get("field_of_interest") || ""),
          academic_score: String(data.get("academic_score") || ""),
          preferred_countries: String(data.get("preferred_countries") || "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        },
      });
      await refreshStore();
      flash("Details saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the details.");
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/telecaller/leads/${lead.id}/reopen`, { method: "POST" });
      await refreshStore();
      toast(`${displayName(lead.first_name, lead.last_name)} is open again.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this lead.");
    } finally {
      setBusy(false);
    }
  };

  const convert = async () => {
    setConfirmingConvert(false);
    setBusy(true);
    setError("");
    try {
      await convertWithDegree(lead.id, degree.value, target_degree => api(`/telecaller/leads/${lead.id}/convert`, { method: "POST", body: { target_degree } }));
      await refreshStore();
      if (onConverted) onConverted();
      else navigate("/converted");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not convert this lead.");
    } finally {
      setBusy(false);
    }
  };

  const about = <>
    <StudySummary lead={lead} />
    <LeadTimeline key={lead.id} leadId={lead.id}/>
    <RankedChoices leadId={lead.id} request={api} />
  </>;
  const callCard = (
          <Card className="p-5">
            <p className="mb-3 font-semibold">{closed ? "This lead is closed" : "What happened on this call?"}</p>
            {closed ? (
              <>
                <p className="mb-3 text-sm text-slate-600">
                  {OUTCOMES.find(([key]) => key === lead.closed_reason)?.[1] || "Closed"}. Nobody has to call. The history stays.
                </p>
                <Button variant="secondary" disabled={busy} onClick={() => void reopen()}>Open again</Button>
              </>
            ) : (
              <>
                {Number(lead.no_answer_count || 0) > 2 && (
                  <p className="mb-3 text-sm font-semibold text-amber-800">
                    No answer {lead.no_answer_count} times. Send a WhatsApp message, or call at another time of day.
                  </p>
                )}
                <CallForm key={lead.id + (lead.last_contact_date || "")} lead={lead} save={next} onSaved={onSaved} />
              </>
            )}
          </Card>
  );

  return (
    <div>
      {!panel && <Link to="/queue" className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-sky-600">
        <ArrowLeft className="h-4 w-4" /> Back to my leads
      </Link>}

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold sm:text-2xl">
                {displayName(lead.first_name, lead.last_name, lead.email)}
              </h1>
              <Badge value={lead.lead_status || "warm"} />
              <Badge value={lead.lead_source || "manual"} />
              {isWhatsAppLead(lead) && lead.lead_source !== "whatsapp" && (
                <Badge value="whatsapp" className="normal-case">WhatsApp</Badge>
              )}
            </div>
            {!panel && about}
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              {lead.phone || lead.whatsapp_number ? (
                <a href={`tel:${lead.phone || lead.whatsapp_number}`} className="flex items-center gap-1.5 font-semibold text-sky-700 hover:underline">
                  <Phone className="h-4 w-4" /> {lead.phone || lead.whatsapp_number}
                </a>
              ) : (
                <span className="font-medium text-rose-600">No phone number yet</span>
              )}
              {lead.email && !lead.email.includes("@lead.flymasters.local") && (
                <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 truncate text-slate-600 hover:underline">
                  <Mail className="h-4 w-4 shrink-0" /> {lead.email}
                </a>
              )}
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap gap-2">
            {canWhatsApp && (
              <Link to={`/whatsapp?lead=${lead.id}`}>
                <Button variant="secondary">
                  <Smartphone className="h-4 w-4" /> WhatsApp
                </Button>
              </Link>
            )}
            {hasStudentPortalAccount(lead) && (
              <Link to={`/chat?lead=${lead.id}`}>
                <Button variant="secondary">
                  <MessageCircle className="h-4 w-4" /> Message
                </Button>
              </Link>
            )}
            {!confirmingConvert && (
              <Button disabled={busy || missing.length > 0} onClick={() => setConfirmingConvert(true)}>
                <UserCheck className="h-4 w-4" /> Convert to student
              </Button>
            )}
            {confirmingConvert && (
              <div role="group" aria-label="Confirm conversion" className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">
                  Convert {displayName(lead.first_name, lead.last_name, lead.email)} to a student?
                </span>
                <NextDegree {...degree}/>
                <Button disabled={busy || !degree.value} onClick={() => void convert()}>
                  <UserCheck className="h-4 w-4" /> Yes, convert
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setConfirmingConvert(false)}>Cancel</Button>
              </div>
            )}
          </div>
        </div>
        {missing.length > 0 && (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Capture {missing.join(", ")} before you can convert.
          </p>
        )}
      </Card>

      {panel && <div className="mt-4">{callCard}</div>}
      {error && <Card className="mt-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</Card>}
      {saved && <Card className="mt-4 border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{saved}</Card>}

        <div className={`mt-4 grid gap-4 ${panel ? "" : "lg:grid-cols-2"}`}>
          {!panel && callCard}

          <Card className="p-5">
            <p className="font-semibold">Capture their details</p>
            <p className="mb-4 mt-1 text-sm text-slate-500">
              The counselor cannot start without countries, field of interest and a phone number.
            </p>
            <form onSubmit={(e) => void saveDetails(e)} className="grid gap-3 sm:grid-cols-2">
              <div><Label>First name</Label><Input name="first_name" defaultValue={lead.first_name || ""} /></div>
              <div><Label>Last name</Label><Input name="last_name" defaultValue={lead.last_name || ""} /></div>
              <LeadPhone key={lead.id} value={lead.phone || ""}/>
              {hasOwnEmail ? null : <div>
                <Label>Email, needed before converting</Label>
                <Input name="email" type="email" defaultValue={standIn ? "" : lead.email || ""} />
              </div>}
              <div>
                <Label>Academic score</Label>
                <Input name="academic_score" defaultValue={lead.academic_score || ""} placeholder="85%, 7.5 IELTS" />
              </div>
              <div className="sm:col-span-2">
                <Label>Field of interest</Label>
                <Input
                  name="field_of_interest"
                  defaultValue={lead.field_of_interest || ""}
                  placeholder="Data Science, Nursing..."
                />
              </div>
              <div className="sm:col-span-2">
                <Label>Preferred countries</Label>
                <Input
                  name="preferred_countries"
                  defaultValue={(lead.preferred_countries || []).join(", ")}
                  placeholder="UK, Canada"
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" variant="secondary" className="w-full sm:w-auto" disabled={busy}>
                  Save details
                </Button>
              </div>
            </form>
          </Card>

          <Card className={panel ? "p-5" : "p-5 lg:col-span-2"}>
            <p className="font-semibold">Calls until now</p>
            <LeadTimeline key={"calls:"+lead.id} leadId={lead.id} callsOnly notes={formatNotesDates(lead.notes || "")} />
          </Card>
          {panel && <Card className="p-5">{about}</Card>}
        </div>
    </div>
  );
}
