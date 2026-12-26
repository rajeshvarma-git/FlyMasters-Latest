import { indiaDate, dueLabel, replyLabel } from '../../../shared/documentDue.mjs';
import React from 'react';
import {Link} from 'react-router-dom';
import {Steps,type StepItem} from './ui';
import type {fetchAssignedChecklists} from '../lib/crmApi';
export type Step = { title: string; detail: string; action: string; to: string };

function shortReason(reason?: string | null) {
  const text = reason?.trim().replace(/\s+/g, ' ') || '';
  return text.length > 160 ? text.slice(0, 159).replace(/\s+\S*$/, '') + '…' : text;
}

function journeyComplete(statuses: string[]) {
  return statuses.some(status => ['offer_accepted','enrolled'].includes(status)) &&
    statuses.every(status => ['offer_accepted','enrolled','withdrawn','rejected'].includes(status));
}

export function nextStep(assigned: Awaited<ReturnType<typeof fetchAssignedChecklists>> | null, statuses: string[], consent: boolean, waiting=false,
  applications: {status:string; reply_by?:string|null; university_name?:string|null; student_offer_answer?:string|null}[] = []): Step {
  // An offer the student has answered is with the counselor now.
  const offerOpen = applications.length ? applications.some(app => app.status === 'offer_received' && !app.student_offer_answer) : statuses.includes('offer_received');
  const track = { action: 'Open applications', to: '/student/applications' };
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
        title: (returned ? 'Send again: ' : 'Upload ') + item.document_type,
        detail: (returned && shortReason(item.rejection_reason)) || dueLabel(item.due_date,today) ||
          (returned ? 'Please provide a corrected file.' : 'Your counselor needs this document.')
      }
    });
  }
  for (const offer of applications) {
    if (offer.status !== 'offer_received' || offer.student_offer_answer) continue;
    tasks.push({
      urgent: Boolean(offer.reply_by && offer.reply_by < today),
      date: offer.reply_by,
      step: {
        ...track,
        title: offer.university_name ? 'Review your offer from ' + offer.university_name : 'Review your offer',
        detail: replyLabel(offer.reply_by,today) || 'Say yes or no to this offer.'
      }
    });
  }
  tasks.sort((a,b)=>Number(b.urgent)-Number(a.urgent) || (a.date || 'undated').localeCompare(b.date || 'undated'));
  const first = tasks[0];
  if (first && (first.urgent || first.date || !consent || offerOpen)) return first.step;
  if (offerOpen)
    return { ...track, title:'Review your offer', detail:'Say yes or no to this offer.' };
  if (consent) return { title:'Check your list', detail:'Your counselor needs your permission before applying.', action:'Open my list', to:'/student/shortlists' };
  if (journeyComplete(statuses)) return { ...track, title:'Offer accepted', detail:'You have completed the application journey.' };
  if (statuses.some(s => !['withdrawn','rejected'].includes(s)))
    return { ...track, title:'Track your applications', detail:'See the latest status from your counselor.' };
  if(waiting)return {title:'Finding your counselor',detail:'Until then, save the courses you like.',action:'See my courses',to:'/student/universities'};
  return { title:'Save your first courses', detail:'Your counselor checks your list and applies for you.', action:'See my courses', to:'/student/universities' };
}


/** The five parts of the journey on one card. */
export function Journey({stages}:{stages:StepItem[]}){
  return <section className="st-card st-stack" aria-labelledby="journey-title">
    <h2 id="journey-title">Your journey</h2>
    <Steps items={stages} label="Your journey"/>
  </section>;
}
/** The one thing to do now. Quiet when there is nothing for the student to do. */
export function ActionCard({step}:{step:Step}){
  return <section className="st-next" aria-labelledby="next-title">
    <div><small>Do this next</small><h2 id="next-title">{step.title}</h2><p>{step.detail}</p></div>
    <Link className="st-btn" to={step.to}>{step.action}</Link>
  </section>;
}
