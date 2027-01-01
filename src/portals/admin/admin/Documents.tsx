import {useDocumentWords} from "../../../shared/useDocumentWords";
import {documentStatusLabel} from "../../../shared/documentStatus.mjs";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { Eye, FileText } from "lucide-react";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import { personName } from "@admin/lib/utils";
import { Badge } from "@admin/components/ui/Badge";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Input, Select } from "@admin/components/ui/Field";
import FileViewer from "@shared/components/FileViewer";

function isPending(status: string) {
  return status === "uploaded" || status === "pending";
}

export default function Documents() {
  const store = useAdminStore();
  const fileWord=useDocumentWords(store.documents,api);
  const [query, setQuery] = useState("");
  const [searchParams] = useSearchParams();
  // A link (the dashboard's "Docs to review" tile) can open a given view.
  const [statusFilter, setStatusFilter] = useState(() =>
    ["uploaded", "approved", "rejected", "all"].includes(searchParams.get("status") || "") ? String(searchParams.get("status")) : "uploaded",
  );
  const [reviewId, setReviewId] = useState<string | null>(null);

  const docs = store.documents.filter((doc) => !doc.archived);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs
      .filter((doc) => {
        if (statusFilter === "all") return true;
        if (statusFilter === "uploaded") return isPending(doc.status);
        return doc.status === statusFilter;
      })
      .filter((doc) => `${personName(store.leads, doc.user_id)} ${doc.document_type} ${doc.file_name}`.toLowerCase().includes(q))
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  }, [docs, statusFilter, query, store.leads]);

  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <FileText className="h-6 w-6 text-sky-500" />
        <div>
          <h1 className="text-2xl font-bold">Documents to review</h1>
          <p className="text-slate-600">Approve or reject uploads from the student portal.</p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <Input className="max-w-sm" placeholder="Search documents..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="uploaded">{documentStatusLabel("uploaded")}</option>
          <option value="approved">{documentStatusLabel("approved")}</option>
          <option value="rejected">{documentStatusLabel("rejected")}</option>
          <option value="all">All</option>
        </Select>
      </div>
      <div className="grid gap-3">
        {filtered.map((doc) => (
          <Card key={doc.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{doc.document_type || "Document"}</p>
                <p className="text-sm text-slate-500">{personName(store.leads, doc.user_id)} · {doc.file_name}</p>
                {doc.created_at && <p className="text-xs text-slate-400">{format(new Date(doc.created_at), "PP p")}</p>}
              </div>
              <div className="flex items-center gap-2">
                <Badge value={isPending(doc.status) ? "needs review" : doc.status} className="normal-case">{fileWord(doc.status)}</Badge>
                <Button size="sm" variant={isPending(doc.status) ? "primary" : "secondary"} onClick={() => setReviewId(doc.id)}>
                  <Eye className="h-4 w-4" /> {isPending(doc.status) ? "Review" : "View"}
                </Button>
              </div>
            </div>
          </Card>
        ))}
        {filtered.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">No documents in this view.</Card>}
      </div>
      {reviewId && filtered.some((doc) => doc.id === reviewId) && (
        <FileViewer
          files={filtered.map((doc) => ({ id: doc.id, title: doc.document_type || "Document", person: personName(store.leads, doc.user_id), fileName: doc.file_name || "", canReview: isPending(doc.status) }))}
          startId={reviewId}
          open={(id) => api<{ fileName: string; dataUrl: string }>(`/documents/${id}/file`)}
          reasons={() => api<{ reasons: { id: string; label: string; body: string }[] }>("/config/reasons?kind=rejection").then((data) => data.reasons)}
          decide={async (id, status, note) => {
            await api(`/documents/${id}`, { method: "PATCH", body: { status, comments: note } });
            await refreshStore();
          }}
          onClose={() => setReviewId(null)}
        />
      )}
    </div>
  );
}
