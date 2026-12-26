import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Screen} from './ui';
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
export function BranchChange(){
  const name=useBranchName();
  return <Screen read title="My branch" back={{to:'/student/profile',label:'Me'}} foot={<Link className="st-btn st-soft" to="/student/messages">Open chat</Link>}>
    <div className="st-card st-tight"><h2>{name||'Not chosen yet'}</h2><p className="fm-help">Your counselor works from this Fly Masters office. Ask your counselor to change it.</p></div>
  </Screen>;
}
