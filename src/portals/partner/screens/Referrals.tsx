import { LoadFailure, ScreenLoading } from "@shared/ScreenState";
import { useEffect, useState } from "react";
import { api, type Referral } from "@partner/lib/api";
export default function Referrals() {
  const [failed,setFailed]=useState(false);
  const [rows, setRows] = useState<Referral[]>([]);
  const [statusVisible, setStatusVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  // Kept in step with the Fly Masters team's work without a Refresh button: reloads every 30 s while visible.
  useEffect(() => {
    const load = () => api<{ referrals: Referral[]; statusVisible: boolean }>("/referrals")
      .then((d) => {
        setFailed(false);
        setRows(d.referrals);
        setStatusVisible(d.statusVisible);
      })
      .catch(()=>setFailed(true))
      .finally(() => setLoading(false));
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load().catch(() => undefined); }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading) return <ScreenLoading/>;
  if (failed) return <LoadFailure message="Could not load referrals."/>;

  return (
    <div>
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-baseline gap-2 border-b border-slate-100 px-5 py-4">
        <h1 className="font-semibold text-navy-900">Students you referred</h1>
        <span className="text-sm text-slate-500">{rows.length} total</span>
        {!statusVisible && rows.length > 0 ? (
          <span className="ml-auto text-xs text-slate-500">
            Progress updates are switched off for your account — ask the Fly Masters team to enable them.
          </span>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          No referrals yet. Share your link or your code and they will appear here.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-5 py-2">Student</th>
              {statusVisible && <th className="px-5 py-2">Overall stage</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row,index) => (
              <tr key={index} className="border-b border-slate-50">
                <td className="px-5 py-3 font-medium">{row.name}</td>
                {statusVisible && <td className="px-5 py-3">{row.stage}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
    </div>
  );
}
