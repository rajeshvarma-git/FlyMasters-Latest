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
