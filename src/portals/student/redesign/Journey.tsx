import React from 'react';
import {ArrowRight,Check,ChevronRight} from 'lucide-react';
import type {fetchAssignedChecklists} from '../lib/crmApi';
export type Step = { title: string; detail: string; action: string; to: string };

export function nextStep(assigned: Awaited<ReturnType<typeof fetchAssignedChecklists>> | null, statuses: string[], consent: boolean, waiting=false): Step {
  const track = { action: 'View applications', to: '/student/applications' };
  if (statuses.some(s => ['offer_accepted','enrolled'].includes(s)))
    return { ...track, title: 'Offer accepted', detail: 'You have completed the application journey.' };
  if (statuses.includes('offer_received'))
    return { ...track, title: 'Track your applications', detail: 'Review your offer and respond to your counselor.' };
  const available = assigned?.checklists.flatMap(list => list.items).filter(item => item.upload_allowed && !item.already_available);
  const rejected = available?.find(item => item.status === 'resubmit');
  const upload = { action: 'Open documents', to: '/student/documents' };
  if (rejected) return { ...upload, title: 'Re-upload ' + rejected.document_type, detail: rejected.rejection_reason || 'Please provide a corrected file.' };
  if (consent) return { title:'Review your shortlist', detail:'Your counselor needs your consent before applying.', action:'Review choices', to:'/student/shortlists' };
  const missing = available?.filter(item => item.status === 'pending' && !item.document_id && item.is_required);
  if (missing?.length) return { ...upload, title:'Upload your documents', detail:[...new Set(missing.map(item => item.document_type))].join(', ') };
  if (statuses.some(s => !['withdrawn','rejected','draft'].includes(s)))
    return { ...track, title:'Track your applications', detail:'See the latest status from your counselor.' };
  if(waiting)return {title:'Finding your counselor',detail:'While we connect you, save universities you like or ask the advisor a question.',action:'See my matches',to:'/student/universities'};
  return { title:'Build your shortlist', detail:'Check your saved choices with your counselor.', action:'View shortlist', to:'/student/shortlists' };
}


const stages=[
 ['Profile','Your WhatsApp number and study plan are confirmed.'],
 ['Shortlist','Save your preferred universities and review suggestions from your counselor.'],
 ['Apply','Check documents and give consent. Your counselor submits the applications.'],
 ['Offer','Review conditions with your counselor and tell them your decision.'],
 ['Visa','Coming soon']
];
export function Journey({statuses,expanded=false}:{statuses:string[];expanded?:boolean}){
  const accepted=statuses.some(s=>['offer_accepted','enrolled'].includes(s));
  const stage=accepted||statuses.includes('offer_received')?3:statuses.some(s=>!['draft','withdrawn','rejected'].includes(s))?2:1;
  return <details open={expanded} className="fm-panel">
    <summary className="cursor-pointer list-none">
      <span className="flex justify-between font-bold">Your journey <span className="inline-flex items-center gap-0.5 text-sm text-blue-700">Step {stage+1} of 5<ChevronRight aria-hidden size={16}/></span></span>
      <span className="flex flex-wrap gap-x-1 gap-y-2 text-center text-xs mt-4">
        {stages.map(([label],i)=><span key={label} aria-current={i===stage?'step':undefined}
          className={'min-w-min flex-1 basis-0 '+(i===stage?'font-bold text-blue-700':'')}>
          <span className={'block h-1.5 rounded-full mb-2 '+(i<stage||accepted&&i===3?'bg-emerald-600':i===stage?'bg-blue-600':'bg-slate-200')}/>
          {label}{(i<stage||accepted&&i===3) && <Check aria-label="done" className="mx-auto mt-0.5 text-emerald-700" size={14}/>}
          {i===4&&<small className="block">Coming soon</small>}
        </span>)}
      </span>
    </summary>
    <ol className="mt-4 divide-y">{stages.map(([name,help],i)=><li key={name} className="py-3">
      <strong>{name}{i===stage?(accepted?' · Accepted':' · You are here'):''}</strong>
      <p className="text-sm text-slate-600">{help}</p>
    </li>)}</ol>
  </details>;
}
export function ActionCard({step}:{step:Step}){
  return <div className="rounded-[18px] bg-[#0F1B2D] p-5 text-white">
    <div className="text-sm font-bold">Do this next</div>
    <h2 className="text-xl mt-2">{step.title}</h2>
    <p className="my-3">{step.detail}</p>
    <span className="fm-action">{step.action}<ArrowRight aria-hidden size={18}/></span>
  </div>;
}
