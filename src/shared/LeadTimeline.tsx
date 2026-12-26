import {useEffect,useState} from "react";
import {apiBase} from "./lib/apiBase";
import {fetchWithRefresh,getAccessToken} from "./lib/authClient";
import {describeEvent,displayKind,displayRole,eventHeading,plainWords} from "./timelineWords";

export function displayEvents<T extends {source_key?:string|null}>(events:T[]){
 const keys=new Set(events.map(event=>event.source_key));
 return events.filter(({source_key:key})=>!key || !/^(call-note|outcome):/.test(key) ||
   !keys.has("call:"+key.slice(key.indexOf(":")+1)));
}
export const timelineError=(status:number)=>status===404?"This lead was reassigned or is no longer available.":"Could not load this history.";

type Event={id:string;source_key?:string|null;kind:string;actor_name:string;actor_role:string;occurred_at:string;detail:Record<string,string>};
type RecordView={events:Event[];former:boolean;profile:{name:string;stage:string;countries?:string[];degree?:string;field?:string};
 chat:Array<{id:string;sender_role:string;created_at:string;message:string}>};
const when=(stamp:string)=>new Date(stamp).toLocaleString("en-IN");
const describe=({detail}:Event)=>describeEvent(detail);
export function LeadTimeline({leadId,inline=false,callsOnly=false,notes,handedOver=false}:{leadId:string;handedOver?:boolean;inline?:boolean;callsOnly?:boolean;notes?:string}){
 const [open,setOpen]=useState(inline || callsOnly);
 const [record,setRecord]=useState<RecordView>();
 const [error,setError]=useState("");
 const [type,setType]=useState("");
 const [tab,setTab]=useState("Timeline");
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
   if(!open)return;
   const controller=new AbortController();
   setError("");setRecord(undefined);
   void fetchWithRefresh(apiBase()+"/api/lead-activity/"+encodeURIComponent(leadId),{
     headers:{Authorization:"Bearer "+getAccessToken()},signal:controller.signal,cache:"no-store"
   }).then(async response=>{
     if(!response.ok)throw Error(timelineError(response.status));
     const result=await response.json();
     if(!controller.signal.aborted)setRecord(result);
   }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
   return ()=>controller.abort();
 },[open,leadId,refresh,notes]);
 if(callsOnly){
   if(error) return <p role="alert">{error} <button type="button" onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>;
   if(!record)return <p role="status">Loading calls…</p>;
   const calls=record.events.filter(event=>event.kind==='call');
   if(!calls.length)return <p className="whitespace-pre-wrap text-sm">{notes || 'No calls logged yet.'}</p>;
   return <div className="space-y-2 text-sm">{calls.map(event=><div key={event.id}>
     <strong>{event.actor_name || 'Caller unavailable'}</strong> · <time dateTime={event.occurred_at}>{when(event.occurred_at)}</time>
     <p>{describe(event)}</p>
   </div>)}</div>;
 }
 const events=type ? record?.events.filter(e=>e.kind===type)||[] : displayEvents(record?.events || []);
 return <section className="my-3 min-w-0 rounded-lg border bg-white p-3 text-left text-sm text-slate-800">
   <div className="flex flex-wrap items-center gap-3">
    {(!inline||open)&&(handedOver||record?.former?["Timeline"]:["Timeline","Profile summary","Chat thread"]).map(name=><button key={name} type="button"
      className="min-h-10 px-2 font-semibold aria-pressed:border-b-2 aria-pressed:border-sky-700" aria-pressed={open&&tab===name}
      onClick={()=>{setTab(name);setOpen(true);}}>{name}</button>)}
    {open&&<button type="button" onClick={()=>setRefresh(n=>n+1)}>Refresh</button>}
    {open&&!inline&&<button type="button" onClick={()=>setOpen(false)}>Close</button>}
   </div>
   {open&&(error?<p role="alert">{error}</p>:!record?<p>Loading history…</p>:<>
    {record.former&&<p className="py-2">Read only · Your own activity. The student is now with their counselor.</p>}
    {(record.former||tab==="Timeline")&&<>
      <label>Event type <select className="my-2 rounded border p-2" value={type} onChange={e=>setType(e.target.value)}>
        <option value="">All events</option>
        {[...new Set(record.events.map(e=>e.kind))].map(k=><option key={k} value={k}>{displayKind(k)}</option>)}
      </select></label>
      {!events.length&&<p>No recorded activity.</p>}
      <ol className="max-h-96 divide-y overflow-auto">{events.map(e=><li key={e.id} className="break-words py-3">
        {eventHeading(e.actor_name,e.actor_role||"",e.kind).map((part,i)=>i?<span key={i}> · {part}</span>:<strong key={i}>{part}</strong>)}
        <p>{describe(e)}</p><time className="text-xs text-slate-600">{when(e.occurred_at)}</time>
      </li>)}</ol>
    </>}
    {!record.former&&tab==="Profile summary"&&<p className="py-3">{[record.profile.name,plainWords(record.profile.stage),record.profile.degree,record.profile.field,record.profile.countries?.join(", ")].filter(Boolean).join(" · ")}</p>}
    {!record.former&&tab==="Chat thread"&&<ol className="max-h-96 divide-y overflow-auto">{!record.chat.length&&<li>No case messages.</li>}
      {record.chat.map(m=><li key={m.id} className="break-words py-2"><strong>{displayRole(m.sender_role)}</strong> · {when(m.created_at)}<p>{m.message}</p></li>)}</ol>}
   </>)}
 </section>;
}
