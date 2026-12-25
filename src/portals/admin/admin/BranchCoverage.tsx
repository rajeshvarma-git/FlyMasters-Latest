import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@admin/context/AuthContext";
import { api } from "@admin/lib/api";
import { refreshStore } from "@admin/lib/store";

type Branch = {id:string; name:string; is_active:boolean};
type Coverage = {id:string; branch_name:string; role:string; absent:string; substitute:string;
  requested_by:string; reason:string; starts_at:string; ends_at:string; last_seen:string|null; status:string};
type List = {rows:Coverage[]; adminEnforced:boolean};
const call = <T,>(body:object) => api<T>("/branch-coverage",{method:"POST",body});
const input = "mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2";
const primary = "rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const format = (date:string)=>new Date(date).toLocaleString();

export default function BranchCoverage() {
  const {user}=useAuth();
  const root=user?.role==="super_admin";
  const permitted=root || user?.role==="admin" || user?.role==="branch_head";
  const [branches,setBranches]=useState<Branch[]>([]);
  const [list,setList]=useState<List>();
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [notes,setNotes]=useState<Record<string,string>>({});
  const load=useCallback(async()=>{
    if(!permitted) return;
    try {
      const [data,scope]=await Promise.all([call<List>({action:"list"}),api<{branches:Branch[]}>("/branches")]);
      setList(data);
      setBranches(scope.branches.filter(b=>b.is_active));
    } catch(e) { setError(e instanceof Error?e.message:"Could not load coverage."); }
  },[permitted]);
  useEffect(()=>{void load();},[load]);
  async function save(body:object,form?:HTMLFormElement) {
    setBusy(true); setError(""); setMessage("");
    try {
      const result=await call<{status:string}>(body);
      setMessage(result.status==="pending"?"Request sent to Super Admin. Access stays unchanged until approval.":"Coverage "+result.status+".");
      form?.reset();
      setNotes({});
      await refreshStore();
    } catch(e) {setError(e instanceof Error?e.message:"Could not update coverage.");}
    finally {await load(); setBusy(false);}
  }
  if(!permitted) return <p>Only branch managers and Super Admin can manage coverage.</p>;
  return <section className="mx-auto max-w-5xl space-y-5 text-sm text-slate-700">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold text-navy-900">Cover absent manager</h1>
      {root && <Link className="font-medium text-sky-800 underline" to="/controls?coverage=1">View coverage activity</Link>}
    </div>
    <p>A replacement manager with the same role can review branch cases, update leads, documents and applications, and use existing assignments. Staff permissions, payroll and permanent memberships stay unchanged.</p>
    {list && !list.adminEnforced && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Admins already have global access. Temporary Admin coverage is unavailable until branch enforcement is enabled. Branch Head coverage is available.</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {message && <p role="status" className="text-emerald-800">{message}</p>}
    <form className="rounded-xl border bg-white p-5" onSubmit={e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const values=Object.fromEntries(new FormData(form));
      void save({...values,action:root?"grant":"request",startsAt:values.startsAt?new Date(String(values.startsAt)).toISOString():null,
        endsAt:new Date(String(values.endsAt)).toISOString()},form);
    }}>
      <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
        <legend className="mb-3 text-lg font-semibold">{root?"Approve new coverage":"Request coverage"}</legend>
        <label>Branch to cover<select className={input} name="branchId" required defaultValue="">
          <option value="" disabled>Choose a branch</option>
          {branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
        </select></label>
        <label>Absent manager’s work email<input className={input} type="email" required name="absent" defaultValue={root?"":user?.email} readOnly={user?.role==="branch_head"}/></label>
        <label>Substitute’s work email<input className={input} type="email" required name="substitute"/></label>
        <label>Reason for coverage<input className={input} required maxLength={500} name="reason" placeholder="Annual leave or unexpected absence"/></label>
        <label>Starts locally (blank for immediate)<input className={input} type="datetime-local" name="startsAt"/></label>
        <label>Ends locally (up to 30 days)<input className={input} type="datetime-local" name="endsAt" required/></label>
        <div><button className={primary}>{root?"Approve coverage":"Request Super Admin approval"}</button></div>
      </fieldset>
    </form>
    <div className="flex justify-between"><h2 className="text-lg font-semibold">Requests and recent coverage</h2>
      <button className="text-sky-800 underline" onClick={()=>void load()}>Refresh</button></div>
    {!list?.rows.length && <p>{list?"No coverage requests.":"Loading…"}</p>}
    {list?.rows.map(row=>{
      const actions=row.status==="pending"?["approve","deny"]:row.status==="approved"?["revoke"]:[];
      const scheduled=row.status==="approved" && Date.parse(row.starts_at)>Date.now();
      return <article key={row.id} className="space-y-2 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap justify-between gap-2 font-semibold">
          <span>{row.branch_name} · {row.role.replace("_"," ")} · {row.id.slice(0,8)}</span>
          <span className="capitalize text-sky-800">{scheduled?"Scheduled":row.status}</span>
        </div>
        <p className="break-all">{row.absent} → {row.substitute}</p>
        <p>{format(row.starts_at)} – {format(row.ends_at)}</p>
        <p className="break-words">Requested by {row.requested_by} · {row.reason}</p>
        {row.last_seen && <p>Last dashboard check recorded {format(row.last_seen)}</p>}
        {root && actions.length>0 && <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-48 flex-1">Decision reason<input className={input} maxLength={500}
            value={notes[row.id] || ""} onChange={e=>setNotes({...notes,[row.id]:e.target.value})}/></label>
          {actions.map(action=><button className={primary+" capitalize"} key={action} disabled={busy || !notes[row.id]?.trim()}
            onClick={()=>void save({id:row.id,action,reason:notes[row.id]})}>{action}</button>)}
        </div>}
      </article>;
    })}
  </section>;
}
