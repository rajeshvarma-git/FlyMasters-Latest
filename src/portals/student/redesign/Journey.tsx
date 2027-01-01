import { indiaDate, dueLabel, replyLabel } from '../../../shared/documentDue.mjs';
import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {callWhen} from './Helper';
import {Check,ChevronDown} from 'lucide-react';
import {Pair,Steps,type StepItem} from './ui';
import type {fetchAssignedChecklists} from '../lib/crmApi';
export type Step = { title: string; detail: string; action: string; to: string; done?: boolean };

function shortReason(reason?: string | null) {
  const text = reason?.trim().replace(/\s+/g, ' ') || '';
  return text.length > 160 ? text.slice(0, 159).replace(/\s+\S*$/, '') + '…' : text;
}

function journeyComplete(statuses: string[]) {
  return statuses.some(status => ['offer_accepted','enrolled'].includes(status)) &&
    statuses.every(status => ['offer_accepted','enrolled','withdrawn','rejected'].includes(status));
}

export function nextStep(assigned: Awaited<ReturnType<typeof fetchAssignedChecklists>> | null, statuses: string[], consent: boolean, waiting=false,
  applications: {status:string; reply_by?:string|null; university_name?:string|null; student_offer_answer?:string|null}[] = [],
  before?: {planReady:boolean; choices:number; call:{date:string;time:string}|null}): Step {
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
  if (journeyComplete(statuses)) return { ...track, title:'Offer accepted', detail:'You have completed the application journey.', done:true };
  if (statuses.some(s => !['withdrawn','rejected'].includes(s)))
    return { ...track, title:'Track your applications', detail:'See the latest status from your counselor.' };
  // Not a student yet: one small thing at a time, and always a person at the other end.
  if(before){
    if(!before.planReady)return {title:'Tell us what you want to study',detail:'A few short answers. Then you see courses that fit you.',action:'Answer now',to:'/student/profile?section=plan'};
    if(!before.choices)return {title:'Save the courses you like',detail:'Press the heart on a course. We talk about your choices on the call.',action:'See my courses',to:'/student/universities'};
    if(!before.call)return {title:'Talk to us about your choices',detail:'Choose a time that is good for you and your family.',action:'Choose a time',to:'/student?call=1'};
    return {title:'We call you '+callWhen(before.call),detail:'Write your questions now, so that nothing is forgotten on the call.',action:'Write a question',to:'/student/messages'};
  }
  if(waiting)return {title:'Finding your counselor',detail:'Until then, save the courses you like.',action:'See my courses',to:'/student/universities'};
  return { title:'Save your first courses', detail:'Your counselor checks your list and applies for you.', action:'See my courses', to:'/student/universities' };
}


/** The five parts of the journey on one card. Finished parts at the start fold into one line, so the eye lands on what is open. */
export function Journey({stages}:{stages:StepItem[]}){
  const [open,setOpen]=useState(false);
  const first=stages.findIndex(stage=>stage.state!=='done');
  const finished=first<0?stages.length:first;
  const all=finished===stages.length;
  const folds=finished>1;
  return <section className="st-card st-stack" aria-labelledby="journey-title">
    <h2 id="journey-title" className={all?'sr-only':undefined}>Your journey</h2>
    {folds&&<button type="button" className="st-fold" aria-expanded={open} aria-controls="journey-steps" onClick={()=>setOpen(value=>!value)}>
      <span className="st-mark"><Check size={14} strokeWidth={3} aria-hidden/></span>
      <span className="st-grow st-tight"><span className="st-strong">{all?'All '+finished+' steps done':finished+' steps done'}</span>
        <span className="fm-help">{open?'Hide':all?'See your journey':stages.slice(0,finished).map(stage=>stage.title).join(', ')}</span></span>
      <ChevronDown size={18} aria-hidden/></button>}
    <div id="journey-steps">{(!all||open)&&<Steps items={folds&&!open?stages.slice(finished):stages} label="Your journey"/>}</div>
  </section>;
}

/** Everything is finished: what was won, with nothing left to press. */
export function DoneCard({app,counselor}:{app?:{university_name?:string|null;course_name?:string|null;intake_term?:string|null};counselor:string}){
  const course=app?.course_name?.split(' · ')[0].trim();
  return <section className="st-done" aria-labelledby="done-title">
    <div className="st-row"><span className="st-mark"><Check size={20} strokeWidth={3} aria-hidden/></span>
      <div><h2 id="done-title">You’re all set</h2><p>Your offer is accepted. {counselor} guides you on the next steps.</p></div></div>
    {app&&<Link className="st-list" to="/student/applications" aria-label="Open my accepted application">
      {app.university_name&&<Pair label="University" value={app.university_name}/>}
      {course&&<Pair label="Course" value={course}/>}
      {app.intake_term&&<Pair label="Starts" value={app.intake_term.replace(/^starts\s+/i,'')}/>}
    </Link>}
  </section>;
}

/** Who helps the student, one tap away. */
export function CounselorCard({name}:{name:string}){
  const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return <section className="st-card st-stack" aria-label="Your counselor">
    <div className="st-row"><span className="st-avatar" aria-hidden>{initials}</span><div className="st-grow"><p className="st-strong">{name}</p><p className="fm-help">Your counselor</p></div></div>
    <div className="st-two"><Link className="st-btn st-soft" to="/student/messages">Chat</Link>
      <Link className="st-btn st-soft" to="/student/messages" state={{draft:'Please call me'}}>Ask for a call</Link></div>
  </section>;
}
/** The one thing to do now. Quiet when there is nothing for the student to do. */
export function ActionCard({step}:{step:Step}){
  return <section className="st-next" aria-labelledby="next-title">
    <div><small>Do this next</small><h2 id="next-title">{step.title}</h2><p>{step.detail}</p></div>
    <Link className="st-btn" to={step.to}>{step.action}</Link>
  </section>;
}
