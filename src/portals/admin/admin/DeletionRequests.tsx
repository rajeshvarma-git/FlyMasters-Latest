import {useEffect,useState} from "react";
import {api} from "@admin/lib/api";

type RequestRow={name:string|null,email:string|null,id:string,requested_at:string,due_at:string,overdue:boolean};
export default function DeletionRequests(){
  const [rows,setRows]=useState<RequestRow[]>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const load=()=>api<RequestRow[]>("/config/deletion-requests").then(setRows).catch(()=>setMessage("Could not load requests. Super Admin access is required."));
  useEffect(()=>{void load();},[]);
  async function approve(id:string){
    if(!window.confirm("Permanently erase student data for request "+id+"? This cannot be undone.")) return;
    setBusy(true);
    try {
      const result=await api<{confirmed:boolean}>("/config/deletion-requests/"+id+"/approve",{method:"POST",body:{confirm:"DELETE"}});
      setMessage(result.confirmed?"Account deleted. Confirmation email sent.":"Account deleted. Confirmation email could not be sent.");
      await load();
    }catch{setMessage("Approval failed. Refresh the queue and check the request.");}
    finally{setBusy(false);}
  }
  return <section className="space-y-4">
    <h1 className="text-2xl font-bold">Deletion requests</h1>
    <p>Approve within 30 days. Approval permanently removes the student account and files.</p>
    <button disabled={busy} className="underline" onClick={()=>void load()}>Refresh</button>
    <p role="status">{message}</p>
    {rows?.length===0 && <p>No pending requests.</p>}
    {rows?.map(row=><article key={row.id} className={"rounded-xl border p-4 "+(row.overdue?"border-red-500 bg-red-50 text-red-800":"bg-white")}>
      <strong>{row.name || 'Name unavailable'}</strong>
      <p className="break-all">{row.email || 'Email unavailable'}</p>
      <p className="break-all">Request #{row.id}</p>
      <p>Received {new Date(row.requested_at).toLocaleString()}</p>
      <p>{row.overdue?"Overdue":"Due"} {new Date(row.due_at).toLocaleString()}</p>
      <button className="mt-2 rounded-lg bg-red-700 px-4 py-3 text-white" disabled={busy} onClick={()=>void approve(row.id)}>Approve permanent deletion</button>
    </article>)}
  </section>;
}
