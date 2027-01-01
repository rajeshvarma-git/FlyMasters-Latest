import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {useAuth} from '@student/hooks/useAuth';
import {supabase} from '@student/integrations/supabase/client';
import {fetchAssignedChecklists,fetchHelper,type Helper} from '../lib/crmApi';
import {loadStudentInbox,type StudentInboxItem} from '../lib/studentInbox';
import {collectStudentShortlistKeys,shortlistBelongsToStudent} from '../lib/studentShortlists';
import {documentRows} from './documentRows.mjs';
import {nextStep,type Step} from './Journey';
import {plural,type StepItem} from './ui';

type App={id:string;status:string;course_name?:string|null;intake_term?:string|null;university_name?:string|null;reply_by?:string|null;student_offer_answer?:string|null};
export type Summary={
  step:Step; apps:App[]; choices:number; suggestions:number; toUpload:number; required:number; approved:number;
  planReady:boolean; counselor:string;
  /** Set until the person becomes a student: who calls them, and when. */
  helper?:Helper|null;
};
export const SummaryContext=createContext<{summary:Summary|null;failed:boolean;reload:()=>void;inbox:StudentInboxItem[]}>({summary:null,failed:false,reload:()=>{},inbox:[]});
export const useSummary=()=>useContext(SummaryContext);
/** The counselor's first name, or plain words while there is none. */
export function useCounselor(){
  const name=useSummary().summary?.counselor.split(/\s+/)[0] || '';
  return {name,who:name||'your counselor',Who:name||'Your counselor'};
}

const closed=['withdrawn','rejected'];
const applying=['draft','in_progress','returned','pending_counselor','submitted','counselor_approved'];

/** The five parts of the journey, in the words of this student's own records. */
export function journeyStages(s:Summary):StepItem[]{
  const open=s.apps.filter(app=>!closed.includes(app.status));
  const count=(list:string[])=>open.filter(app=>list.includes(app.status)).length;
  const preparing=count(applying),waiting=count(['submitted_to_university','waitlisted']),offers=count(['offer_received']),accepted=count(['offer_accepted','enrolled']);
  const toAnswer=open.filter(app=>app.status==='offer_received'&&!app.student_offer_answer).length;
  const applications=[offers+accepted && plural(offers+accepted,'offer'),waiting && waiting+' waiting',preparing && preparing+' being prepared'].filter(Boolean).join(', ');
  const listText=[s.choices && plural(s.choices,'choice'),s.suggestions && plural(s.suggestions,'new suggestion')].filter(Boolean).join(', ');
  return [
    {state:s.planReady?'done':'now',title:'Profile',sub:s.planReady?'Complete':'Add your study plan',to:'/student/profile?section=plan'},
    {state:s.suggestions||!(s.choices||open.length)?'now':'done',title:'My list',sub:listText||(open.length?'With your counselor':'Save the courses you like'),to:'/student/shortlists'},
    {state:s.toUpload?'now':s.required?(s.approved>=s.required?'done':'now'):'next',title:'Documents',
      sub:s.toUpload?s.toUpload+' to upload':s.required?(s.approved>=s.required?'All approved':s.approved+' of '+s.required+' approved'):(s.helper?'We will tell you which':'Your counselor will tell you which'),to:'/student/documents'},
    {state:!open.length?'next':preparing||waiting||offers?'now':'done',title:'Applications',sub:applications||(s.helper?'We apply for you':'Your counselor applies for you'),to:'/student/applications'},
    {state:offers?'now':accepted&&!preparing&&!waiting?'done':'next',title:'Offer and visa',
      sub:toAnswer?plural(toAnswer,'offer')+' to answer':offers?'Answered. Your counselor replies':accepted?'Offer accepted. Visa tracking is coming soon':'Opens after your first offer',to:offers||accepted?'/student/applications':undefined},
  ];
}

async function read(user:{id:string;email?:string|null}):Promise<Summary>{
  const [shortlist,saved,apps,lead,profile,assigned,requests,documents,helping]=await Promise.all([
    supabase.from('university_shortlists').select('*'),
    supabase.from('user_favorites').select('*').eq('user_id',user.id),
    supabase.from('applications').select('id, university_name, course_name, intake_term, status, reply_by, student_offer_answer').eq('user_id',user.id),
    supabase.from('student_leads').select('*').eq('user_id',user.id).maybeSingle(),
    supabase.from('profiles').select('*').eq('user_id',user.id).maybeSingle(),
    fetchAssignedChecklists().catch(()=>null),
    supabase.from('document_requests').select('*').eq('student_id',user.id).in('status',['pending','uploaded']),
    supabase.from('documents').select('*').eq('user_id',user.id),
    fetchHelper().catch(()=>null),
  ]) as any[];
  if(shortlist.error||apps.error)throw new Error('Could not load your progress.');
  const keys=collectStudentShortlistKeys(user as any,lead.data?[lead.data]:[]);
  const rows=(shortlist.data||[]).filter((row:any)=>shortlistBelongsToStudent(row,user as any,keys));
  const settled=(row:any)=>row.student_consent||row.application_id||['consented','applied'].includes(row.status||'');
  const declined=(row:any)=>row.student_decision==='declined'||row.status==='declined';
  const pending=rows.filter((row:any)=>!settled(row)&&!declined(row));
  const suggestions=pending.filter((row:any)=>row.source!=='student').length;
  const listed=new Set(rows.map((row:any)=>String(row.university_id||'')));
  const appRows:App[]=apps.data||[];
  // Counted the way the Documents page shows them: checklist and single requests together, each document once.
  const items:any[]=assigned?.activated?assigned.checklists.flatMap((list:any)=>list.items.map((item:any)=>({...item,country:item.country??list.country}))):[];
  const asked:any[]=requests.data||[];
  const files:any[]=(documents.data||[]).filter((file:any)=>file.archived!==true);
  const docs=documentRows(items,asked,files) as {rows:any[];total:number;done:number};
  const same=(a:any,b:any)=>a.document_type?.trim().toLowerCase()===b.document_type?.trim().toLowerCase();
  const waitingUpload=docs.rows.filter(row=>!row.complete&&(row.needsFix||(row.is_required&&!row.file&&!['uploaded','under_review'].includes(row.status)))
    &&(row.upload_allowed||asked.some(request=>same(request,row))));
  const single=waitingUpload.filter(row=>!items.some(item=>same(item,row))).map(row=>({...row,upload_allowed:true,is_required:true,status:row.needsFix?'resubmit':'pending'}));
  const work={...assigned,checklists:[...(assigned?.checklists||[]),{items:single}]} as any;
  let counselor='';
  if(lead.data?.assigned_counselor_id){
    const {data}=await supabase.from('profiles').select('user_id, first_name, last_name').in('user_id',[lead.data.assigned_counselor_id]) as any;
    counselor=[data?.[0]?.first_name,data?.[0]?.last_name].filter(Boolean).join(' ');
  }
  const extras=lead.data?.preferences||{};
  const plan=profile.data||{};
  const helper=helping?.helping&&!counselor?helping as Helper:null;
  const choices=rows.filter((row:any)=>row.source==='student'?!declined(row):settled(row)).length+(saved.data||[]).filter((row:any)=>!listed.has(String(row.university_id))).length;
  const planReady=Boolean((plan.target_degree||extras.target_degree)&&(plan.course_preferences||extras.course_preferences||lead.data?.field_of_interest)&&
      (plan.interested_countries?.length||lead.data?.preferred_countries?.length||extras.interested_countries?.length));
  return {
    step:nextStep(work,appRows.map(app=>app.status),pending.length>0,!lead.error&&!lead.data?.assigned_counselor_id,appRows,helper?{planReady,choices,call:helper.call}:undefined),
    apps:appRows, counselor, helper, choices, planReady,
    suggestions,
    toUpload:waitingUpload.length,
    required:docs.total, approved:docs.done,
  };
}

export function SummaryProvider({children}:{children:React.ReactNode}){
  const {user}=useAuth();
  const {pathname}=useLocation();
  const [summary,setSummary]=useState<Summary|null>(null);
  const [failed,setFailed]=useState(false);
  const [inbox,setInbox]=useState<StudentInboxItem[]>([]);
  const last=useRef(0);
  const id=user?.id;
  const reload=useCallback(()=>{
    if(!user)return;
    const mine=last.current=Date.now();
    loadStudentInbox(user.id).then(items=>{if(last.current===mine)setInbox(items);}).catch(()=>{});
    read(user).then(next=>{if(last.current===mine){setSummary(next);setFailed(false);}}).catch(()=>{if(last.current===mine)setFailed(true);});
  },[id]);
  useEffect(()=>{setSummary(null);setInbox([]);last.current=0;},[id]);
  // A new page shows fresh numbers, but quick moves between pages do not ask the server each time.
  useEffect(()=>{if(Date.now()-last.current>5000)reload();},[pathname,reload]);
  useEffect(()=>{
    const timer=window.setInterval(()=>{if(!document.hidden)reload();},30000);
    return ()=>window.clearInterval(timer);
  },[reload]);
  return <SummaryContext.Provider value={{summary,failed,reload,inbox}}>{children}</SummaryContext.Provider>;
}
