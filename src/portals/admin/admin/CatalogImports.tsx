import {useState,useEffect} from "react";
import {api,getToken} from "@admin/lib/api";
import {fetchWithRefresh} from "@shared/lib/authClient";
import {apiBase} from "@shared/lib/apiBase";
import {Button} from "@admin/components/ui/Button";
import { askConfirm } from "@shared/dialogs";

type Mapping=Record<string,string[]>;
type Sheet={width?:number;sheet:string;status:string;rows:number;headers:string[];signature:string;mapping:string[];template:boolean;headerRow:number};
type Batch={applied_at?:string;purged_at?:string;id:string;file_name:string;status:string;dataset:string;sha256:string;priority:number;error?:string;
  sheets:Sheet[];mapping:Mapping;options:{country?:string;suggestion?:string;reuse?:Record<string,string>;retire?:string[]};counts:{total:number;statuses:Record<string,number>;countries:Record<string,Record<string,number>>;retire:Record<string,number>}};
type Summary={jobs:Batch[];fields:string[];showQS:boolean};
type Row={row_no:number;sheet:string;program_id:string;file:string;reasons:string[];raw:unknown;mapped:unknown;dataset?:string};
const input="rounded-md border bg-white px-2 py-2 min-w-0 text-sm";
const post=(path:string,body:unknown)=>api("/catalog"+path,{method:"POST",body});
const statuses=["new","updated","unchanged","conflict","rejected"];
async function transfer(path:string,body?:FormData){
  const response=await fetchWithRefresh(apiBase()+"/api/catalog"+path,{headers:{Authorization:"Bearer "+getToken()},method:body?"POST":"GET",body});
  if(!response.ok) throw Error((await response.json()).error||"Transfer failed");
  return response;
}
export function CatalogImports({changed}:{changed:()=>Promise<void>}){
  const [summary,setSummary]=useState<Summary>({jobs:[],fields:[],showQS:false});
  const [job,setJob]=useState<Batch>();
  const [mapping,setMapping]=useState<Mapping>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [retire,setRetire]=useState<string[]>([]);
  const [dataset,setDataset]=useState("Nexus Courses");
  const [priority,setPriority]=useState(30);
  const [country,setCountry]=useState("");
  const [pick,setPick]=useState("");
  const [reuse,setReuse]=useState<Record<string,string>>({});
  const [rows,setRows]=useState<Row[]>([]);
  const [query,setQuery]=useState("");
  const [schools,setSchools]=useState<{id:string;country:string;name:string}[]>([]);
  const [target,setTarget]=useState("");
  const [alias,setAlias]=useState("");
  const refresh=async()=>setSummary(await api<Summary>("/catalog/imports"));
  async function run(fn:()=>Promise<unknown>){
    if(busy)return;
    setBusy(true);setError("");
    try{await fn();await refresh();}
    catch(e){setError(e instanceof Error?e.message:"Import failed");}
    finally{setBusy(false);}
  }
  async function open(id:string){
    const next=await api<Batch>("/catalog/imports/"+id);
    setPick(next.options.country||"");setReuse(next.options.reuse||{});
    setJob(next);setRows([]);setRetire(next.options.retire||[]);
    setMapping(Object.fromEntries(next.sheets.filter(s=>s.signature).map(s=>[s.signature,next.mapping[s.signature]||s.mapping])));
  }
  useEffect(()=>{void refresh().catch(e=>setError(e.message));},[]);
  useEffect(()=>{
    if(busy||(job?.status!=="queued"&&!summary.jobs.some(j=>j.status==="queued"))) return;
    const timer=setTimeout(()=>void run(async()=>{if(job?.status==="queued")await open(job.id);}),3500);
    return ()=>clearTimeout(timer);
  },[summary,busy,job]);
  const action=(step:string,body:unknown)=>run(async()=>{
    if(!job)return;
    await post("/imports/"+job.id+"/"+step,body);
    await open(job.id);
    if(["apply","rollback"].includes(step)) await changed();
  });
  const showRows=(status:string)=>run(async()=>setRows(await api<Row[]>("/catalog/imports/"+job?.id+"/rows?status="+status)));
  const uploadFiles=(e:React.ChangeEvent<HTMLInputElement>)=>{
        const files=Array.from(e.target.files||[]).filter(f=>!(/nexus/i.test(dataset) && /(^|[\\/])Skipped[\\/]/i.test(f.webkitRelativePath||f.name)) && /\.(csv|xlsx|tsv)$/i.test(f.name)&&!f.name.startsWith('~$'));e.target.value="";
        void run(async()=>{if(!files.length)throw Error('Choose a folder with CSV, TSV or XLSX files.');for(const file of files){
          const form=new FormData();form.append("file",file);
          const params=new URLSearchParams({dataset,priority:String(priority),country,path:file.webkitRelativePath||file.name});
          const result=await transfer("/imports?"+params,form);await open((await result.json()).id);
        }});
      };
  const current=job?.status;
  const needsCountry=Object.values(mapping).some(m=>!m.includes("country"));
  const rejected=(j:Batch)=>j.counts.total===(j.counts.statuses?.rejected||0);
  const previewed=current==="preview";
  return <details className="mb-4 rounded-xl border p-4" onToggle={e=>{if(e.currentTarget.open)void refresh().catch(e=>setError(e.message));}}>
    <summary className="cursor-pointer font-semibold">Catalogue imports · Super Admin</summary>
    <fieldset disabled={busy} className="mt-4 grid min-w-0 gap-4 text-sm">
      <div className="grid gap-3 sm:grid-cols-3">
        <label>Source<select className={input+" block w-full"} value={dataset} onChange={e=>{setDataset(e.target.value);setPriority([30,20,10,10][e.target.selectedIndex]);}}>
          {["Nexus Courses","Courses K","Courses-Data","Other"].map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Priority · higher wins<input className={input+" block w-full"} type="number" value={priority} onChange={e=>setPriority(Number(e.target.value))}/></label>
        <label>Fallback country for blank cells<input className={input+" block w-full"} value={country} placeholder="Optional ISO code" onChange={e=>setCountry(e.target.value)}/></label>
      </div>
      <p>1. Upload CSV, TSV or XLSX. Each file has its own preview and approval. Exclude files from Nexus’s Skipped folder.</p>
      <label>Files <input type="file" accept=".csv,.tsv,.xlsx" multiple onChange={uploadFiles}/></label>
      <label>Folder (keeps relative paths for country detection and Nexus exclusions)
        <input type="file" {...{webkitdirectory:""}} multiple onChange={uploadFiles}/>
      </label>
      {summary.jobs.some(j=>j.status==="preview"&&rejected(j))&&<div>
        <strong>Files with no usable rows</strong>
        {summary.jobs.filter(j=>j.status==="preview"&&rejected(j)).map(j=><button key={j.id} className="block underline" onClick={()=>run(()=>open(j.id))}>{j.file_name} · review or skip</button>)}
      </div>}
      <div className="max-h-52 overflow-auto rounded border">
        {summary.jobs.map(j=><button type="button" key={j.id} className="block w-full border-b p-2 text-left hover:bg-sky-50" onClick={()=>run(()=>open(j.id))}>
          {j.file_name} · {j.dataset} · {j.status} · {j.counts.total??"—"} rows · {j.id.slice(0,8)}
        </button>)}
        {!summary.jobs.length&&<p className="p-2">No imports yet.</p>}
      </div>
      {job&&<section className="grid min-w-0 gap-3">
        <p className="break-all font-medium">{job.file_name} · {current} · priority {job.priority}<br/>SHA-256 {job.sha256}</p>
        {job.error&&<p role="alert">{job.error}</p>}
        <h3>2. Sheets · {job.sheets.length}</h3>
        <div className="max-h-36 overflow-auto">{job.sheets.map(s=><p key={s.sheet}>{s.sheet} · {s.rows} data rows · {s.headerRow?"header "+s.headerRow:s.status} {s.template?"· saved template":""}</p>)}</div>
        {["mapping","confirmed","preview"].includes(current||"")&&<>
          <h3>3. Confirm columns for each layout</h3>
          {job.sheets.filter((s,i,a)=>s.signature&&a.findIndex(t=>t.signature===s.signature)===i).map(s=><details key={s.signature}>
            <summary className="cursor-pointer">{s.sheet} · {job.sheets.filter(t=>t.signature===s.signature).length} sheets share this layout</summary>
            <div className="grid gap-2 sm:grid-cols-3">{s.headers.map((h,i)=><label key={i}>{h||"Column "+(i+1)}
              <select className={input+" block w-full"} value={mapping[s.signature]?.[i]||""} onChange={e=>{
                const next=[...mapping[s.signature]];next[i]=e.target.value;
                setMapping({...mapping,[s.signature]:next});setJob({...job,status:"mapping"});
              }}><option value="">Keep raw only</option>{summary.fields.map(f=><option key={f}>{f}</option>)}</select></label>)}</div>
          </details>)}
          {job.sheets.filter(s=>s.status==="no header").map(s=><label key={s.sheet}>{s.sheet} · {s.rows} rows without headers
            <select className={input} value={reuse[s.sheet]||""} onChange={e=>{setReuse({...reuse,[s.sheet]:e.target.value});setJob({...job,status:"mapping"});}}>
              <option value="">Reject these rows</option>
              {job.sheets.filter(d=>d.signature&&d.headers.length===s.width).map(d=><option key={d.sheet} value={d.signature}>Reuse {d.sheet} · {d.headers.join(" / ")}</option>)}
            </select></label>)}
          {needsCountry&&<label className="font-semibold">Country required for sheets without a country column
            <input required className={input} value={pick} placeholder="Country or ISO code" onChange={e=>{setPick(e.target.value);setJob({...job,status:"mapping"});}}/>
            {job.options.suggestion&&<Button variant="secondary" onClick={()=>{setPick(job.options.suggestion!);setJob({...job,status:"mapping"});}}>Use suggested country · {job.options.suggestion}</Button>}
          </label>}
          <Button disabled={needsCountry&&!pick.trim()} onClick={()=>action("confirm",{mapping,country:pick,reuse})}>Confirm and save mapping</Button>
          {current!=="mapping"&&<Button onClick={()=>action("preview",{retire})}>4. Run preview</Button>}
        </>}
        {job.counts.countries&&<>
          <p>{job.file_name} · {job.counts.total} data rows. Repeated headers are rejected. Earlier versions remain available.</p>
          <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr>{["Country","Total",...statuses,"Retire"].map(s=><th key={s} className="p-2">{s}</th>)}</tr></thead>
          <tbody><tr className="font-semibold"><th>File total</th><td>{job.counts.total}</td>
            {statuses.map(s=><td key={s}>{job.counts.statuses[s]||0}</td>)}<td>{Object.values(job.counts.retire).reduce((n,v)=>n+v,0)}</td></tr>
          {Object.entries(job.counts.countries).map(([code,c])=><tr key={code}>
            <td>{code}</td><td>{c.total}</td>{statuses.map(s=><td key={s}>{c[s]||0}</td>)}<td>{job.counts.retire[code]||0}</td></tr>)}</tbody></table></div>
          {previewed&&Object.keys(job.counts.countries).filter(c=>c!=="??").map(c=><label key={c}><input type="checkbox" checked={retire.includes(c)} onChange={e=>setRetire(e.target.checked?[...retire,c]:retire.filter(v=>v!==c))}/> Retire missing programs in {c} · only for complete country files. Rerun preview after changing.</label>)}
          <div className="flex flex-wrap gap-2">
            {statuses.map(s=><Button variant="secondary" key={s} onClick={()=>showRows(s)}>{s}</Button>)}
            <Button variant="secondary" onClick={()=>run(async()=>{
              const res=await transfer("/imports/"+job.id+"/rows?format=csv");
              const url=URL.createObjectURL(await res.blob());const a=document.createElement("a");a.href=url;a.download="catalogue-report.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
            })}>Export all CSV</Button>
          </div>
          {!!rows.length&&<div className="max-h-60 overflow-auto">First 500 results · full report available in CSV
            {rows.map((r,i)=><details key={i}><summary>{r.file} · {r.sheet} · row {r.row_no} · {r.reasons.join(", ")}</summary>
              <pre className="whitespace-pre-wrap break-all">{JSON.stringify(r,null,2)}</pre>
              {r.program_id&&<Button onClick={()=>run(async()=>setRows(await api<Row[]>("/catalog/programs/"+r.program_id+"/sources")))}>Trace alternatives</Button>}</details>)}
          </div>}
          {job.sheets.some(s=>/^deleted universities$/i.test(s.sheet.trim()))&&<p role="alert" className="font-semibold text-red-700">This workbook includes Deleted Universities. Skip this file and upload a cleaned copy to exclude those rows.</p>}
          {previewed&&<Button variant="secondary" onClick={async()=>{if(rejected(job)||(await askConfirm("Skip this entire file, including usable rows? The catalogue will stay unchanged.")))void action("skip",{});}}>Skip file</Button>}
          {previewed&&!rejected(job)&&<Button disabled={JSON.stringify(retire)!==JSON.stringify(job.options.retire)} onClick={async()=>{if((await askConfirm("Apply this preview, including the displayed retirement counts?")))void action("apply",{approve:true,retire});}}>5. Approve and apply</Button>}
          {job.purged_at && <p>Raw file purged. Undo is disabled.</p>}
          {current==="applied"&&!job.purged_at && job.applied_at && Date.parse(job.applied_at)<Date.now()-14*86400000 &&
            <Button disabled={busy} variant="secondary" onClick={()=>void run(async()=>{
              const url="/imports/"+job.id+"/purge";
              const result=await post(url,{dryRun:true}) as {bytes:number;preview:string};
              if(!(await askConfirm("Preview: "+result.bytes.toLocaleString()+" bytes of raw file data become reusable after cleanup. Disk space may not shrink. Purging disables Undo permanently. Continue?")))return;
              await post(url,{preview:result.preview,confirm:true});
              await open(job.id);
            })}>Preview raw file purge</Button>}
          {current==="applied"&&!job.purged_at&&<Button variant="secondary" onClick={async()=>{if((await askConfirm("Undo this import? Undo newer batches first.")))void action("rollback",{});}}>Undo import</Button>}
        </>}
      </section>}
      <details><summary>University aliases and ranking visibility</summary>
        <div className="mt-2 grid gap-2">
          <input className={input} aria-label="University search" placeholder="Find canonical university" value={query} onChange={e=>setQuery(e.target.value)}/>
          <Button variant="secondary" onClick={()=>run(async()=>{setTarget("");setSchools(await api("/catalog/universities?q="+encodeURIComponent(query)));})}>Find university</Button>
          <select className={input} aria-label="Canonical university" value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="">Choose university</option>{schools.map(s=><option value={s.id} key={s.id}>{s.name} · {s.country}</option>)}</select>
          <input className={input} placeholder="Alternative university name" value={alias} onChange={e=>setAlias(e.target.value)}/>
          <Button disabled={!target||!alias.trim()} onClick={async()=>{if((await askConfirm("Merge this name into the selected university?")))void run(async()=>{await post("/aliases",{target,name:alias});setAlias("");await changed();});}}>Merge alias</Button>
          <label><input type="checkbox" checked={summary.showQS} onChange={e=>run(()=>post("/ranking-visibility",{showQS:e.target.checked}))}/> Show verified QS rankings with a year to students. Other sources stay internal.</label>
        </div>
      </details>
    </fieldset>
    {busy&&<p role="status">Processing…</p>}
    {error&&<p role="alert" className="text-red-700">{error}</p>}
  </details>;
}
