import {actorWork} from "@admin/lib/actorActivity";
import { ChevronRight, Shield } from "lucide-react";
import { Link } from "react-router-dom";
import { useAdminStore } from "@admin/lib/store";
import { counselorOwns, displayName, initials, isConvertedStudent, studentOwns } from "@admin/lib/utils";
import { Badge } from "@admin/components/ui/Badge";
import { Card } from "@admin/components/ui/Card";

export default function Counselors({ hideHeader = false }: { hideHeader?: boolean }) {
  const store = useAdminStore();

  return (
    <div>
      {!hideHeader && (
        <div className="mb-6 flex items-center gap-3">
          <Shield className="h-6 w-6 text-sky-500" />
          <div>
            <h1 className="text-2xl font-bold">Counselors</h1>
            <p className="text-slate-600">
              Country specialists for students and open leads. Open a counselor to see their students, conversations,
              and documents.
            </p>
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        {store.counselors.filter((counselor) => counselor.is_active !== false).map((counselor) => {
          const assigned = store.leads.filter((lead) => counselorOwns(counselor, lead.assigned_counselor_id));
          const students = assigned.filter((lead) => isConvertedStudent(lead));
          const work=actorWork(store.leads,counselor);
          const leads = assigned.filter((lead) => !isConvertedStudent(lead));
          const pending = store.documents.filter(
            (doc) =>
              !doc.archived &&
              (doc.status === "uploaded" || doc.status === "pending") &&
              students.some((student) => studentOwns(student, doc.user_id)),
          ).length;
          const countries = counselor.specializations || [];

          return (
            <Link
              key={counselor.id}
              to={`/counselors/${counselor.id}`}
              className="flex items-center gap-4 border-b border-slate-100 px-5 py-4 transition last:border-b-0 hover:bg-slate-50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-sm font-bold text-white">
                {initials(counselor.first_name, counselor.last_name, counselor.email)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {displayName(counselor.first_name, counselor.last_name, counselor.email)}
                </span>
                <span className="block text-sm text-slate-500">
                  {counselor.email} · {counselor.phone || "No phone"}
                </span>
                <span className="mt-1 block text-xs text-slate-400">
                  {students.length} student{students.length === 1 ? "" : "s"}
                  {" · "}
                  {leads.length} lead{leads.length === 1 ? "" : "s"} · {work.handled} handled · {work.calls.length} calls · {work.converted.length} converted
                  {pending > 0 && ` · ${pending} document${pending === 1 ? "" : "s"} to review`}
                  {countries.length ? ` · ${countries.join(", ")}` : " · No country set"}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {pending > 0 && (
                  <span className="flex items-center gap-1">
                    <Badge value="uploaded" className="normal-case" />
                    <span className="text-xs text-slate-600">{pending} to review</span>
                  </span>
                )}
                <Badge value={countries.length ? "assigned" : "pending"} className="normal-case" />
                <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
              </span>
            </Link>
          );
        })}
        {store.counselors.filter((counselor) => counselor.is_active !== false).length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">
            No counselors yet. Create one from Users with role Counselor, or sign up on the counselor portal — both
            appear here.
          </p>
        )}
      </Card>
    </div>
  );
}