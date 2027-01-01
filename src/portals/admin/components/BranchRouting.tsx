import {useEffect,useState} from "react";
import {api} from "@admin/lib/api";
import {refreshStore,useAdminStore} from "@admin/lib/store";
import {DeclineReason,TransferRecords} from "@admin/components/TransferRecords";
import {useAuth} from "@admin/context/AuthContext";

type Item={id:string;branch_id?:string|null;home_city?:string|null};
type Branch={id:string;name:string;city:string;is_head_office:boolean};
type Queue={branches:Branch[];review:boolean;records:(Item & {name:string;source:string;created_at:string;suggested:string;review_only?:boolean;matches?:{id:string;name:string;phone?:string;email?:string}[];phone?:string;email?:string;enquiries?:{created_at:string;message:string;country:string;level:string}[]})[]};
const key=(city?:string|null)=>city?.replace(/\s/g,"").toLowerCase()||"";
function useRouting(banner=false){
  const {user}=useAuth();
  const [state,setState]=useState<Queue>();
  const [error,setError]=useState("");
  const load=()=>api<Queue>("/branch-routing"+(banner?"?summary=1":"")).then(data=>{setError("");setState(data)}).catch(()=>setError("Could not load branch routing."));
  useEffect(()=>{if(user && (banner?user.role==="super_admin":["admin","branch_head","super_admin"].includes(user.role)))void load()},[user?.id,banner]);
  return {state,load,error,user};
}
function Actions({record,branches,done,review=false}:{record:Item;branches:Branch[];done:()=>Promise<unknown>;review?:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const ordered=branches.filter(b=>b.id!==record.branch_id).sort((a,b)=>
    Number(key(b.city)===key(record.home_city))-Number(key(a.city)===key(record.home_city)));
  const [sent,setSent]=useState(false);
  const save=async(body:object)=>{
    if(busy)return;
    setBusy(true);setError("");
    try{
      const result=await api<{pending?:boolean}>("/leads/"+record.id+"/branch",{method:"POST",body});
      setSent(Boolean(result.pending));
      await done();
    }
    catch(e){setError(e instanceof Error?e.message:"Could not change branch.")}
    finally{setBusy(false)}
  };
  if(sent)return <p role="status">Transfer requested. The current branch stays in place until approval.</p>;
  return <div className="space-y-2 text-sm">
    {review && branches.some(b=>b.is_head_office) && <button type="button" className="text-sky-700" disabled={busy} onClick={()=>void save({keep:true})}>Keep in Head Office</button>}
    {ordered.length>0 && <details><summary className="cursor-pointer text-sky-700">{review?"Move to branch":"Change branch"}</summary>
      <form className="flex flex-wrap gap-2 py-2" onSubmit={e=>{e.preventDefault();void save(Object.fromEntries(new FormData(e.currentTarget)))}}>
        <select required name="branchId" aria-label="Destination branch" className="max-w-full rounded border p-2">
          <option value="">Choose branch</option>{ordered.map(b=><option key={b.id} value={b.id}>{b.name} · {b.city}{b.is_head_office?" (Head Office)":""}</option>)}
        </select>
        <input required name="reason" aria-label="Reason" placeholder="Reason for move" className="min-w-0 rounded border p-2"/>
        <button disabled={busy} className="rounded bg-sky-700 px-3 py-2 text-white">{review || !record.branch_id ? "Place in branch" : "Change branch"}</button>
      </form></details>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>
}
export function ChangeBranch({record}:{record:Item}){
  const {state,error,user}=useRouting();
  if(!state)return error?<p role="alert">{error}</p>:null;
  return <div className="my-2">{state.branches.find(b=>b.id===record.branch_id)?.name || (record.branch_id?"Current branch":"Move this student to a branch first")}
    <Actions record={record} branches={state.branches.filter(b=>user?.role!=="branch_head"||b.is_head_office)} done={refreshStore}/></div>
}
function ContactReview({record,done}:{record:Queue["records"][number];done:()=>Promise<unknown>}){
  const [leadId,setLeadId]=useState("");
  const [reason,setReason]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const close=async(action:"link"|"dismiss")=>{
    if(busy)return;
    setBusy(true);
    setError("");
    try {
      await api("/contact-reviews/"+encodeURIComponent(record.id),{
        method:"POST",body:action==="link"?{action,leadId}:{action,reason:reason.trim()}
      });
      await done();
    } catch(e) {
      setError(e instanceof Error?e.message:"Could not close the enquiry. Try again.");
    } finally {setBusy(false)}
  };
  return <fieldset disabled={busy} className="mt-2 min-w-0 space-y-3">
    <legend className="break-words">{record.phone} · {record.email}</legend>
    {record.matches?.length ? <div className="flex flex-wrap gap-2">
      <select aria-label="Matching person" value={leadId} onChange={e=>setLeadId(e.target.value)} className="max-w-full rounded border p-2">
        <option value="">Choose a match</option>
        {record.matches.map(m=><option key={m.id} value={m.id}>{[m.name,m.phone,m.email].filter(Boolean).join(" · ")}</option>)}
      </select>
      <button type="button" className="rounded bg-blue-700 px-3 py-2 text-white disabled:opacity-50" disabled={!leadId}
        onClick={()=>void close("link")}>Link to this person</button>
    </div> : <p>No matching person in your branches. Ask Super Admin to review.</p>}
    <div className="flex flex-wrap gap-2">
      <input aria-label="Reason for dismissal" placeholder="Reason for dismissal" className="min-w-0 rounded border p-2"
        maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>
      <button type="button" className="rounded border px-3 py-2 disabled:opacity-50" disabled={!reason.trim()}
        onClick={()=>void close("dismiss")}>Dismiss</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}

export function RoutingPanel({bannerOnly=false}:{bannerOnly?:boolean}){
  const {state,error,user,load}=useRouting(bannerOnly);
  if(bannerOnly && (user?.role==="branch_head" || user?.role==="super_admin"))return <>
    {user.role==="super_admin" && state && !state.branches.some(b=>b.is_head_office) && <a href="/admin/branches">Choose your Head Office branch</a>}

  </>;
  if(!state?.review)return error?<p role="alert">{error}</p>:null;
  return <>
    {error && <p role="alert">{error}</p>}
    {user?.role==="super_admin" && !state.branches.some(b=>b.is_head_office) && <a href="/admin/branches" className="mb-3 block rounded bg-amber-100 p-3">Choose your Head Office branch</a>}
    {!bannerOnly && <details className="rounded border bg-white p-4"><summary className="cursor-pointer font-semibold">To route ({state.records.length})</summary>
      {state.records.map(r=><article key={r.id} className="border-t py-3">
        <strong>{r.name||"Unnamed record"}</strong> · {r.source||"Default"} · {r.home_city||"City unknown"} · {new Date(r.created_at).toLocaleDateString()}
        {r.enquiries?.map((e,i)=><p key={i}>{new Date(e.created_at).toLocaleString()} · {e.country} {e.level} {e.message}</p>)}
        {r.review_only ? <ContactReview record={r} done={load}/> : <>
        <p>Suggested branch · {r.suggested||"No unique match"}</p>
        <Actions record={r} branches={state.branches} done={load} review/>
        </>}
      </article>)}
    </details>}
  </>
}

type Move={lead_ids?:string[];requested_by?:string;requested_by_name?:string|null;id:string;source_name:string;destination_name:string;count:number;reason:string;status:string;decided_at?:string};
export function Handovers({children}:{children:React.ReactNode}){
  const {user}=useAuth();
  const review=user?.role==="branch_head";
  const enabled=review || user?.role==="super_admin";
  const [items,setItems]=useState<Move[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [declining,setDeclining]=useState("");
  const store=useAdminStore();
  const load=async()=>{
    try{
      const {items}=await api<{items:Move[]}>("/super/transfer-requests?status=all");
      setItems(items);
    }catch{setError("Could not load handovers.")}
  };
  useEffect(()=>{if(enabled) void load()},[enabled]);
  const decide=async(id:string,accept:boolean,note="")=>{
    if(busy)return;
    setBusy(true);setError("");
    try{
      await api("/super/transfer-requests/"+encodeURIComponent(id)+"/decide",{method:"POST",body:{accept,note}});
      setDeclining("");
      await refreshStore();
    }catch(e){setError(e instanceof Error?e.message:"Could not save decision.")}
    finally{await load();setBusy(false)}
  };
  const visible=enabled ? items : [];
  const pending=visible.filter(r=>r.status==="pending");
  const recent=visible.filter(r=>r.status==="accepted").sort((a,b)=>String(b.decided_at).localeCompare(String(a.decided_at))).slice(0,10);
  if(!children && !visible.length && !error)return null;
  return <details id="handovers" open={review && pending.length>0 ? true : undefined} className="my-3 rounded border bg-white p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Recent assignments and handovers{enabled && " · "+pending.length+" pending"}</summary>
    {error && <p role="alert">{error}</p>}
    {!review && pending.length>0 && <a className="underline" href="/admin/controls?tab=approvals">Review requests</a>}
    {[...(review?pending:[]),...recent].map(item=><article key={item.id} className="border-t py-2">
      {item.source_name} → {item.destination_name} · {item.count} · {item.status}
      <TransferRecords request={item} leads={store.leads} users={store.users}/>
      {item.status==="pending" && <><p>Reason: {item.reason}</p>
        <button disabled={busy} className="p-3 text-green-800" onClick={()=>void decide(item.id,true)}>Approve</button>
        <button disabled={busy || declining===item.id} className="p-3 text-red-800" onClick={()=>setDeclining(item.id)}>Decline</button>
        {declining===item.id && <DeclineReason busy={busy} onDecline={reason=>void decide(item.id,false,reason)} onCancel={()=>setDeclining("")}/>}</>}
    </article>)}
    {children}
  </details>
}
