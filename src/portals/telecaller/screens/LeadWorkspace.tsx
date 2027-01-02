import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, MessageCircle, Phone } from "lucide-react";
import { MatchList } from "@shared/MatchList";
import { NextDegree, useNextDegree, convertWithDegree } from "@shared/AcademicDetails";
import { LeadTimeline } from "@shared/LeadTimeline";
import { CALL_GROUPS, callOrder, isClosed, leadGroup } from "@shared/callRules.mjs";
import { callOutcomes as OUTCOMES } from "@shared/callOutcomes.mjs";
import { RecordTransfers } from "@shared/components/Transfers";
import { conversionDetails } from "@shared/conversion.mjs";
import { leadSigns, nextAdvice, type LeadProfile } from "@shared/leadAdvice.mjs";
import { api } from "@telecaller/lib/api";
import { refreshStore, useStore } from "@telecaller/lib/store";
import { toast } from "@telecaller/lib/toast";
import { clock, cn, displayName, formatIndianDate, hasStudentPortalAccount, isConvertedStudent, niceDay, sourceName } from "@telecaller/lib/utils";
import { CallForm } from "@telecaller/components/CallForm";
import { Interest } from "@telecaller/components/Interest";
import { LeadActivity } from "@telecaller/components/LeadActivity";
import { LeadDetails, Row, SECTIONS, leadValues } from "@telecaller/components/LeadDetails";
import { Button } from "@telecaller/components/ui/Button";
import { Card } from "@telecaller/components/ui/Card";
import type { Lead } from "@telecaller/lib/types";

const FileViewer = lazy(() => import("@shared/components/FileViewer"));
const EMPTY: LeadProfile = { documents: [], choices: [], replies: 0, connected: 0 };
// The words of the conversion rule, and the field each one is typed in.
const FIELD: Record<string, string> = { "preferred countries": "preferred_countries", "preferred country": "preferred_countries", countries: "preferred_countries", "field of interest": "field_of_interest", "phone number": "phone", email: "email" };
const WORD: Record<string, string> = { preferred_countries: "country", field_of_interest: "subject", phone: "phone", email: "email" };
const STATE = { good: ["Good", "text-emerald-700 font-semibold"], waiting: ["Uploaded, not checked yet", "text-slate-600"], problem: ["Needs a new file", "text-amber-800 font-semibold"], missing: ["Not uploaded", "text-slate-600"] } as const;

/** One person on one page: the next step, the call, everything that happened, and the details. */
export default function LeadWorkspace() {
  const { id = "" } = useParams();
  const store = useStore();
  const [search] = useSearchParams();
  const lead = store.leads.find((row) => row.id === id) || null;
  if (!lead || isConvertedStudent(lead)) return (
    <div>
      <Back />
      <Card className="p-8 text-center text-[15px] text-slate-600">
        {id && store.callingHistory?.some((event) => event.leadId === id)
          ? <LeadTimeline key={id} leadId={id} inline />
          : "This lead is not in your list. It may have been given to someone else."}
      </Card>
    </div>
  );
  return <LeadPage key={id} lead={lead} calling={search.get("calling") === "1"} />;
}
const Back = () => <Link to="/queue" className="mb-3 inline-flex min-h-10 items-center gap-2 text-[15px] font-semibold text-sky-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> My leads</Link>;

function LeadPage({ lead, calling }: { lead: Lead; calling: boolean }) {
  const store = useStore();
  const navigate = useNavigate();
  const place = useLocation().state as { ids?: string[]; skipped?: string[]; view?: string } | null;
  const [profile, setProfile] = useState<LeadProfile | null>(null);
  const [view, setView] = useState(place?.view || "all");
  const [draft, setDraft] = useState("");
  const [edit, setEdit] = useState("");
  const [focus, setFocus] = useState("");
  const [side, setSide] = useState<"activity" | "details">("activity");
  const [converting, setConverting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [file, setFile] = useState("");
  const degree = useNextDegree(lead);
  const stamp = [lead.last_contact_date, lead.step_at, lead.lead_status, lead.next_follow_up_date, lead.last_note].join("|");
  useEffect(() => {
    let live = true;
    void api<LeadProfile>(`/telecaller/leads/${lead.id}/profile`).then((result) => { if (live) setProfile(result); }).catch(() => undefined);
    return () => { live = false; };
  }, [lead.id, stamp]);

  const values = leadValues(lead);
  const name = displayName(lead.first_name, lead.last_name, values.email || "No name"), first = lead.first_name || "This person";
  const phone = values.phone, closed = isClosed(lead), group = leadGroup(lead);
  const missing = conversionDetails(lead).missing.map((word: string) => FIELD[word] || word);
  const words = missing.map((key: string) => WORD[key] || key);
  const known = profile || EMPTY;
  const signs = leadSigns(lead, known, words), advice = nextAdvice(lead, known, words);
  const thread = store.whatsappConversations.some((row) => String(row.lead_id) === String(lead.id));
  const canMessage = hasStudentPortalAccount(lead) || thread || lead.lead_source === "whatsapp";
  const ownEmail = hasStudentPortalAccount(lead) && Boolean(values.email);

  const left = store.leads.filter((row) => !isConvertedStudent(row) && CALL_GROUPS.includes(leadGroup(row))).sort((a, b) => callOrder(a, b));
  const ids = place?.ids || [];
  const at = ids.indexOf(lead.id);
  const go = (id: string) => navigate(`/leads/${id}`, { state: { ids }, replace: true });
  const nextPerson = (skip: boolean) => {
    const skipped = [...(place?.skipped || []), ...(skip ? [lead.id] : [])];
    const rest = left.filter((row) => row.id !== lead.id).sort((a, b) => Number(skipped.includes(a.id)) - Number(skipped.includes(b.id)));
    if (!rest.length) { toast("All calls are done. Well done."); navigate("/queue"); return; }
    navigate(`/leads/${rest[0].id}?calling=1`, { state: { skipped }, replace: true });
    window.scrollTo(0, 0);
  };
  const openEdit = (id: string, field = "") => { setFocus(field); setEdit(id); if (id) setSide("details"); };
  const write = (text: string) => { setDraft(text); setView("message"); setSide("activity"); window.setTimeout(() => { const box = document.getElementById("lead-message"); box?.focus(); box?.scrollIntoView({ block: "center" }); }, 60); };

  const reopen = async () => {
    setBusy(true);
    try { await api(`/telecaller/leads/${lead.id}/reopen`, { method: "POST" }); await refreshStore(); toast(`${name} is open again.`); }
    catch (error) { toast(error instanceof Error ? error.message : "This lead could not be opened."); }
    finally { setBusy(false); }
  };
  const convert = async () => {
    setBusy(true); setProblem("");
    try {
      await convertWithDegree(lead.id, degree.value, (target_degree) => api(`/telecaller/leads/${lead.id}/convert`, { method: "POST", body: { target_degree } }));
      toast(`${name} is a student now. A counselor takes over.`);
      if (calling) nextPerson(false); else navigate("/converted");
      await refreshStore();
    } catch (error) { setProblem(error instanceof Error ? error.message : "This lead could not be converted."); setBusy(false); }
  };

  return (
    <div>
      {calling ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-navy-950 py-2 pl-4 pr-2 text-[15px] font-semibold text-white">
          <p className="mr-auto">{left.length} {left.length === 1 ? "person" : "people"} to call</p>
          {left.length > 1 && <Button type="button" variant="secondary" onClick={() => nextPerson(true)}>Skip for now</Button>}
          <Button type="button" variant="secondary" onClick={() => navigate("/queue")}>Stop calling</Button>
        </div>
      ) : (
        <div className="flex items-start gap-2"><Back />
          {ids.length > 1 && <div className="ml-auto flex gap-2">
            <Button type="button" variant="secondary" aria-label="Previous person" disabled={at <= 0} onClick={() => go(ids[at - 1])}><ArrowLeft className="h-4 w-4" aria-hidden /></Button>
            <Button type="button" variant="secondary" aria-label="Next person" disabled={at < 0 || at >= ids.length - 1} onClick={() => go(ids[at + 1])}><ArrowRight className="h-4 w-4" aria-hidden /></Button>
          </div>}
        </div>
      )}

      <Card className="p-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h1 className="break-words text-2xl font-bold">{name}</h1>{!closed && <Interest lead={lead} />}</div>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[15px] text-slate-600">
              <span className="font-semibold tabular-nums text-navy-900">{phone || "No phone number yet"}</span><span>{sourceName(lead.lead_source)}</span>
              <span className={cn((group === "late" || group === "new") && "font-semibold text-amber-800")}>
                {closed ? "Closed" : group === "new" ? "Not called yet" : lead.next_follow_up_date ? `Next call: ${group === "late" ? "late, " : ""}${niceDay(lead.next_follow_up_date)}${lead.next_follow_up_time ? `, ${clock(lead.next_follow_up_time)}` : ""}` : "No next call"}
              </span>
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
            {phone && <a href={`tel:${phone}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-[15px] font-semibold hover:border-navy-900 sm:min-h-10 sm:flex-none"><Phone className="h-4 w-4" aria-hidden /> Call</a>}
            <Button type="button" variant="secondary" className="flex-1 sm:flex-none" onClick={() => write(draft)}><MessageCircle className="h-4 w-4" aria-hidden /> Message</Button>
            {!closed && <Button type="button" variant="secondary" className="w-full sm:w-auto" disabled={busy || missing.length > 0 || converting} onClick={() => setConverting(true)}>Convert to student</Button>}
          </div>
        </div>
        {!closed && <div className="mt-3 border-t border-slate-200 pt-3">
          {converting ? (
            <div role="group" aria-label="Confirm conversion" className="flex flex-wrap items-center gap-2 text-[15px]">
              <span className="font-semibold">Convert {name} to a student?</span><NextDegree {...degree} />
              <Button type="button" disabled={busy || !degree.value} onClick={() => void convert()}>{busy ? "Converting…" : "Yes, convert"}</Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setConverting(false)}>Cancel</Button>
              {problem && <p role="alert" className="w-full font-semibold text-rose-700">{problem}</p>}
            </div>
          ) : missing.length ? (
            <div className="flex flex-wrap items-center gap-2"><span className="text-[13px] text-slate-600">Needed before converting</span>
              {missing.map((key: string) => <button key={key} type="button" onClick={() => openEdit(SECTIONS.find((section) => section.fields.some((row) => row.key === key))?.id || "contact", key)}
                className="min-h-9 rounded-full border border-amber-300 bg-amber-50 px-3 text-[13px] font-semibold text-amber-900 hover:border-amber-600">Add {WORD[key] || key}</button>)}
            </div>
          ) : <p className="text-[15px] font-semibold text-emerald-700">Everything needed for a student is here.</p>}
        </div>}
      </Card>

      {!closed && profile && (
        <section aria-label="Best next step" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 sm:px-6">
          <div className="min-w-0 flex-1 basis-64"><p className="text-[13px] text-slate-600">Best next step</p><h2 className="text-[17px] font-bold">{advice.title}</h2><p className="text-[15px]">{advice.why}</p></div>
          {advice.open === "messages" ? <Button type="button" className="w-full sm:w-auto" onClick={() => write(draft)}>Open the messages</Button>
            : advice.message && canMessage && <Button type="button" className="w-full sm:w-auto" onClick={() => write(advice.message || "")}>{advice.button}</Button>}
        </section>
      )}

      <div role="group" aria-label="Show" className="mt-4 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-300 bg-white lg:hidden">
        {([["activity", "Call and activity"], ["details", "Details"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={side === key} onClick={() => setSide(key)} className={cn("min-h-11 text-[15px] font-semibold", side === key && "bg-navy-900 text-white")}>{label}</button>)}
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className={cn("grid min-w-0 gap-4", side !== "activity" && "hidden lg:grid")}>
          <Card className="p-4 sm:px-6 sm:pb-6">
            <h2 className="mb-3 text-[17px] font-bold">{closed ? "This lead is closed" : "What happened on this call?"}</h2>
            {closed ? <><p className="mb-3 text-[15px]">{OUTCOMES.find(([key]) => key === lead.closed_reason)?.[1] || "Closed"}. Nobody has to call. The history stays.</p>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => void reopen()}>Open again</Button></>
              : <CallForm key={lead.id + (lead.last_contact_date || "")} lead={lead} save={calling ? "Save and next person" : undefined} onSaved={calling ? () => nextPerson(false) : undefined} />}
          </Card>
          <LeadActivity leadId={lead.id} name={first} stamp={stamp} canMessage={canMessage} view={view} setView={setView} draft={draft} setDraft={setDraft} />
        </div>

        <div className={cn("grid min-w-0 gap-4", side !== "details" && "hidden lg:grid")}>
          <Card className="px-4 pb-5 pt-4 text-[15px] sm:px-6">
            <h2 className="text-[17px] font-bold">Will {first} join?</h2>
            {signs.good.length ? <ul className="mt-2 grid gap-2">{signs.good.map((text) => <li key={text} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-emerald-700" aria-hidden />{text}</li>)}</ul>
              : <p className="mt-2 text-slate-600">{profile ? "No signs yet. Talk first." : "Loading…"}</p>}
            {signs.back.length > 0 && <><p className="mb-1 mt-4 text-[13px] font-semibold">What holds {first} back</p><ul className="grid gap-1 text-amber-900">{signs.back.map((text) => <li key={text}>{text}</li>)}</ul></>}
            {profile && !closed && signs.interest !== (lead.lead_status || "warm") && <p className="mt-4 border-t border-slate-200 pt-3 text-slate-600">These signs usually mean <strong className="text-navy-900">{signs.interest}</strong>. You can change it beside the name.</p>}
          </Card>

          <Card className="px-4 pb-3 pt-4 text-[15px] sm:px-6">
            <h2 className="text-[17px] font-bold">Documents</h2>
            <ul className="mt-1 divide-y divide-slate-200">
              {known.documents.map((doc) => (
                <li key={doc.name} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="break-words font-medium">{doc.name}</p>
                    <p className={cn("text-[13px]", STATE[doc.state][1])}>{doc.state === "problem" && doc.note ? doc.note : STATE[doc.state][0]}{doc.at && <span className="font-normal text-slate-600">, {formatIndianDate(doc.at)}</span>}</p></div>
                  {doc.id && (doc.canOpen ? <Button type="button" variant="secondary" size="sm" aria-label={`View ${doc.name}`} onClick={() => setFile(doc.id || "")}>View</Button> : <span className="text-[13px] text-slate-600">Private</span>)}
                </li>
              ))}
            </ul>
            {!known.documents.length && <p className="pb-2 pt-1 text-slate-600">{profile ? "Nothing uploaded yet." : "Loading…"}</p>}
          </Card>

          <LeadDetails lead={lead} missing={missing} ownEmail={ownEmail} edit={edit} setEdit={openEdit} focus={focus} />

          <Card className="px-4 py-4 text-[15px] sm:px-6">
            <h2 className="text-[17px] font-bold">Universities they saved</h2>
            {known.choices.length ? <><ol className="mt-2 grid list-inside list-decimal gap-1">{known.choices.map((row) => <li key={row.rank}>{row.name}</li>)}</ol><p className="mt-2 text-[13px] text-slate-600">Best first. Saving is not a yes to apply.</p></>
              : <p className="mt-2 text-slate-600">{profile ? "Nothing saved yet." : "Loading…"}</p>}
          </Card>
          {!closed && <MatchList leadId={lead.id} api={api} />}
          {!closed && <RecordTransfers leadId={lead.id} api={api} canAsk changed={refreshStore} />}
          <Card className="px-4 py-4 sm:px-6"><dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-[15px]"><Row label="Came from">{sourceName(lead.lead_source)}</Row><Row label="Since">{lead.created_at ? formatIndianDate(lead.created_at) : "Not known"}</Row></dl></Card>
        </div>
      </div>

      {file && <Suspense fallback={null}><FileViewer startId={file} onClose={() => setFile("")}
        files={known.documents.filter((doc) => doc.id && doc.canOpen).map((doc) => ({ id: doc.id || "", title: doc.name, person: name, fileName: doc.fileName, canReview: false }))}
        open={(documentId) => api(`/telecaller/leads/${lead.id}/documents/${documentId}/file`)} /></Suspense>}
    </div>
  );
}
