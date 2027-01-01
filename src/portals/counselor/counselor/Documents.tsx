import {useDocumentWords} from "../../../shared/useDocumentWords";
import {api} from "@counselor/lib/api";
import {documentStatusLabel} from "../../../shared/documentStatus.mjs";
import FileViewer from "@shared/components/FileViewer";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Link, useSearchParams } from "react-router-dom";
import { ClipboardList, Eye, FileText, Search } from "lucide-react";
import { useAuth } from "@counselor/context/AuthContext";
import { displayName } from "@counselor/lib/utils";
import { fetchDocumentFile, setDocumentStatus, useLocalStore } from "@counselor/lib/store";
import { Badge } from "@counselor/components/ui/Badge";
import { Button } from "@counselor/components/ui/Button";
import { Card } from "@counselor/components/ui/Card";
import { Input, Label, Select } from "@counselor/components/ui/Field";
import { countriesLabel } from "@counselor/lib/countriesLabel";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "uploaded", label: documentStatusLabel("uploaded") },
  { id: "approved", label: documentStatusLabel("approved") },
  { id: "rejected", label: documentStatusLabel("rejected") },
];

function isPending(status: string) {
  return status === "uploaded" || status === "pending";
}

function displayStatus(status: string) {
  if (isPending(status)) return "needs review";
  return status;
}

export default function Documents() {
  const { user } = useAuth();
  const store = useLocalStore();
  const fileWord=useDocumentWords(store.documents,api);
  const [query, setQuery] = useState("");
  const [params] = useSearchParams();
  const selected = params.get("student");
  const [studentId, setStudentId] = useState(selected || "all");
  useEffect(()=>{
    setStudentId(selected || "all");
    if (selected) { setStatusFilter("all"); setQuery(""); }
  },[selected]);
  const [statusFilter, setStatusFilter] = useState("uploaded");
  const [reviewId, setReviewId] = useState<string | null>(null);

  const students = store.leads.filter((lead) => lead.assigned_counselor_id === user?.id);
  const studentIds = new Set([
    ...students.map((lead) => lead.user_id),
    ...store.conversations.filter((item) => item.counselor_id === user?.id).map((item) => item.student_id),
  ]);
  const names: Record<string, string> = {};
  students.forEach((lead) => {
    names[lead.user_id] = displayName(lead.first_name, lead.last_name, lead.email);
  });

  const docs = store.documents.filter((doc) => studentIds.has(doc.user_id) && !doc.archived);
  const pendingCount = docs.filter((doc) => isPending(doc.status)).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs
      .filter((doc) => studentId === "all" || doc.user_id === studentId)
      .filter((doc) => {
        if (statusFilter === "all") return true;
        if (statusFilter === "uploaded") return isPending(doc.status);
        return doc.status === statusFilter;
      })
      .filter((doc) =>
        `${names[doc.user_id] || ""} ${doc.document_type} ${doc.file_name}`.toLowerCase().includes(q),
      )
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }, [docs, studentId, statusFilter, query, names]);

  const oldVersion = docs.flatMap((doc) => (doc.versions || []).map((v) => ({ doc, v }))).find((x) => x.v.id === reviewId);
  const viewer = (doc: typeof docs[number]) => ({ id: doc.id, title: doc.document_type, person: names[doc.user_id] || "Student", fileName: doc.file_name, canReview: isPending(doc.status) });
  const shown = oldVersion
    ? [{ ...viewer(oldVersion.doc), id: oldVersion.v.id, title: `${oldVersion.doc.document_type}, earlier version`, fileName: oldVersion.v.file_name, canReview: false }]
    : filtered.map(viewer);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Documents</h1>
          <p className="text-slate-600">Files students upload are sent here. Review, then approve or reject.</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <Link to="/documents/setup">
            <Button variant="secondary">
              <ClipboardList className="h-4 w-4" /> Set up
            </Button>
          </Link>
          <div className="relative w-full max-w-xs sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder="Search student or file" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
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
            {item.id === "uploaded" && pendingCount > 0 ? ` (${pendingCount})` : ""}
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

      <div className="space-y-3">
        {filtered.map((doc) => (
          <Card key={doc.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{doc.document_type} · {countriesLabel(doc.countries)}</p>
                {!!doc.versions?.length && <details className="mt-2 text-sm">
                  <summary>Earlier versions ({doc.versions.length})</summary>
                  {doc.versions.map(v=><div key={v.id} className="py-2">
                    <button className="underline" onClick={()=>setReviewId(v.id)}>{v.file_name}</button> · {fileWord(v.status)}
                    <p>{v.admin_comments}</p>
                    <p>Uploaded {new Date(v.created_at).toLocaleString()}{v.reviewed_at && " · Reviewed "+new Date(v.reviewed_at).toLocaleString()}</p>
                  </div>)}
                </details>}
                <p className="text-sm text-slate-600">{names[doc.user_id] || "Student"} · {doc.file_name}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {doc.created_at && !Number.isNaN(new Date(doc.created_at).getTime())
                    ? `Submitted ${format(new Date(doc.created_at), "MMM d, yyyy HH:mm")}`
                    : "Submitted"}
                </p>
                {doc.admin_comments && (
                  <p className="mt-2 text-sm text-slate-500">Note: {doc.admin_comments}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge value={displayStatus(doc.status)} className="normal-case">{fileWord(doc.status)}</Badge>
                <Button size="sm" variant={isPending(doc.status) ? "primary" : "secondary"} onClick={() => setReviewId(doc.id)}>
                  <Eye className="h-4 w-4" /> {isPending(doc.status) ? "Review" : "View"}
                </Button>
              </div>
            </div>
          </Card>
        ))}
        {filtered.length === 0 && (
          <Card className="p-12 text-center">
            <FileText className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <p className="font-semibold">{docs.length === 0 ? "No student documents yet" : "No files match this filter"}</p>
            <p className="mt-1 text-sm text-slate-500">
              {docs.length === 0
                ? "Set up required document types first, then ask students to upload at Student Portal → Documents."
                : "Try All, or pick a different student."}
            </p>
            {docs.length === 0 && (
              <Link to="/documents/setup" className="mt-4 inline-block">
                <Button>
                  <ClipboardList className="h-4 w-4" /> Set up documents
                </Button>
              </Link>
            )}
          </Card>
        )}
      </div>

      {reviewId && shown.some((file) => file.id === reviewId) && (
        <FileViewer
          files={shown}
          startId={reviewId}
          open={fetchDocumentFile}
          reasons={() => api<{ reasons: { id: string; label: string; body: string }[] }>("/config/reasons?kind=rejection").then((data) => data.reasons)}
          decide={(id, status, note) => setDocumentStatus(id, status, note, docs.find((doc) => doc.id === id)?.file_path)}
          onClose={() => setReviewId(null)}
        />
      )}
    </div>
  );
}
