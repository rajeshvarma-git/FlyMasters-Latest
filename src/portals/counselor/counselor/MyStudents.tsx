import { RecordTransfers } from "@shared/components/Transfers";
import {dueLabel,indiaDate} from "../../../shared/documentDue.mjs";
import {documentStatusLabel} from "../../../shared/documentStatus.mjs";
import { LeadTimeline } from "@shared/LeadTimeline";
import { MatchList } from "@shared/MatchList";
import { AcademicDetails } from "@shared/AcademicDetails";
import { RankedChoices } from "@shared/RankedChoices";
import { api } from "@counselor/lib/api";

import { counselingStudents } from "@counselor/lib/workload";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import {
  Calendar,
  ClipboardList,
  FileText,
  GraduationCap,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Send,
  Target,
  Users,
} from "lucide-react";
import { useAuth } from "@counselor/context/AuthContext";
import { refreshStore, ensureConversation, fetchCountryDocumentsApproval, fetchDocumentUploadAuthorization, fetchStudentChecklist, requestStudentDocuments, setCountryDocumentsApproval, setDocumentUploadAuthorization, useLocalStore, type DocumentUploadAuthorization } from "@counselor/lib/store";
import { countWord, displayName, initials } from "@counselor/lib/utils";
import { Badge } from "@counselor/components/ui/Badge";
import { Button } from "@counselor/components/ui/Button";
import { Card } from "@counselor/components/ui/Card";
import { Input } from "@counselor/components/ui/Field";

function joinedOn(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "MMM d, yyyy");
}

function canRequestDocument(status: string) {
  return status === "requested" || status === "rejected";
}

function ownsList(student: { id: string; user_id?: string | null; email?: string | null }, item: { student_id?: string | null; student_email?: string | null }) {
  if (item.student_id && (item.student_id === student.user_id || item.student_id === student.id)) return true;
  const a = String(student.email || "").trim().toLowerCase();
  const b = String(item.student_email || "").trim().toLowerCase();
  return Boolean(a && b && a === b);
}

export default function MyStudents() {
  const { user } = useAuth();
  const store = useLocalStore();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Awaited<ReturnType<typeof fetchStudentChecklist>> | null>(null);
  const [requestingType, setRequestingType] = useState<string | null>(null);
  const [requestingAll, setRequestingAll] = useState(false);
  const [requestNotice, setRequestNotice] = useState("");
  const [countryDocumentsEnabled, setCountryDocumentsEnabled] = useState(false);
  const [changingCountryDocuments, setChangingCountryDocuments] = useState(false);
  const [uploadAuth, setUploadAuth] = useState<DocumentUploadAuthorization | null>(null);
  const [uploadAuthLoaded, setUploadAuthLoaded] = useState(false);
  const [pickedTypes, setPickedTypes] = useState<string[]>([]);
  const [savingUploadAuth, setSavingUploadAuth] = useState(false);

  // Same rule as the dashboard's "My students" (lib/workload.ts), so the number and the list agree.
  const students = useMemo(() => counselingStudents(store.leads, user?.id), [store.leads, user?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((student) =>
      `${student.first_name} ${student.last_name} ${student.email} ${student.phone} ${student.field_of_interest} ${student.preferred_countries.join(" ")}`
        .toLowerCase()
        .includes(q),
    );
  }, [students, query]);

  function stage(userId: string) {
    const apps = store.applications.filter(app => userId && app.user_id === userId);
    if (apps.some(app => ["offer_accepted", "enrolled"].includes(app.status))) return "offer_accepted";
    return apps.sort((a,b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))[0]?.status || "student";
  }

  const selected = students.find((student) => student.id === selectedId) || null;
  const selectedDocs = selected
    ? store.documents.filter((doc) => doc.user_id === selected.user_id && !doc.archived)
    : [];
  const selectedShortlists = selected
    ? store.shortlists.filter((item) => ownsList(selected, item))
    : [];


  const openChat = async (studentId: string) => {
    if (!user) return;
    await ensureConversation(user.id, studentId);
  };

  useEffect(() => {
    if (!selected) {
      setChecklist(null);
      setRequestNotice("");
      return;
    }
    void fetchStudentChecklist(selected.user_id || selected.id)
      .then(setChecklist)
      .catch(() => setChecklist(null));
    void fetchCountryDocumentsApproval(selected.user_id || selected.id)
      .then((result) => setCountryDocumentsEnabled(result.enabled))
      .catch(() => setCountryDocumentsEnabled(false));
    setUploadAuthLoaded(false);
    void fetchDocumentUploadAuthorization(selected.user_id || selected.id)
      .then((result) => {
        setUploadAuth(result);
        setPickedTypes(result.enabled && result.scope === "selected" ? result.document_types : []);
      })
      .catch(() => setUploadAuth(null))
      .finally(() => setUploadAuthLoaded(true));
  }, [selected?.id, selected?.user_id]);

  useEffect(() => {
    // The profile replaces the list inside the page, so start it from the top.
    if (selected) document.querySelector("main")?.scrollTo?.({ top: 0 });
  }, [selected?.id]);

  const refreshChecklist = async () => {
    if (!selected) return;
    const next = await fetchStudentChecklist(selected.user_id || selected.id);
    setChecklist(next);
  };

  const changeCountryDocuments = async (enabled: boolean) => {
    if (!selected) return;
    setChangingCountryDocuments(true);
    try {
      const result = await setCountryDocumentsApproval(selected.user_id || selected.id, enabled);
      setCountryDocumentsEnabled(result.enabled);
      await refreshChecklist();
    } catch (error) {
      setRequestNotice(error instanceof Error ? error.message : "Could not change country document approval.");
    } finally {
      setChangingCountryDocuments(false);
    }
  };

  const changeUploadAuthorization = async (enabled: boolean, documentTypes?: string[]) => {
    if (!selected) return;
    setSavingUploadAuth(true);
    try {
      const result = await setDocumentUploadAuthorization(selected.user_id || selected.id, enabled, documentTypes);
      setUploadAuth(result);
      setPickedTypes(result.enabled && result.scope === "selected" ? result.document_types : []);
      setRequestNotice(enabled ? "Document uploads enabled for this student." : "Document uploads disabled for this student.");
    } catch (error) {
      setRequestNotice(error instanceof Error ? error.message : "Could not change document upload authorization.");
    } finally {
      setSavingUploadAuth(false);
    }
  };

  const sendDocumentRequest = async (documentTypes: string[], mode: "single" | "all" = "single",dueDate?:string|null) => {
    if (!selected || documentTypes.length === 0) return;
    if (mode === "all") setRequestingAll(true);
    else setRequestingType(documentTypes[0]);
    setRequestNotice("");
    try {
      const result = await requestStudentDocuments(selected.user_id || selected.id, documentTypes,dueDate);
      const count = result.requests.length;
      setRequestNotice(
        count === 1
          ? `Request sent for ${result.requests[0].document_type}.`
          : `Requests sent for ${count} documents.`,
      );
      await refreshChecklist();
    } catch (error) {
      setRequestNotice(error instanceof Error ? error.message : "Could not send document request.");
    } finally {
      setRequestingType(null);
      setRequestingAll(false);
    }
  };

  const pendingRequestItems = [...new Map(checklist?.items
    .filter(item => item.is_required && canRequestDocument(item.status))
    .map(item => [item.document_type.trim().toLowerCase(), item] as const)).values()];
  const unsentRequestItems = pendingRequestItems.filter((item) => !item.request_sent);
  const reminderRequestItems = pendingRequestItems.filter((item) => item.request_sent);

  return (
    <div>
      {!selected && (<>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <Users className="h-6 w-6 text-sky-500" />
          <div>
            <h1 className="text-2xl font-bold">My Students ({students.length})</h1>
            <p className="text-slate-600">Students from the student portal and converted leads you manage</p>
          </div>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search by name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div className="grid gap-4">
        {filtered.map((student) => {
          const docs = store.documents.filter((doc) => doc.user_id === student.user_id && !doc.archived).length;
          const lists = store.shortlists.filter((item) => ownsList(student, item)).length;
          const badge = stage(student.user_id);
          return (
            <Card key={student.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                {/* On a phone the details take the full row and the buttons go below, so nothing is squeezed. */}
                <div className="flex min-w-0 grow basis-full gap-4 sm:basis-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sm font-semibold text-sky-700">
                    {initials(student.first_name, student.last_name, student.email)}
                  </div>
                  <div className="min-w-0">
                    <button
                      type="button"
                      className="text-left text-lg font-semibold text-slate-900 transition hover:text-sky-700 hover:underline"
                      onClick={() => setSelectedId(student.id)}
                    >
                      {displayName(student.first_name, student.last_name, student.email)}
                    </button>
                    <div className="mt-1 flex flex-wrap gap-3 text-sm text-slate-500">
                      <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{student.email || "No email"}</span>
                      <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{student.phone || "No phone"}</span>
                      <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />Joined {joinedOn(student.created_at)}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                      {student.field_of_interest && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1">
                          <GraduationCap className="h-3 w-3" />{student.field_of_interest}
                        </span>
                      )}
                      {student.preferred_countries.map((country) => (
                        <span key={country} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1">
                          <Target className="h-3 w-3" />{country}
                        </span>
                      ))}
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1">
                        <FileText className="h-3 w-3" />{countWord(docs, "document")}
                      </span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1">
                        <Target className="h-3 w-3" />{countWord(lists, "shortlist")}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge value={badge} />
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setSelectedId(student.id)}>View profile</Button>
                    <Link to={`/chat?student=${encodeURIComponent(student.user_id)}`} onClick={() => void openChat(student.user_id)}>
                      <Button size="sm"><MessageCircle className="h-4 w-4" />Chat</Button>
                    </Link>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
        {filtered.length === 0 && (
          <Card className="p-12 text-center">
            <Users className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <p className="font-semibold">{query ? "No matching students" : "No students assigned yet"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {query
                ? "Try a different name or email."
                : "Students appear here when they sign in on the student portal, or when you convert a lead in Leads to call and Admin assigns you as the counselor."}
            </p>
          </Card>
        )}
      </div>
      </>)}

      {selected && (
        // Opens inside the page, so the left menu stays where it is.
        <section aria-label="Student profile" className="rounded-xl bg-white shadow-card ring-1 ring-slate-200">
          <div className="p-4 sm:p-8">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="mb-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 text-sm font-semibold text-sky-700 hover:underline"
            >
              <span aria-hidden="true">←</span> Back to My Students
            </button>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{displayName(selected.first_name, selected.last_name, selected.email)}</h2>
                <p className="text-sm text-slate-500">Student profile and progress</p>
              </div>
              <Badge value={stage(selected.user_id)} />
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Email</p>
                <p className="text-sm">{selected.email || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Phone</p>
                <p className="text-sm">{selected.phone || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Joined</p>
                <p className="text-sm">{joinedOn(selected.created_at)}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Academic score</p>
                <p className="text-sm">{selected.academic_score || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Field of interest</p>
                <p className="text-sm">{selected.field_of_interest || "—"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">Preferred countries</p>
                <p className="text-sm">{selected.preferred_countries.join(", ") || "—"}</p>
              </div>
            </div>


            <AcademicDetails onSaved={refreshStore} key={selected.id} leadId={selected.id} request={api} />
            <MatchList leadId={selected.id} api={api} sent={refreshStore} person={{ id: String(selected.user_id || selected.id), email: selected.email || "", has: store.shortlists.filter((item) => ownsList(selected, item)) }} />
            <LeadTimeline key={selected.id} leadId={selected.id}/>
            <RecordTransfers key={`moves:${selected.id}`} leadId={selected.id} api={api} canAsk changed={refreshStore} />
            <RankedChoices leadId={selected.id} request={api} />
            {/* What the telecaller learned before the handover. The counselor taking the student on is
                the person who most needs it, and until now it was visible only to an admin. Only this
                counselor's own students reach this screen, and the server scopes that list by branch,
                so nothing here widens who can read a note. */}
            {(
              <Card className="mt-5 p-4">
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-sky-500" />
                  <p className="text-sm font-semibold">Call history before handover</p>
                </div>
                <LeadTimeline key={selected.id} leadId={selected.id} callsOnly notes={selected.notes || ""} />
              </Card>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Card className="p-4 text-center">
                <FileText className="mx-auto mb-1 h-5 w-5 text-sky-500" />
                <p className="text-2xl font-bold">{selectedDocs.length}</p>
                <p className="text-xs text-slate-500">Documents</p>
              </Card>
              <Card className="p-4 text-center">
                <GraduationCap className="mx-auto mb-1 h-5 w-5 text-sky-500" />
                <p className="text-2xl font-bold">{selectedShortlists.length}</p>
                <p className="text-xs text-slate-500">Shortlists</p>
              </Card>
              <Card className="p-4 text-center">
                <MessageCircle className="mx-auto mb-1 h-5 w-5 text-sky-500" />
                <p className="text-2xl font-bold">{selected.case_message_count ?? 0}</p>
                <p className="text-xs text-slate-500">Messages</p>
              </Card>
            </div>

            <Card className="mt-5 p-4" data-testid="document-upload-authorization">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Document uploads</p>
                  <p className="text-xs text-slate-500">
                    {!uploadAuthLoaded
                      ? "Checking..."
                      : uploadAuth?.enabled
                        ? uploadAuth.scope === "selected"
                          ? `Enabled for: ${uploadAuth.document_types.join(", ")}.`
                          : "Enabled for every document that applies to this student."
                        : "General uploads are off. Individual requests and documents assigned by name still allow those files to be uploaded."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={uploadAuth?.enabled && uploadAuth.scope !== "selected" ? "secondary" : "primary"}
                    disabled={savingUploadAuth || !uploadAuthLoaded}
                    onClick={() => void changeUploadAuthorization(true)}
                  >
                    {savingUploadAuth ? "Saving..." : "Enable uploads (all applicable)"}
                  </Button>
                  {uploadAuth?.enabled && (
                    <Button size="sm" variant="secondary" disabled={savingUploadAuth} onClick={() => void changeUploadAuthorization(false)}>
                      Disable uploads
                    </Button>
                  )}
                </div>
              </div>
              {checklist && checklist.items.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-medium text-slate-600">Or enable only these documents:</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {checklist.items.filter((item, index, all) => all.findIndex((other) => other.document_type === item.document_type) === index).map((item) => (
                      <label key={item.document_type} className="flex items-center gap-1.5 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={pickedTypes.includes(item.document_type)}
                          onChange={(event) =>
                            setPickedTypes((current) =>
                              event.target.checked ? [...current, item.document_type] : current.filter((type) => type !== item.document_type),
                            )
                          }
                        />
                        {item.document_type}
                      </label>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    className="mt-2"
                    variant="secondary"
                    disabled={savingUploadAuth || pickedTypes.length === 0}
                    onClick={() => void changeUploadAuthorization(true, pickedTypes)}
                  >
                    Enable selected documents only
                  </Button>
                </div>
              )}
            </Card>

            <Card className="mt-5 flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-semibold">Country-wise common documents</p>
                <p className="text-xs text-slate-500">{countryDocumentsEnabled ? "Enabled for this student." : "Not Enabled — students cannot view or submit country-wise common documents."}</p>
              </div>
              <Button
                size="sm"
                variant={countryDocumentsEnabled ? "secondary" : "primary"}
                disabled={changingCountryDocuments}
                onClick={() => void changeCountryDocuments(!countryDocumentsEnabled)}
              >
                {changingCountryDocuments ? "Saving..." : countryDocumentsEnabled ? "Disable documents" : "Enable documents"}
              </Button>
            </Card>

            {selectedShortlists.length > 0 && (
              <div className="mt-5">
                <p className="text-sm font-semibold">University shortlists</p>
                <div className="mt-2 space-y-2">
                  {selectedShortlists.map((item) => (
                    <div key={item.id} className="rounded-xl bg-slate-50 px-3 py-2 text-sm">
                      <p className="font-medium">{item.university_name}</p>
                      <p className="text-slate-500">{item.course_name} · {item.location}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {checklist && (
              <div className="mt-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-sky-500" />
                    <p className="text-sm font-semibold">Document checklist</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {unsentRequestItems.length > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={requestingAll || Boolean(requestingType)}
                        onClick={() => void sendDocumentRequest(unsentRequestItems.map((item) => item.document_type), "all")}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {requestingAll ? "Sending..." : `Request missing required (${unsentRequestItems.length})`}
                      </Button>
                    )}
                    {unsentRequestItems.length === 0 && reminderRequestItems.length > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={requestingAll || Boolean(requestingType)}
                        onClick={() => void sendDocumentRequest(reminderRequestItems.map((item) => item.document_type), "all")}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {requestingAll ? "Sending..." : "Send reminder"}
                      </Button>
                    )}
                    <Badge
                      value={checklist.complete ? "approved" : checklist.required_approved > 0 ? "uploaded" : "requested"}
                      className="normal-case"
                    >
                      {checklist.required_approved} of {checklist.required_total} required satisfied · {checklist.country_progress}
                    </Badge>
                  </div>
                </div>
                <p className="mb-2 text-xs text-slate-500">
                  Based on {[checklist.countries.join(", ") || "no preferred country yet", checklist.degree].filter(Boolean).join(" · ")}
                </p>
                {requestNotice && (
                  <p className="mb-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800">{requestNotice}</p>
                )}
                <div className="space-y-2">
                  {checklist.items.map((item) => {
                    const showRequest = canRequestDocument(item.status);
                    const busy = requestingType === item.document_type;
                    return (
                      <div key={[item.country,item.document_type].join("-")} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{item.country} · {item.document_type} {item.waived && "(waived)"}</p>
                          {item.description ? <p className="text-slate-500">{item.description}</p> : null}
                          {item.file_name ? <p className="text-xs text-slate-400">{item.file_name}</p> : null}
                          {item.due_date && showRequest && <time className="block text-sm" dateTime={item.due_date}>{dueLabel(item.due_date)}</time>}
                          {item.request_sent && item.request_sent_at ? (
                            <p className="mt-1 text-xs text-sky-700">
                              Request sent {joinedOn(item.request_sent_at)}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <Badge value={item.status === "approved" ? "approved" : item.status === "rejected" ? "rejected" : item.status === "requested" ? "requested" : "uploaded"} className="normal-case">{documentStatusLabel(item.waived?"not_required":item.status,item.is_required)}</Badge>
                          {showRequest && (
                            <form key={[selected.id,item.document_type,item.due_date].join(":")} className="flex flex-wrap items-end gap-2"
                              onSubmit={event=>{
                                event.preventDefault();
                                const date=String(new FormData(event.currentTarget).get("due_date")||"");
                                void sendDocumentRequest([item.document_type],"single", date === (item.due_date || "") ? undefined : date || null);
                              }}>
                              <label className="text-xs">Due date (optional, India)
                                <input type="date" name="due_date" defaultValue={item.due_date || ""}
                                  min={item.due_date && item.due_date < indiaDate() ? undefined : indiaDate()}
                                  onInput={event => {
                                    const field = event.currentTarget;
                                    field.min = field.value === item.due_date ? "" : indiaDate();
                                  }}
                                  className="block rounded border p-2" disabled={busy||requestingAll}/>
                              </label>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busy || requestingAll}
                              type="submit"
                            >
                              <Send className="h-3.5 w-3.5" />
                              {busy ? "Sending..." : item.request_sent ? "Send reminder" : "Send request"}
                            </Button>
                            </form>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {checklist.items.length === 0 && (
                    <p className="text-sm text-slate-500">
                      No checklist items match this student yet. Ask an admin to add document types under Catalog → Document lists.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2 [&_button]:whitespace-nowrap">
              <Button variant="secondary" onClick={() => setSelectedId(null)}>Close</Button>
              <Link to={`/documents`}>
                <Button variant="secondary">Documents</Button>
              </Link>
              <Link to={`/chat?student=${encodeURIComponent(selected.user_id)}`} onClick={() => void openChat(selected.user_id)}>
                <Button>Open chat</Button>
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
