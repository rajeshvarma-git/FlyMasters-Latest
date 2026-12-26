import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { askedBy, transferRecords, type TransferLike } from "@admin/lib/transferPeople";

type Props = {
  request: TransferLike;
  leads: Parameters<typeof transferRecords>[1];
  users: Parameters<typeof askedBy>[1];
};

/** Who a transfer request moves, each linked to their record, and who asked for it. */
export function TransferRecords({ request, leads, users }: Props) {
  const records = transferRecords(request, leads);
  return (
    <div className="mt-1 text-sm text-slate-700">
      {records.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {records.map((record) => (
            <li key={record.id}>
              {record.href
                ? <Link className="font-medium text-sky-800 underline" to={record.href}>{record.name}</Link>
                : <span className="text-slate-500">{record.name}</span>}
              {record.href && <span className="text-slate-500"> ({record.student ? "student" : "lead"})</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-xs text-slate-500">Asked by {askedBy(request, users)}</p>
    </div>
  );
}

/** The reason for declining, typed on the page. The reason is optional; Cancel leaves the request waiting. */
export function DeclineReason({ busy, onDecline, onCancel }: { busy: boolean; onDecline: (reason: string) => void; onCancel: () => void }) {
  const id = useId();
  const [reason, setReason] = useState("");
  return (
    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">Reason for declining (optional)</label>
      <textarea id={id} rows={2} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)}
        className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => onDecline(reason.trim())}
          className="min-h-[44px] rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Decline request</button>
        <button type="button" disabled={busy} onClick={onCancel}
          className="min-h-[44px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50">Cancel</button>
      </div>
    </div>
  );
}
