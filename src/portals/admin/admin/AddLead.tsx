import {useState,useEffect,type FormEvent} from "react";
import {useNavigate} from "react-router-dom";
import {api} from "@admin/lib/api";
import {refreshStore} from "@admin/lib/store";
import {LeadFields} from "@shared/LeadFields";
import {leadError} from "@shared/leadFields.mjs";

type Branch={id:string;name:string;is_active:boolean};
export function AddLead(){
  const [open,setOpen]=useState(false);
  const [branches,setBranches]=useState<Branch[]>([]);
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const navigate=useNavigate();
  useEffect(()=>{
    if(!open)return;
    let active=true;
    setError("");
    setBranches([]);
    api<{branches:Branch[]}>("/branches").then(result=>{
      if(!active)return;
      const choices=result.branches.filter(b=>b.is_active);
      setBranches(choices);
      if(!choices.length)setError("No active branch available.");
    }).catch(()=>{if(active)setError("Could not load branches. Close and try again.");});
    return ()=>{active=false;};
  },[open]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(saving || !branches.length)return;
    const data=Object.fromEntries(new FormData(event.currentTarget));
    const invalid=leadError(data,true);
    if(invalid)return setError(invalid);
    setSaving(true);
    setError("");
    try {
      const created=await api<{id:string}>("/leads",{method:"POST",body:{
        branchId:data.branchId,firstName:data.first_name,lastName:data.last_name,
        email:data.email,phone:data.phone,field:data.field_of_interest,score:data.academic_score,
        countries:data.preferred_countries,source:"walk_in",
      }});
      setOpen(false);
      navigate("/leads/"+created.id);
      void refreshStore();
    } catch(e){setError(e instanceof Error?e.message:"Could not add lead.");}
    finally {setSaving(false);}
  }
  return <div className={open?"w-full":""}>
    <button className="rounded-lg bg-sky-700 px-4 py-2 text-white" disabled={saving}
      aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"Close":"Add lead"}</button>
    {open && <form onSubmit={submit} className="mt-3 grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2">
      <LeadFields branches={branches}/>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <button disabled={saving || !branches.length} className="rounded-lg bg-sky-700 p-2 text-white disabled:opacity-50">
        {saving?"Saving…":"Save lead"}
      </button>
    </form>}
  </div>;
}
