import { indiaDate, replyLabel } from "@shared/documentDue.mjs";
import { applicationField } from "@shared/applicationFields.mjs";
import { activeApplication } from "@shared/applicationJourney";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { BookOpen, GraduationCap, MapPin, Search } from "lucide-react";
import { displayName } from "@counselor/lib/utils";
import { setApplicationStatus, useLocalStore } from "@counselor/lib/store";
import { Badge } from "@counselor/components/ui/Badge";
import { Button } from "@counselor/components/ui/Button";
import { Card } from "@counselor/components/ui/Card";
import { Input, Label, Select, Textarea } from "@counselor/components/ui/Field";
import { buildTimeline, decisionNeedsReason, offerAnswerText, statusInfo, universitySubmitted } from "@shared/applicationJourney";

const FILTERS = [
  { id: "active", label: "Active" },
  { id: "all", label: "All" },
  { id: "needs_review", label: "Sent by student (old flow)" },
  { id: "closed", label: "Closed" },
];

/** The steps a counsellor moves an application through. */
const STEPS = [
  { id: "in_progress", label: "Preparing" },
  { id: "counselor_approved", label: "Approved by you (not sent)" },
  { id: "submitted_to_university", label: "Submitted to university" },
  { id: "offer_received", label: "Offer received" },
  { id: "offer_accepted", label: "Offer accepted" },
  { id: "waitlisted", label: "Waitlisted" },
  { id: "rejected", label: "Unsuccessful" },
  { id: "withdrawn", label: "Withdrawn" },
];


function needsReview(status: string) {
  return status === "pending_counselor" || status === "submitted";
}

// A university can only have answered an application recorded as submitted.
const NEEDS_SUBMISSION = new Set(["waitlisted", "offer_received", "offer_accepted", "enrolled", "rejected"]);

function displayStatus(status: string) {
  if (needsReview(status)) return "needs review";
  if (status === "counselor_approved") return "approved (not sent)";
  if (status === "returned") return "returned";
  return statusInfo(status).label.toLowerCase();
}

export default function Applications() {
  const store = useLocalStore();
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [stepBusy, setStepBusy] = useState("");
  const [stepError, setStepError] = useState("");
  const [openJourney, setOpenJourney] = useState<string | null>(null);

  const [submission,setSubmission] = useState({id:"",status:""});
  const moveTo = async (appId: string, status: string, reference = "", fields: Parameters<typeof setApplicationStatus>[3] = {}) => {
    setStepError("");
    setStepBusy(appId);
    try {
      await setApplicationStatus(appId, status, reference.trim(), fields);
      setSubmission({id:"",status:""});
    } catch (err: any) {
      setStepError(err?.message || "Could not update the application.");
    } finally {
      setStepBusy("");
    }
  };
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);

  const students = store.leads;
  const names: Record<string, string> = {};
  students.forEach((lead) => {
    names[lead.user_id] = displayName(lead.first_name, lead.last_name, lead.email);
  });

  // The server already returns only applications for this counselor's assigned
  // students. Avoid a second client-side assignment filter hiding a freshly
  // created application while the lead list catches up.
  const apps = store.applications || [];
  const events = store.application_events || [];
  const pendingCount = apps.filter((app) => needsReview(app.status)).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps
      .filter((app) => studentId === "all" || app.user_id === studentId)
      .filter((app) => {
        if (statusFilter === "all") return true;
        if (statusFilter === "needs_review") return needsReview(app.status);
        if (statusFilter === "closed") return !activeApplication(app.status);
        return activeApplication(app.status);
      })
      .filter((app) =>
        `${names[app.user_id] || ""} ${app.university_name} ${app.course_name}`.toLowerCase().includes(q),
      )
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }, [apps, studentId, statusFilter, query, names]);

  const reviewApp = apps.find((app) => app.id === reviewId) || null;

  const decide = async (status: "counselor_approved" | "returned") => {
    if (!reviewApp) return;
    setBusy(true);
    try {
      await setApplicationStatus(reviewApp.id, status, comments.trim());
      setReviewId(null);
      setComments("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Applications</h1>
          <p className="text-slate-600">
            Applications you start for your students (from Shortlists). Move each one through its steps here - approving internally does not send it to the university, and the student sees every change.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search student or university" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={statusFilter === item.id ? "primary" : "secondary"}
            onClick={() => setStatusFilter(item.id)}
          >
            {item.label}
            {item.id === "needs_review" && pendingCount > 0 ? ` (${pendingCount})` : ""}
          </Button>
        ))}
      </div>

      <div className="mb-4 max-w-xs">
        <Label>Student</Label>
        <Select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="all">All students</option>
          {students.map((lead) => (
            <option key={lead.user_id} value={lead.user_id}>
              {displayName(lead.first_name, lead.last_name, lead.email)}
            </option>
          ))}
        </Select>
      </div>

      {stepError ? <Card className="mb-3 border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{stepError}</Card> : null}
      <div className="space-y-3">
        {filtered.map((app) => (
          <Card key={app.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{app.university_name || "University"}</p>
                <p className="text-sm text-slate-600">{names[app.user_id] || "Student"}</p>
                <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                  <GraduationCap className="h-3.5 w-3.5" />
                  {app.course_name || "Course not set"}
                </p>
                {(app.city || app.country) && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                    <MapPin className="h-3 w-3" />
                    {[app.city, app.country].filter(Boolean).join(", ")}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-400">
                  {app.intake_term || "Intake not set"}
                  {app.created_at && !Number.isNaN(new Date(app.created_at).getTime())
                    ? ` · Started ${format(new Date(app.created_at), "MMM d, yyyy")}`
                    : ""}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {universitySubmitted(app) ? "Submitted to the university" : "Not yet submitted to the university"}
                  {app.submitted_at && !Number.isNaN(new Date(app.submitted_at).getTime()) ? ` on ${format(new Date(app.submitted_at), "MMM d, yyyy")}` : ""}
                </p>
                {app.notes && <p className="mt-2 text-sm text-slate-500">Student note: {app.notes}</p>}
                {app.counselor_comments && <p className="mt-1 text-sm text-slate-500">Your note: {app.counselor_comments}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge value={displayStatus(app.status)} />
                {!needsReview(app.status) && !["withdrawn","enrolled","offer_accepted"].includes(app.status) && app.status !== "returned" ? (
                  <Select
                    aria-label="Application step"
                    className="min-h-10 max-w-full w-full sm:w-auto py-2 pr-8 text-xs"
                    value={STEPS.some((step) => step.id === app.status) ? app.status : ""}
                    disabled={stepBusy === app.id}
                    onChange={e => {
                      const status = e.target.value;
                      if (!status) return;
                      if (status === "submitted_to_university" || status === "offer_received" || decisionNeedsReason(app.status, status)) {
                        setSubmission({id:app.id,status});
                      } else void moveTo(app.id,status);
                    }}
                  >
                    {!STEPS.some((step) => step.id === app.status) ? <option value="">Move to…</option> : null}
                    {STEPS.map((step) => (
                      <option key={step.id} value={step.id} disabled={NEEDS_SUBMISSION.has(step.id) && !universitySubmitted(app) && step.id !== app.status}>
                        {step.label}
                      </option>
                    ))}
                  </Select>
                ) : null}
                {app.status === "offer_received" && <>
                  <Badge value={offerAnswerText(app)} />
                  {app.reply_by && <time dateTime={app.reply_by}>{replyLabel(app.reply_by)}</time>}
                  <Button size="sm" variant="secondary" onClick={()=>setSubmission({id:app.id,status:app.status})}>Edit reply date</Button>
                </>}
                {submission.id === app.id && <form key={submission.status} className="flex flex-wrap items-end gap-2" onSubmit={e=>{
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  const text = (key:string) => String(form.get(key) || "").trim();
                  const fields: Parameters<typeof setApplicationStatus>[3] = {};
                  if (submission.status === "submitted_to_university") {
                    fields.course_name = applicationField(app.course_name) || applicationField(text("course"));
                    fields.intake_term = applicationField(text("intake"));
                    if (!fields.course_name || !fields.intake_term) return setStepError("Enter the course and intake.");
                  }
                  if (submission.status === "offer_received" && text("date") !== (app.reply_by || "")) {
                    fields.reply_by = text("date") || null;
                  }
                  if (form.has("note") && !text("note")) return setStepError("Enter a reason or submission reference.");
                  void moveTo(app.id,submission.status,text("note") || app.counselor_comments || "",fields);
                }}>
                  {submission.status === "submitted_to_university" && <>
                    {!applicationField(app.course_name) && <label>Course<Input name="course" required maxLength={200}/></label>}
                    <label>Intake<Input name="intake" required maxLength={40} defaultValue={applicationField(app.intake_term)}/></label>
                  </>}
                  {submission.status === "offer_received" && <label>Reply by (optional)
                    <Input type="date" name="date" defaultValue={app.reply_by || ""}
                      min={app.reply_by && app.reply_by < indiaDate() ? undefined : indiaDate()}
                      onInput={e=>{const field=e.currentTarget; field.min=field.value===app.reply_by?"":indiaDate();}} />
                  </label>}
                  {(decisionNeedsReason(app.status, submission.status) || submission.status === "submitted_to_university") &&
                    <label>{decisionNeedsReason(app.status, submission.status) ? "Reason for changing decision" : "University reference or submission note"}<Input name="note" required /></label>}
                  <Button disabled={Boolean(stepBusy)} type="submit">{submission.status === "submitted_to_university" ? "Confirm submission" : "Save"}</Button>
                  <Button type="button" variant="secondary" onClick={()=>setSubmission({id:"",status:""})}>Cancel</Button>
                </form>}
                <Badge value={`${app.priority_level || "medium"} priority`} />
                {needsReview(app.status) && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setReviewId(app.id);
                      setComments(app.counselor_comments || "");
                    }}
                  >
                    Review
                  </Button>
                )}
                {app.status === "returned" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setReviewId(app.id);
                      setComments(app.counselor_comments || "");
                    }}
                  >
                    Review again
                  </Button>
                )}
              </div>
            </div>
            <div className="mt-3 border-t border-slate-100 pt-2">
              <button
                type="button"
                className="text-xs font-semibold text-sky-700 hover:underline"
                onClick={() => setOpenJourney(openJourney === app.id ? null : app.id)}
              >
                {openJourney === app.id ? "Hide journey" : "Show journey"}
              </button>
              {openJourney === app.id ? (
                <ol className="relative ml-1.5 mt-3 border-l border-slate-200" data-testid="application-journey">
                  {buildTimeline(app, events).map((item) => (
                    <li key={item.id} className="relative pb-4 pl-6 last:pb-0">
                      <span className="absolute -left-[5px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                      <p className="text-sm font-semibold">{item.title}</p>
                      {item.detail ? <p className="mt-0.5 text-xs text-slate-500">{item.detail}</p> : null}
                      <p className="mt-0.5 text-xs text-slate-400">
                        {item.at && !Number.isNaN(new Date(item.at).getTime()) ? format(new Date(item.at), "MMM d, yyyy h:mm a") : "Date not recorded"} · {item.actorName}
                        {item.derived ? " · rebuilt from the application record" : ""}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </Card>
        ))}
        {filtered.length === 0 && (
          <Card className="p-12 text-center">
            <BookOpen className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <p className="font-semibold">{apps.length === 0 ? "No applications yet" : "No applications match this filter"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {apps.length === 0
                ? "Start one from Shortlists once a student has accepted a university. It then appears here and for the student."
                : "Try All, or pick a different student."}
            </p>
          </Card>
        )}
      </div>

      {reviewApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Card className="w-full max-w-lg p-6">
            <h2 className="text-lg font-bold">Review {reviewApp.university_name}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {names[reviewApp.user_id] || "Student"} · {reviewApp.course_name || "Course"}
            </p>
            <p className="mt-3 text-sm text-slate-600">Approving confirms the file with you. It does not send the application to the university.</p>
            <div className="mt-4">
              <Label>Note to student</Label>
              <Textarea value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Optional comment, especially if you return it" />
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setReviewId(null)}>Cancel</Button>
              <Button variant="danger" disabled={busy} onClick={() => void decide("returned")}>Return to student</Button>
              <Button disabled={busy} onClick={() => void decide("counselor_approved")}>Approve</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
