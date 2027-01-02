import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {MIN_REASON,reasonLength} from '../../../shared/reasonRule.mjs';
import {crmGet,crmPost} from '../lib/crmApi';
import {Screen,Steps,when,type StepItem} from './ui';
import {apiUrl} from '@student/lib/apiBase';
import {useAuth} from '@student/hooks/useAuth';
import {supabase} from '@student/integrations/supabase/client';

type Branch={id:string;name:string;city:string};
const normalize=(s:string)=>s.trim().toLowerCase();

async function branches(signal:AbortSignal):Promise<Branch[]>{
  // Optional lookup. The shared fetch handler shows a blocking-looking API
  // failure notice for any 5xx, even if the caller can continue normally.
  const rows=await new Promise<unknown>(resolve=>{
    const request=new XMLHttpRequest();
    request.open('GET',apiUrl('/api/public/branches'));
    request.responseType='json';
    request.timeout=8000;
    const cancel=()=>request.abort();
    signal.addEventListener('abort',cancel,{once:true});
    request.onloadend=()=>{
      signal.removeEventListener('abort',cancel);
      resolve(request.status===200?request.response:[]);
    };
    request.send();
  });
  if(!Array.isArray(rows))return [];
  return rows.filter(row=>row && typeof row.id==='string' && row.id && typeof row.name==='string' && row.name && typeof row.city==='string')
    .sort((a,b)=>a.city.localeCompare(b.city)||a.name.localeCompare(b.name));
}

export function BranchPicker({error,clear}:{error:string;clear:()=>void}){
  const [rows,setRows]=useState<Branch[]>([]);
  const [city,setCity]=useState('');
  const [query,setQuery]=useState('');
  const [picked,setPicked]=useState<string>();
  useEffect(()=>{
    const controller=new AbortController();
    branches(controller.signal).then(setRows).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if(!rows.length)return null;
  const cityKey=normalize(city);
  const nearby=(row:Branch)=>cityKey!=='' && normalize(row.city)===cityKey;
  const local=rows.filter(nearby);
  const selected=picked??(local.length===1?local[0].id:'');
  const groups=new Map<string,Branch[]>();
  for(const row of [...local,...rows.filter(row=>!nearby(row))]){
    if(row.id!==selected && !normalize(row.city+' '+row.name).includes(normalize(query)))continue;
    const key=normalize(row.city);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  return <>
    <div className="st-field"><label htmlFor="branch-city">Home city</label>
      <input id="branch-city" name="home_city" autoComplete="address-level2" value={city} onChange={e=>{setCity(e.target.value);setPicked(undefined);setQuery('');clear();}}/>
      <small>We use it to find your nearest branch.</small></div>
    <div className="st-field"><label htmlFor="signup-branch">Nearest branch</label>
      {rows.length>8 && <input aria-label="Search branches" placeholder="Search by city or branch" value={query} onChange={e=>setQuery(e.target.value)}/>}
      <select id="signup-branch" name={picked?"branch_id":undefined} value={selected} aria-invalid={!!error} aria-describedby={error?'branch-error':undefined}
        onChange={e=>{setPicked(e.target.value);clear();}}>
        <option value="">Not sure, pick for me</option>
        {Array.from(groups,([key,list])=><optgroup key={key} label={list[0].city}>
          {list.map(row=><option key={row.id} value={row.id}>{row.city}, {row.name}</option>)}
        </optgroup>)}
      </select>
      {error && <p id="branch-error" role="alert" className="st-note" data-tone="danger">{error}</p>}</div>
  </>;
}

type Assignment={branch_name?:string;branch_id?:string};
export function useBranchName(){
  const {user,userProfile}=useAuth();
  const [name,setName]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      const lead=user && (await supabase.from('student_leads').select('*').eq('user_id',user.id).maybeSingle()).data as Assignment|null;
      const record=lead?.branch_id||lead?.branch_name?lead:userProfile as Assignment|null;
      const label=record?.branch_name || (record?.branch_id && (await branches(controller.signal)).find(row=>row.id===record.branch_id)?.name);
      if(!controller.signal.aborted)setName(label||'');
    }
    setName('');
    load().catch(()=>{});
    return ()=>controller.abort();
  },[user?.id,userProfile]);
  return name;
}
type Ask={id:string;status:string;stage?:string;branch:string;steps:{step:string;at:string;note:string}[]};
type Choice={current:string|null;branches:Branch[];request:Ask|null};
const words:Record<string,string>={asked:'Request sent',sent_on:'Sent on to the new branch',accepted:'Approved. Your branch has changed',declined:'Not changed',cancelled:'You took it back'};
/** What happened with the request, and what comes next. */
export function branchSteps(ask:Ask):StepItem[]{
  const done=ask.steps.map(item=>({state:(item.step==='declined'||item.step==='cancelled'?'stop':'done') as StepItem['state'],title:words[item.step]||item.step,sub:item.note||undefined,when:when(item.at)}));
  if(ask.status!=='pending')return done;
  const next={state:'now' as const,title:'The '+ask.branch+' branch decides'};
  return ask.stage==='review'?[...done,{state:'now',title:'Our team checks your request'},{...next,state:'next'}]:[...done,next];
}
export function BranchChange(){
  const name=useBranchName();
  const [data,setData]=useState<Choice|null>(null);
  const [branch,setBranch]=useState(''),[note,setNote]=useState('');
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[problem,setProblem]=useState('');
  const [failed,setFailed]=useState(false);
  const load=()=>{setFailed(false);crmGet<Choice>('/case/me/branch-request').then(setData).catch(()=>setFailed(true));};
  useEffect(load,[]);
  const act=async(path:string,body:unknown)=>{
    setBusy(true);setProblem('');
    try{const result=await crmPost<{request:Ask}>(path,body);setData(old=>old&&{...old,request:result.request});setOpen(false);setNote('');setBranch('');}
    catch(error){setProblem(error instanceof Error?error.message:'This could not be saved. Please try again.');}
    finally{setBusy(false);}
  };
  const ask=data?.request,waiting=ask?.status==='pending',others=(data?.branches||[]).filter(row=>row.id!==data?.current),left=MIN_REASON-reasonLength(note);
  return <Screen read title="My branch" back={{to:'/student/profile',label:'Me'}}>
    <div className="st-card st-tight"><h2>{name||'Not chosen yet'}</h2><p className="fm-help">This Fly Masters office works on your plan.</p></div>
    {failed&&<p role="alert" className="st-note" data-tone="danger">Changing the branch could not be opened. <button type="button" className="st-link" onClick={load}>Try again</button></p>}
    {ask&&<section className="st-card st-stack" aria-labelledby="branch-ask"><h2 id="branch-ask">Your request: {ask.branch}</h2><Steps items={branchSteps(ask)} label="Your request"/>
      {waiting&&<button type="button" className="st-btn st-soft" disabled={busy} onClick={()=>void act('/case/me/branch-request/cancel',{})}>Take it back</button>}</section>}
    {data&&!waiting&&!open&&others.length>0&&data.current&&<button type="button" className={ask?'st-btn st-soft':'st-btn'} onClick={()=>setOpen(true)}>Ask to change branch</button>}
    {open&&<form className="st-card st-stack" onSubmit={event=>{event.preventDefault();if(branch&&left<=0&&!busy)void act('/case/me/branch-request',{branchId:branch,note});}}>
      <div className="st-field"><label htmlFor="new-branch">New branch</label><select id="new-branch" value={branch} onChange={event=>setBranch(event.target.value)}>
        <option value="">Choose a branch</option>{others.map(row=><option key={row.id} value={row.id}>{[row.city,row.name].filter(Boolean).join(', ')}</option>)}</select></div>
      <div className="st-field"><label htmlFor="why-branch">Why do you want to change?</label><textarea id="why-branch" rows={3} maxLength={500} value={note} onChange={event=>setNote(event.target.value)} placeholder="For example: I moved to Vizag last month"/>
        <small>{left>0?left+' more letters needed':'Good'}</small></div>
      <p className="fm-help">Nothing changes until the new branch says yes. Your details and files move with you.</p>
      <div className="st-two"><button type="submit" className="st-btn" disabled={busy||!branch||left>0}>{busy?'Sending…':'Send request'}</button><button type="button" className="st-btn st-soft" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button></div>
    </form>}
    {problem&&<p role="alert" className="st-note" data-tone="danger">{problem}</p>}
    <Link className="st-link" to="/student/messages">Ask a question in Chat</Link>
  </Screen>;
}
