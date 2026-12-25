import { indiaDate, dueLabel, replyLabel } from '../../../shared/documentDue.mjs';
import React from 'react';
import type {fetchAssignedChecklists} from '../lib/crmApi';
export type Step = { title: string; detail: string; action: string; to: string };

function shortReason(reason?: string | null) {
  const text = reason?.trim().replace(/\s+/g, ' ') || '';
  return text.length > 80 ? text.slice(0, 79).trimEnd() + '…' : text;
}

function journeyComplete(statuses: string[]) {
  return statuses.some(status => ['offer_accepted','enrolled'].includes(status)) &&
    statuses.every(status => ['offer_accepted','enrolled','withdrawn','rejected'].includes(status));
}

export function nextStep(assigned: Awaited<ReturnType<typeof fetchAssignedChecklists>> | null, statuses: string[], consent: boolean, waiting=false,
  applications: {status:string; reply_by?:string|null; university_name?:string|null}[] = []): Step {
  const track = { action: 'View applications', to: '/student/applications' };
  const today = indiaDate();
  const tasks: {urgent:boolean; date?:string|null; step:Step}[] = [];
  const upload = { action: 'Open documents', to: '/student/documents' };
  for (const item of assigned?.checklists.flatMap(list => list.items) || []) {
    if (!item.upload_allowed || item.already_available) continue;
    const returned = item.status === 'resubmit';
    if (!returned && !(item.status === 'pending' && !item.document_id && item.is_required)) continue;
    tasks.push({
      urgent: returned || Boolean(item.due_date && item.due_date < today),
      date: item.due_date,
      step: {
        ...upload,
        title: (returned ? 'Re-upload ' : 'Upload ') + item.document_type,
        detail: (returned && shortReason(item.rejection_reason)) || dueLabel(item.due_date,today) ||
          (returned ? 'Please provide a corrected file.' : 'Your counselor needs this document.')
      }
    });
  }
  for (const offer of applications) {
    if (offer.status !== 'offer_received') continue;
    tasks.push({
      urgent: Boolean(offer.reply_by && offer.reply_by < today),
      date: offer.reply_by,
      step: {
        ...track,
        title: offer.university_name ? 'Review your offer from ' + offer.university_name : 'Review your offer',
        detail: replyLabel(offer.reply_by,today) || 'Tell your counselor your decision.'
      }
    });
  }
  tasks.sort((a,b)=>Number(b.urgent)-Number(a.urgent) || (a.date || 'undated').localeCompare(b.date || 'undated'));
  const first = tasks[0];
  if (first && (first.urgent || first.date || !consent || statuses.includes('offer_received'))) return first.step;
  if (statuses.includes('offer_received'))
    return { ...track, title:'Review your offer', detail:'Tell your counselor your decision.' };
  if (consent) return { title:'Review your shortlist', detail:'Your counselor needs your consent before applying.', action:'Review choices', to:'/student/shortlists' };
  if (journeyComplete(statuses)) return { ...track, title:'Offer accepted', detail:'You have completed the application journey.' };
  if (statuses.some(s => !['withdrawn','rejected'].includes(s)))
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
  const accepted=journeyComplete(statuses);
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
