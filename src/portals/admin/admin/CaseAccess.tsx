import { useEffect, useState } from "react";
import { api } from "@admin/lib/api";
import { useAuth } from "@admin/context/AuthContext";

type Entry = { id:string; reference:string; branch:string; origin:string; requester?:string; lead?:string;
  state:string; expires_at?:string; reason:string };
type Match = { id:string; masked:string; branch:string; status:string };
type Summary = { masked:string; status:string; stage?:string; field?:string; countries?:string[] };
const call = <T,>(action:string, data:object={}) =>
  api<T>("/case-access",{method:"POST",body:{action,...data}});
const button = "rounded-lg bg-sky-700 px-3 py-2 text-white disabled:opacity-50";
const input = "min-w-0 flex-1 rounded-lg border p-2";

export default function CaseAccess() {
  const {user} = useAuth();
  const root = user?.role==="super_admin";
  const [enabled,setEnabled] = useState(false);
  useEffect(()=>{
    if(user?.role==="admin") void api<{adminScopeEnforced:boolean}>("/branches")
      .then(data=>setEnabled(data.adminScopeEnforced)).catch(()=>setEnabled(false));
  },[user?.role]);
  if (!root && !(enabled && user?.role==="admin")) return null;
  return <Panel key={user?.id} root={root}/>;
}

function Panel({root}:{root:boolean}) {
  const [rows,setRows] = useState<Entry[]>([]);
  const [hit,setHit] = useState<Match>();
  const [query,setQuery] = useState("");
  const [reasons,setReasons] = useState<Record<string,string>>({});
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [detail,setDetail] = useState<{id:string; value:Summary}>();
  useEffect(()=>{
    if (!detail) return;
    const until = rows.find(row=>row.id===detail.id)?.expires_at;
    const timer = window.setTimeout(()=>setDetail(undefined),Math.min(60000,Date.parse(until || "")-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[detail,rows]);
  async function run(action:string,id?:string) {
    setBusy(true);
    setError("");
    setDetail(undefined);
    try {
      if(action==="search") {
        setHit(undefined);
        setHit(await call<Match>(action,{query}));
      } else if(action==="read" && id) {
        setDetail({id,value:await call<Summary>(action,{id})});
      } else {
        if(action!=="list") {
          await call(action,{id,reason:reasons[id!]});
          setReasons(previous=>({...previous,[id!]:""}));
          setHit(undefined);
          setQuery("");
        }
        setRows((await call<{rows:Entry[]}>("list")).rows);
      }
    } catch(e) {
      setError(e instanceof Error ? e.message : "Please refresh and try again.");
    } finally { setBusy(false); }
  }
  const reasonInput = (id:string) => <label className="block">{root?"Decision reason":"Why do you need access?"}
    <input className={input+" mt-1 block w-full"} maxLength={500} value={reasons[id] || ""}
      onChange={e=>setReasons({...reasons,[id]:e.target.value})}/>
  </label>;
  return <details className="mb-5 rounded-xl border bg-white p-4 text-sm"
    onToggle={e=>{if(e.currentTarget.open) void run("list"); else setDetail(undefined);}}>
    <summary className="cursor-pointer font-semibold text-sky-800">Cross-branch {root?"access requests":"search and requests"}</summary>
    <fieldset disabled={busy} className="mt-3 space-y-3">
      <p>Approval allows 24 hours of read-only access to study preferences and case stage. Ownership stays with the original branch.</p>
      {!root && <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void run("search");}}>
        <input className={input} aria-label="Exact phone, email or student ID" placeholder="Exact phone, email or student ID" required
          value={query} onChange={e=>{setHit(undefined);setQuery(e.target.value);}}/>
        <button className={button}>Search other branches</button>
      </form>}
      {hit && reasonInput(hit.id)}
      {hit && <div className="flex flex-wrap items-center gap-3">{hit.masked} · {hit.branch} · {hit.status}
        <button className={button} disabled={!reasons[hit.id]?.trim()} onClick={()=>run("request",hit.id)}>Request access</button>
      </div>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <button className="font-medium text-sky-800 underline" onClick={()=>run("list")}>Refresh requests</button>
      {!rows.length && !busy && <p>No requests to show.</p>}
      {rows.map(row=><div key={row.id} className="space-y-2 border-t pt-3">
        <strong>{row.reference} · {row.origin} → {row.branch} · {row.state}</strong>
        {root && <p className="break-all">{row.requester} · Case {row.lead}</p>}
        <p className="break-words">{row.reason}</p>
        {row.state==="approved" && row.expires_at && <p>Expires {new Date(row.expires_at).toLocaleString()}</p>}
        {root && ["approved","pending"].includes(row.state) && reasonInput(row.id)}
        <div className="flex flex-wrap gap-2">
          {root && (row.state==="pending"?["approve","deny"]:row.state==="approved"?["revoke"]:[]).map(action=>
            <button key={action} disabled={!reasons[row.id]?.trim()} className={button+" capitalize"} onClick={()=>run(action,row.id)}>{action}</button>)}
          {!root && row.state==="approved" && <button className={button} onClick={()=>run("read",row.id)}>View summary</button>}
        </div>
        {detail?.id===row.id && <p className="rounded bg-sky-50 p-3">{[detail.value.masked,detail.value.status,detail.value.stage,
          detail.value.field,Array.isArray(detail.value.countries) && detail.value.countries.join(", ")].filter(Boolean).join(" · ")}</p>}
      </div>)}
    </fieldset>
  </details>;
}
