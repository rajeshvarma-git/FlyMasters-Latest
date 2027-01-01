import React,{useState} from 'react';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {callDays} from '../../../shared/callSlots.mjs';
import {indiaDay} from '../../../shared/callRules.mjs';
import {chooseCall,type Helper} from '../lib/crmApi';
import {Sheet} from './ui';

const week=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
/** "today", "tomorrow" or "Thursday 7 January". Dates are days in India. */
export function callDay(date:string,now=new Date()){
  if(date===indiaDay(now))return 'today';
  if(date===indiaDay(now,1))return 'tomorrow';
  const day=new Date(date+'T00:00:00Z');
  return week[day.getUTCDay()]+' '+day.getUTCDate()+' '+months[day.getUTCMonth()];
}
/** "16:30" becomes "4:30 pm". */
export const callClock=(time:string)=>{const [hour,minute]=time.split(':').map(Number);return (hour%12||12)+(minute?':'+String(minute).padStart(2,'0'):'')+(hour<12?' am':' pm');};
export const callWhen=(call:{date:string;time:string},now=new Date())=>callDay(call.date,now)+(call.time?' at '+callClock(call.time):'');
const upper=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1);

/** Before joining: one person with a name, the next call, and two ways to reach them. */
export function HelperCard({helper,saved}:{helper:Helper;saved:()=>void}){
  const [params]=useSearchParams(),navigate=useNavigate();
  const [open,setOpen]=useState(false);
  const shown=open||params.get('call')==='1';
  const close=()=>{setOpen(false);if(params.has('call'))navigate('/student',{replace:true});};
  return <section className="st-card st-stack" aria-label="Who helps you">
    <div className="st-row"><span className="st-avatar" aria-hidden>{helper.name?helper.name[0].toUpperCase():'FM'}</span>
      <div className="st-grow"><p className="st-strong">{helper.name?helper.name+' helps you':'Our team helps you'}</p>
        <p className="fm-help">{helper.call?'Next call: '+callWhen(helper.call):'No call is planned yet'}</p></div></div>
    <div className="st-two"><Link className="st-btn st-soft" to="/student/messages">Ask a question</Link>
      <button type="button" className="st-btn st-soft" onClick={()=>setOpen(true)}>{helper.call?'Change the time':'Choose a time'}</button></div>
    <Sheet open={shown} onClose={close} title="When can we call you?" sub="Your family can join the call too.">
      <CallTime saved={()=>{close();saved();}}/></Sheet>
  </section>;
}

function CallTime({saved}:{saved:()=>void}){
  const [days]=useState(()=>callDays());
  const [date,setDate]=useState(days[0].date),[time,setTime]=useState('');
  const [busy,setBusy]=useState(false),[problem,setProblem]=useState('');
  const day=days.find(item=>item.date===date)||days[0];
  const save=async()=>{
    if(!time||busy)return;
    setBusy(true);setProblem('');
    try{await chooseCall(date,time);saved();}
    catch(error){setProblem(error instanceof Error?error.message:'This could not be saved. Please try again.');setBusy(false);}
  };
  const group=(label:string,list:{value:string;label:string}[],value:string,pick:(value:string)=>void)=><div className="st-stack" role="group" aria-label={label}><p className="st-strong">{label}</p>
    <div className="st-choices">{list.map(item=><button key={item.value} type="button" className="st-choice" aria-pressed={item.value===value} onClick={()=>pick(item.value)}>{item.label}</button>)}</div></div>;
  return <div className="st-stack" style={{gap:20}}>
    {group('Day',days.map(item=>({value:item.date,label:upper(callDay(item.date))})),date,value=>{setDate(value);if(!days.find(item=>item.date===value)?.times.includes(time))setTime('');})}
    {group('Time in India',day.times.map(value=>({value,label:callClock(value)})),time,setTime)}
    {problem&&<p role="alert" className="st-note" data-tone="danger">{problem}</p>}
    <button type="button" className="st-btn" disabled={!time||busy} onClick={()=>void save()}>{busy?'Saving…':time?'Call me '+callWhen({date,time}):'Choose a time'}</button>
  </div>;
}
