import React from 'react';
import {Link} from 'react-router-dom';
import {Bell} from 'lucide-react';
import {LoadFailure} from '@shared/ScreenState';
import {useAuth} from '@student/hooks/useAuth';
import {ActionCard,Journey} from '../../../redesign/Journey';
import {journeyStages,useSummary} from '../../../redesign/summary';
import {Loading,Logo,when} from '../../../redesign/ui';
import {studentFirstName} from './studentIdentity';

function greeting(){
  const hour=new Date().getHours();
  return hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
}

/** Home: the one thing to do next, where the student is, and what changed. */
export function StudentDashboard(){
  const {user,userProfile}=useAuth();
  const {summary,failed,reload,inbox}=useSummary();
  const name=studentFirstName(user,userProfile);
  const unread=inbox.filter(item=>!item.is_read).length;
  if(!summary)return failed?<section className="st-screen"><LoadFailure message="Your progress could not be loaded." retry={reload}/></section>:<Loading label="Loading your progress"/>;
  return <section className="st-screen">
    <div className="st-head st-only-phone-flex"><Logo/>
      <Link className={'st-icon st-only-phone'+(unread?' st-dot':'')} to="/student/notifications" aria-label={unread?'Updates, '+unread+' unread':'Updates'}><Bell size={20} aria-hidden/></Link>
    </div>
    <h1>{greeting()}{name?', '+name:''}</h1>
    <ActionCard step={summary.step}/>
    <div className="st-cols">
      <Journey stages={journeyStages(summary)}/>
      <section className="st-list st-only-wide" aria-labelledby="home-updates">
        <div className="st-item"><h2 id="home-updates" className="st-grow">Updates</h2><Link className="st-link" to="/student/notifications">See all</Link></div>
        {inbox.length?inbox.slice(0,4).map(item=><Link key={item.id} className="st-item" to="/student/notifications">
          <span className="st-unread" data-on={!item.is_read||undefined}/><span className="st-grow st-tight"><span className={item.is_read?undefined:'st-strong'}>{item.title}</span><span className="fm-help">{when(item.created_at)}</span></span></Link>)
          :<p className="st-item fm-help">Nothing new. We will tell you here when something changes.</p>}
      </section>
    </div>
  </section>;
}
