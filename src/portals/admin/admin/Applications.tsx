import { applicationField } from "@shared/applicationFields.mjs";
import { replyLabel } from "@shared/documentDue.mjs";
import { activeApplication, applicationFilter, STATUS_INFO, offerAnswerText } from "@shared/applicationJourney";
import { useAuth } from "@admin/context/AuthContext";
import { buildTimeline, decisionNeedsReason, statusInfo } from "@shared/applicationJourney";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { BookOpen } from "lucide-react";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import { applicationCounselorLabel, personName } from "@admin/lib/utils";
import { Badge } from "@admin/components/ui/Badge";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Input, Label, Select, Textarea } from "@admin/components/ui/Field";

function needsReview(status: string) {
  return status === "pending_counselor" || status === "submitted";
}

export default function Applications() {
  const store = useAdminStore();
  const { user } = useAuth();
  const canUpdate = user?.role === "admin" || user?.role === "super_admin";
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [searchParams] = useSearchParams();
  // A link (the dashboard's "Applications to review" tile) can open a given view.
  const [statusFilter, setStatusFilter] = useState(() =>
    applicationFilter(searchParams.get("status")),
  );
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [course,setCourse] = useState("");
  const [intake,setIntake] = useState("");
  const [comments, setComments] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.applications
      .filter((app) => {
        if (statusFilter === "active") return activeApplication(app.status);
        if (statusFilter === "all") return true;
        if (statusFilter === "needs_review") return needsReview(app.status);
        return app.status === statusFilter;
      })
      .filter((app) => `${personName(store.leads, app.user_id)} ${app.university_name} ${app.course_name}`.toLowerCase().includes(q))
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }, [store.applications, store.leads, query, statusFilter]);

  const counselorOf = (app: (typeof store.applications)[number]) => applicationCounselorLabel(store.counselors, store.leads, app);

  const reviewApp = store.applications.find((app) => app.id === reviewId) || null;

  const decide = async (status: string) => {
    if (!reviewApp) return;
    if (decisionNeedsReason(reviewApp.status, status) && !comments.trim()) return setError("Enter a reason for changing the decision.");
    if (status === "submitted_to_university" && (!applicationField(course) || !applicationField(intake) || !comments.trim())) {
      return setError("Enter the course, intake and university reference or note.");
    }
    setBusy(true);
    setError("");
    try {
      await api(`/applications/${reviewApp.id}`, { method: "PATCH", body: { status, comments: comments.trim(), ...(status === "submitted_to_university" ? {course_name:course, intake_term:intake} : {}) } });
      setReviewId(null);
      setComments("");
      await refreshStore();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the application.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <BookOpen className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Applications</h1>
          <p className="text-slate-600">Track applications started by the assigned counselor.</p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="max-w-sm" placeholder="Search applications..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="active">All active</option>
          <option value="needs_review">Needs review</option>
          {Object.entries(STATUS_INFO).filter(([key])=>key !== "enrolled" && !needsReview(key)).map(([key,info])=>
            <option key={key} value={key}>{info.label}</option>)}
          <option value="all">All</option>
        </Select>
        <span aria-live="polite">{filtered.length} results</span>
      </div>
      <div className="grid gap-3">
        {filtered.map((app) => (
          <Card key={app.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{app.university_name} — {app.course_name} {app.status === "offer_received" && [replyLabel(app.reply_by), offerAnswerText(app)].filter(Boolean).join(" · ")}</p>
                <p className="text-sm text-slate-500">{personName(store.leads, app.user_id)} · Counselor: <span className="font-medium text-slate-700">{counselorOf(app)}</span> · {app.country} {app.intake_term && `· ${app.intake_term}`}</p>
                {app.created_at && <p className="text-xs text-slate-400">{format(new Date(app.created_at), "PP p")}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge value={needsReview(app.status) ? "needs review" : app.status} />
                {(canUpdate || (user?.role === "branch_head" && needsReview(app.status))) && !["withdrawn","enrolled"].includes(app.status) && <Button size="sm" onClick={() => { setReviewId(app.id); setCourse(applicationField(app.course_name)); setIntake(applicationField(app.intake_term)); setComments(""); setError(""); }}>Review</Button>}
              </div>
            </div>
            <details className="mt-3 text-sm">
              <summary>Application history</summary>
              {buildTimeline(app, store.applicationEvents || []).map(event => (
                <p key={event.id}>{event.at && format(new Date(event.at), "PP p")} · {event.actorName} · {event.title} {event.detail}</p>
              ))}
            </details>
            {reviewApp?.id === app.id && (
              <div className="mt-4 border-t pt-4">
                {app.notes && <p className="mb-3 text-sm text-slate-600">Student notes: {app.notes}</p>}
                {canUpdate && app.status !== "submitted_to_university" && <>
                  {!applicationField(app.course_name) && <label>Course for submission<Input maxLength={200} value={course} onChange={e=>setCourse(e.target.value)} /></label>}
                  <label>Intake for submission<Input maxLength={40} value={intake} onChange={e=>setIntake(e.target.value)} /></label>
                </>}
                <Label>{app.status === "rejected" ? "Reason for changing decision (required)" : app.status.startsWith("offer_") ? "Note (a reason is required to undo an offer)" : "Internal note or university reference for submission"}</Label>
                <Textarea value={comments} onChange={(e) => setComments(e.target.value)} />
                {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {canUpdate && ["submitted_to_university","waitlisted","offer_received","offer_accepted","rejected","withdrawn"].filter(status => status !== app.status).map(status =>
                    <Button key={status} disabled={busy} onClick={() => void decide(status)}>{statusInfo(status).label}</Button>
                  )}
                  {needsReview(app.status) && <Button disabled={busy} onClick={() => void decide("counselor_approved")}>Approve</Button>}
                  {needsReview(app.status) && <Button variant="danger" disabled={busy} onClick={() => void decide("returned")}>Return</Button>}
                  <Button variant="ghost" onClick={() => setReviewId(null)}>Cancel</Button>
                </div>
              </div>
            )}
          </Card>
        ))}
        {filtered.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">No applications in this view.</Card>}
      </div>
    </div>
  );
}
