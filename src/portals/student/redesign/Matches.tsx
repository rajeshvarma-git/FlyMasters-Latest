import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Check,CircleHelp,Heart,X} from 'lucide-react';
import {LoadFailure} from '@shared/ScreenState';
import type {Match,Matches} from '@shared/MatchList';
import {supabase} from '@student/integrations/supabase/client';
import {apiUrl} from '@student/lib/apiBase';
import type {PublicUniversity} from '@student/lib/publicUniversities';
import {courseFacts} from './courses.mjs';
import {Empty,Sheet,plural} from './ui';

async function call<T>(path:string,body?:unknown):Promise<T>{
  const {data:{session}}=await supabase.auth.getSession();
  const response=await fetch(apiUrl('/api/case/me/'+path),{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(session?.access_token||'')},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Please try again.');
  return data;
}
export const schoolOf=(match:Match):PublicUniversity=>({ids:[match.university_id],name:match.university,country:match.country,city:match.city,rank:match.rank,programs_total:match.courses,programs:[match.facts as PublicUniversity['programs'][number]]});

const asks:Record<string,[string,string]>={marks:['Add your marks','plan'],test:['Add your English score','plan'],intake:['Add your start month','plan'],budget:['Add your budget','plan']};
const firstAsk:Record<string,string>={country:'a country',level:'what you want to study next',subject:'a subject'};

export function useMatches(on:boolean){
  const [data,setData]=useState<Matches|null>(null);
  const [failed,setFailed]=useState('');
  const load=()=>{setFailed('');call<Matches>('matches').then(setData).catch(error=>setFailed(error.message));};
  useEffect(()=>{if(on)load();},[on]);
  return {data,failed,load};
}

/** Why this course is where it is. Only facts, never a promise. */
export function Reasons({match,all}:{match:Match;all?:boolean}){
  const open=[...match.ask,...match.check];
  const row=(icon:React.ReactNode,text:string,tone:string)=><li key={text} className="st-row" style={{gap:8,alignItems:'flex-start',color:'var(--'+tone+')'}}>{icon}<span>{text}</span></li>;
  return <ul className="st-tight" style={{listStyle:'none',margin:0,padding:0}}>
    {(all||match.group==='top')&&match.yes.map(text=>row(<Check size={18} aria-hidden/>,text,'success'))}
    {match.no.map(text=>row(<X size={18} aria-hidden/>,text,'warning'))}
    {(all?open:open.slice(0,2)).map(text=>row(<CircleHelp size={18} aria-hidden/>,text,'muted-ink'))}
  </ul>;
}
export const verdict=(match:Match)=>match.group==='top'||!match.no.length&&!match.ask.length&&!match.check.length?'You are eligible':match.no.length?'Not yet':match.ask.length?'Looks good. Add what is missing':'Looks good. We are checking a few facts';

export function MatchGroups({state,isSaved,busy,current,who,onOpen,onSave}:{state:ReturnType<typeof useMatches>;isSaved:(match:Match)=>boolean;busy:boolean;current:string;who:string;onOpen:(match:Match)=>void;onSave:(match:Match)=>void}){
  const {data,failed,load}=state;
  const [show,setShow]=useState<Record<string,number>>({});
  const [all,setAll]=useState(false);
  const [other,setOther]=useState(false);
  if(failed)return <LoadFailure message={failed} retry={load}/>;
  if(!data)return <div className="st-stack" role="status" aria-label="Finding your courses">{[1,2,3].map(n=><div key={n} className="st-skeleton" style={{height:132}}/>)}</div>;
  if(data.ask.length)return <Empty title="Tell us your plan first" action={<Link className="st-btn" to="/student/profile?section=plan">Open my study plan</Link>}>{'Choose '+data.ask.map(name=>firstAsk[name]).join(', ').replace(/, ([^,]*)$/,' and $1')+'. Then your courses come here by themselves.'}</Empty>;
  const card=(match:Match)=><article key={match.id} className="st-card st-stack st-course" data-current={current===match.id||undefined}>
    <div className="st-row" style={{alignItems:'flex-start'}}>
      <button type="button" className="st-open" data-testid="view-university" onClick={()=>onOpen(match)}><h2>{match.course}</h2><span>{match.university}</span><span className="fm-help">{[match.city,match.country].filter(Boolean).join(', ')}</span></button>
      <button type="button" className="st-heart" aria-pressed={isSaved(match)} disabled={busy} aria-label={(isSaved(match)?'Remove from my list: ':'Save to my list: ')+match.course} onClick={()=>onSave(match)}><Heart size={20} aria-hidden fill={isSaved(match)?'currentColor':'none'}/></button>
    </div>
    <Reasons match={match}/>
    <dl className="st-inline-facts">{courseFacts(match.facts).slice(0,2).map((fact:{label:string;value:string})=><div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}{match.scholarship&&<div><dt>Scholarship</dt><dd>Possible</dd></div>}</dl>
  </article>;
  const group=(key:Match['group'],title:string,sub:string,first:number)=>{
    const rows=data[key],shown=show[key]||first;
    return rows.length>0&&<section className="st-stack" aria-label={title}><div className="st-tight"><h2 className="fm-title">{title}</h2><p className="fm-help">{sub}</p></div>
      {rows.slice(0,shown).map(card)}
      {rows.length>shown&&<button type="button" className="st-btn st-soft" onClick={()=>setShow({...show,[key]:shown+10})}>Show more</button>}</section>;
  };
  const none=!data.top.length&&!data.medium.length&&!data.low.length&&!data.later.length;
  return <div className="st-stack">
    {data.missing.length>0&&!none&&<div className="st-note st-stack"><strong>Make this list exact</strong><div className="st-choices">{data.missing.map(name=><Link key={name} className="st-choice" to={'/student/profile?section='+asks[name][1]}>{asks[name][0]}</Link>)}</div></div>}
    {none&&<Empty title="No course fits yet" action={<Link className="st-btn" to="/student/profile?section=plan">Change my study plan</Link>}>Add another country, or a wider subject.</Empty>}
    {group('top','You are eligible',plural(data.top.length,'course')+', best first. The university decides.',10)}
    {group('medium','Looks good','Nothing is against you. Something is not known yet.',data.top.length?5:10)}
    {group('low','Not yet','One thing is missing.',3)}
    {all&&group('later','Not now','Two or more things are missing.',10)}
    {!all&&data.later.length>0&&<button type="button" className="st-link" onClick={()=>setAll(true)}>Show all</button>}
    <button type="button" className="st-btn st-line" onClick={()=>setOther(true)}>I want something else</button>
    <SomethingElse open={other} who={who} onClose={()=>setOther(false)}/>
  </div>;
}

const wishes=['Another country','Another city','A lower fee','Another course','A better rank','Something else'];
function SomethingElse({open,who,onClose}:{open:boolean;who:string;onClose:()=>void}){
  const [wants,setWants]=useState<string[]>([]);
  const [note,setNote]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[problem,setProblem]=useState('');
  const [id,setId]=useState(()=>crypto.randomUUID());
  const close=()=>{if(done){setDone(false);setWants([]);setNote('');setId(crypto.randomUUID());}onClose();};
  async function send(event:React.FormEvent){
    event.preventDefault();setBusy(true);setProblem('');
    try{await call('something-else',{wants,note:note.trim(),client_message_id:id});setDone(true);}catch(error){setProblem((error as Error).message);}finally{setBusy(false);}
  }
  return <Sheet open={open} onClose={close} title={done?'Sent':'I want something else'} sub={done?who+' will look and answer in Chat.':'Tell us what to change. We search for you.'}>
    {done?<><Link className="st-btn" to="/student/messages">Open Chat</Link><button type="button" className="st-btn st-line" onClick={close}>Close</button></>:<form className="st-stack" onSubmit={send}>
      <div className="st-choices" role="group" aria-label="What to change">{wishes.map(wish=><button key={wish} type="button" className="st-choice" aria-pressed={wants.includes(wish)} onClick={()=>setWants(list=>list.includes(wish)?list.filter(item=>item!==wish):[...list,wish])}>{wish}</button>)}</div>
      <div className="st-field"><label htmlFor="wish-note">Write more, if you like</label><textarea id="wish-note" rows={3} maxLength={500} placeholder="For example only Texas, or a course with a paid internship" value={note} onChange={event=>setNote(event.target.value)}/></div>
      {problem&&<p role="alert" className="st-note" data-tone="danger">{problem}</p>}
      <button className="st-btn" disabled={busy||!wants.length||wants.includes('Something else')&&note.trim().length<5}>{busy?'Sending…':'Send'}</button>
    </form>}
  </Sheet>;
}
