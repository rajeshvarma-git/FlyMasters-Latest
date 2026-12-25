import { indiaDate, dueLabel, replyLabel } from '../../../shared/documentDue.mjs';
import React from 'react';
import type {fetchAssignedChecklists} from '../lib/crmApi';
export type Step = { title: string; detail: string; action: string; to: string };

export function nextStep(assigned: Awaited<ReturnType<typeof fetchAssignedChecklists>> | null, statuses: string[], consent: boolean, waiting=false,
  applications: {status:string; reply_by?:string|null; university_name?:string|null}[] = []): Step {
  const track = { action: 'View applications', to: '/student/applications' };
  const today = indiaDate();
  const hasOffer = statuses.some(status => ['offer_received','offer_accepted','enrolled'].includes(status));
  const available = assigned?.checklists.flatMap(list => list.items)
    .filter(item => !item.already_available && (item.upload_allowed || hasOffer)) || [];
  const returned = available.filter(item => item.status === 'resubmit');
  const missing = available.filter(item => item.status === 'pending' && !item.document_id && item.is_required);
  const upload = { action: 'Open documents', to: '/student/documents' };
  const offers = applications.filter(app => app.status === 'offer_received');
  const tasks = [
    ...[...returned,...missing].map(item => ({
      item,
      urgent:item.status === 'resubmit' || Boolean(item.due_date && item.due_date < today),
      date:item.due_date,
      label:[item.document_type, !item.upload_allowed && "Waiting for upload access", dueLabel(item.due_date), item.status === 'resubmit' && (item.rejection_reason || 'Please provide a corrected file.')].filter(Boolean).join(' · ')
    })),
    ...offers.map(app => ({
      item:null,
      urgent:Boolean(app.reply_by && app.reply_by < today), date:app.reply_by,
      label:[app.university_name || 'Offer', replyLabel(app.reply_by)].filter(Boolean).join(' · ')
    }))
  ].sort((a,b)=>Number(b.urgent)-Number(a.urgent) || (a.date || '9999').localeCompare(b.date || '9999'));
  const detail = [...new Set(tasks.map(task=>task.label))].join(', ');
  const first = tasks[0];
  if (first?.item === null && !returned.length)
    return { ...track, title:'Review your offer', detail };
  if (first?.item && !first.item.upload_allowed)
    return { ...upload, title:'Check your document requests', detail };
  const correction = tasks.find(task=>task.item?.status === 'resubmit' && task.item.upload_allowed)?.item;
  if (correction) return { ...upload, title: 'Re-upload ' + correction.document_type, detail };
  if (missing.length && (hasOffer || !consent || tasks.some(task=>task.urgent)))
    return { ...upload, title:'Upload your documents', detail };
  if (statuses.includes('offer_received'))
    return { ...track, title: 'Track your applications', detail: [detail, 'Review your offer and respond to your counselor.'].filter(Boolean).join(' · ') };
  if (hasOffer) return { ...track, title: 'Offer accepted', detail: 'You have completed the application journey.' };
  if (consent) return { title:'Review your shortlist', detail:'Your counselor needs your consent before applying.', action:'Review choices', to:'/student/shortlists' };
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
      <span className="flex justify-between font-bold">Your journey <span className="text-sm text-blue-700">Step {stage+1} of 5 ›</span></span>
      <span className="grid grid-cols-5 gap-1 text-center text-xs mt-4">
        {stages.map(([label],i)=><span key={label} aria-current={i===stage?'step':undefined}
          className={i===stage?'font-bold text-blue-700':''}>
          <span className={'block h-1.5 rounded-full mb-2 '+(i<stage||accepted&&i===3?'bg-emerald-600':i===stage?'bg-blue-600':'bg-slate-200')}/>
          {label}{i<stage||accepted&&i===3?' ✓':''}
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
    <span className="fm-action">{step.action} →</span>
  </div>;
}
