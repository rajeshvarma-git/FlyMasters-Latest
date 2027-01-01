import {useEffect,useState} from 'react';
import {apiUrl} from '@student/lib/apiBase';
import {supabase} from '@student/integrations/supabase/client';
import {useToast} from '@student/hooks/use-toast';
import {PHONE_LINK} from '@student/lib/contact';
import {REPORT_ABOUT,REPORT_REASONS,reasonLabel,aboutLabel} from '../../../shared/reportReasons.mjs';
import {MIN_REASON,reasonLength,reasonProblem} from '../../../shared/reasonRule.mjs';
import {Chip,Choices,Screen} from './ui';

type Report={id:string;category:string;about:string;reason:string;status:string;reply:string;created_at:string};
const state:Record<string,{label:string;tone:'warning'|'info'|'success'|'neutral'}>={
  open:{label:'Sent',tone:'info'},reviewing:{label:'We are checking',tone:'warning'},resolved:{label:'Done',tone:'success'},dismissed:{label:'Closed',tone:'neutral'}};

async function call<T>(path:string,body?:unknown):Promise<T>{
  const {data:{session}}=await supabase.auth.getSession();
  const response=await fetch(apiUrl('/api/comms/escalations'+path),{method:body?'POST':'GET',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+(session?.access_token||'')},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'This did not work. Please try again.');
  return result as T;
}

/** A student tells the managers about a problem. The person it is about never sees it. */
export function ReportProblem(){
  const {toast}=useToast();
  const [reports,setReports]=useState<Report[]>([]);
  const [about,setAbout]=useState('');
  const [category,setCategory]=useState('');
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState('');
  const load=()=>{void call<{reports:Report[]}>('/mine').then(data=>setReports(data.reports)).catch(()=>undefined);};
  useEffect(load,[]);
  const length=reasonLength(note);
  const needed=category==='other'||length>0;

  async function send(){
    const wrong=!about?'Choose who it is about.':!category?'Choose what the problem is.':needed?reasonProblem(note,'note'):'';
    setProblem(wrong);
    if(wrong||busy)return;
    setBusy(true);
    try{
      await call('',{about,category,reason:note.trim()});
      toast({title:'Your report was sent',description:'A manager reads it. The answer comes here.'});
      setAbout('');setCategory('');setNote('');load();
    }catch(error){setProblem(error instanceof Error?error.message:'This did not work. Please try again.');}
    finally{setBusy(false);}
  }
  return <Screen read title="Report a problem" sub="Only our managers read this. The person it is about does not see it." back={{to:'/student/profile',label:'Me'}}>
    <form className="st-stack" onSubmit={event=>{event.preventDefault();void send();}}>
      <Choices label="Who is it about?" value={about} onChange={value=>{setAbout(value);setProblem('');}} options={REPORT_ABOUT.map(item=>({value:item.code,label:item.label}))}/>
      <Choices label="What is the problem?" value={category} onChange={value=>{setCategory(value);setProblem('');}} options={REPORT_REASONS.map(item=>({value:item.code,label:item.label}))}/>
      <div className="st-field"><label htmlFor="report-note">{category==='other'?'Tell us what happened':'Anything to add? (not required)'}</label>
        <textarea id="report-note" rows={4} maxLength={1000} value={note} aria-describedby="report-count" onChange={event=>{setNote(event.target.value);setProblem('');}}/>
        <small id="report-count">{needed&&length<MIN_REASON?MIN_REASON-length+' more letters needed':'Do not write a password or a card number.'}</small></div>
      {problem&&<p role="alert" className="st-note" data-tone="danger">{problem}</p>}
      <button className="st-btn" disabled={busy}>{busy?'Sending…':'Send report'}</button>
      <a className="st-btn st-line" href={PHONE_LINK}>It is urgent, call us</a>
    </form>
    {reports.length>0&&<section className="st-stack"><h2>My reports</h2>{reports.map(item=><article key={item.id} className="st-card st-tight">
      <div className="st-between"><strong>{reasonLabel(item.category)}</strong><Chip tone={state[item.status]?.tone||'info'}>{state[item.status]?.label||'Sent'}</Chip></div>
      <p className="fm-help">{[aboutLabel(item.about),new Date(item.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short'})].filter(Boolean).join(', ')}</p>
      {item.reason!==reasonLabel(item.category)&&<p>{item.reason}</p>}
      {item.reply&&<p className="st-note"><strong>Our answer: </strong>{item.reply}</p>}
    </article>)}</section>}
  </Screen>;
}
