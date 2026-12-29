import type {Lead} from "./types";
export function actorWork(leads:Lead[],person?:{id:string;auth_user_id?:string|null}|null){
  const keys=new Set([person?.id,person?.auth_user_id].filter(Boolean));
  const events=leads.flatMap(lead=>(lead.activity||[]).filter(e=>e.actor_id&&keys.has(e.actor_id)).map(event=>({lead,event})));
  const calls=events.filter(({event})=>event.kind==="call").map(({lead,event})=>({
    lead,stamp:new Date(event.occurred_at).toLocaleString("en-IN"),actor:event.actor_name,
    text:[event.detail.outcome?.replaceAll("_"," "),event.detail.note].filter(Boolean).join(" — "),sortKey:event.occurred_at
  })).sort((a,b)=>b.sortKey.localeCompare(a.sortKey));
  return {calls,handled:new Set(events.map(e=>e.lead.id)).size,
    converted:events.filter(e=>e.event.kind==="conversion").map(e=>e.lead)};
}

export function studentChat(student:Lead,legacy:{id:string;sender_id:string;message:string;created_at:string}[]){
  const cases=student.caseMessages||[];
  const imported=new Set(cases.map(m=>m.source_id));
  return [...cases,...legacy.filter(msg=>!imported.has("private_messages:"+msg.id)&&!imported.has("telecaller_messages:"+msg.id))]
    .sort((a,b)=>Date.parse(a.created_at||"")-Date.parse(b.created_at||""));
}
