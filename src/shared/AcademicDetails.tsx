import { annualBudget } from "./annualBudget";
import { useEffect, useState } from "react";

export const degrees = ["Bachelors","Masters","Diploma","PhD","Certificate","Other"];
const fields = {highest_qualification:"Completed qualification",target_degree:"Next degree",
  preferred_intake:"Intake",academic_score:"Score",study_budget:"Study budget (include currency)"};
type Values = Record<keyof typeof fields,string>;
type Props = {leadId:string; onSaved:()=>Promise<void>; request:<T>(path:string,options?:{method?:string;body?:unknown})=>Promise<T>};

export function AcademicDetails({leadId,request,onSaved}:Props) {
  const path = "/case/lead/"+encodeURIComponent(leadId)+"/academics";
  const [saved,setSaved]=useState<Values & Partial<Record<string,string>>>();
  const [draft,setDraft]=useState<Values>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let current=true;
    request<Values>(path).then(row=>{if(current)setSaved(row);})
      .catch(()=>{if(current)setMessage("Academic details unavailable.");});
    return ()=>{current=false;};
  },[path,request]);
  async function save() {
    setBusy(true);
    try {
      setSaved(await request<Values>(path,{method:"PUT",body:{...draft,expected:saved}}));
      setDraft(undefined);
      setMessage("Academic details saved.");
      await onSaved();
    } catch(e) { setMessage(e instanceof Error ? e.message : "Could not save."); }
    finally {setBusy(false);}
  }
  return <section className="my-3 rounded-xl border bg-white p-4 text-sm">
    <h3 className="font-semibold">Academic details</h3>
    {saved && <div className="my-3 grid gap-3 sm:grid-cols-2">
      {Object.entries({student_notes:"Notes for counselor",test_scores:"Test scores",home_city:"Home city",study_country_answer:"Destination",subject:"Subject",completion_year:"Completion year",english_test:"English test"}).map(([key,label])=>
        saved[key] && <div key={key} className="grid gap-1"><span>{label}</span><strong>{saved[key]}</strong></div>)}
      {(Object.keys(fields) as (keyof Values)[]).map(k=><label key={k} className="grid gap-1">
        <span className="text-slate-600">{fields[k]}</span>
        {!draft ? <strong>{k==="study_budget" ? annualBudget(saved[k]) : saved[k] || "Not provided"}</strong> : k==="target_degree" ?
          <select className="rounded border p-2" value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}>
            <option value="">Choose degree</option>{draft[k] && !degrees.includes(draft[k]) && <option>{draft[k]}</option>}{degrees.map(d=><option key={d}>{d}</option>)}
          </select> : <input className="rounded border p-2" maxLength={150} value={draft[k]} onChange={e=>setDraft({...draft,[k]:e.target.value})}/>}
      </label>)}
    </div>}
    {saved && (draft ? <>
      <button type="button" className="mr-4 text-blue-800" disabled={busy} onClick={save}>Save academic details</button>
      <button type="button" disabled={busy} onClick={()=>setDraft(undefined)}>Cancel</button>
    </> : <button type="button" className="text-blue-800" onClick={()=>{setDraft(saved);setMessage("");}}>Edit academic details</button>)}
    <p role="status">{message}</p>
  </section>;
}

// A legacy lead without a next degree can complete conversion in the same screen.
export async function convertWithDegree(leadId:string, send:(degree?:string)=>Promise<unknown>) {
  try {await send();}
  catch(error) {
    if (!(error instanceof Error) || !error.message.includes("Next degree is required")) throw error;
    const choice = window.prompt("Select next degree by name\n"+degrees.join(", "))?.trim();
    const degree=degrees.find(d=>d.toLowerCase()===choice?.toLowerCase());
    if (!degree) throw error;
    await send(degree);
  }
  window.dispatchEvent(new CustomEvent("fm:converted", {detail:leadId}));
}
