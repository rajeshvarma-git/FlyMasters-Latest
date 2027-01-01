import React from 'react';
import {Link} from 'react-router-dom';
import {LoadFailure} from '@shared/ScreenState';
import {useAuth} from '@student/hooks/useAuth';
import {ActionCard,CounselorCard,DoneCard,Journey} from '../../../redesign/Journey';
import {journeyStages,useCounselor,useSummary} from '../../../redesign/summary';
import {Loading,Logo,when} from '../../../redesign/ui';
import {HelperCard} from '../../../redesign/Helper';
import {Guide} from '../../../redesign/Guide';
import {isStoreReview} from '../../../lib/studentPreviewMock';
import {studentFirstName} from './studentIdentity';

function greeting(){
  const hour=new Date().getHours();
  return hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
}

/** Home: the one thing to do next, where the student is, and what changed. */
export function StudentDashboard(){
  const {user,userProfile}=useAuth();
  const {summary,failed,reload,inbox}=useSummary();
  const {Who}=useCounselor();
  const name=studentFirstName(user,userProfile);
  if(!summary)return failed?<section className="st-screen"><LoadFailure message="Your progress could not be loaded." retry={reload}/></section>:<Loading label="Loading your progress"/>;
  return <section className="st-screen">
    {user&&!isStoreReview()&&<Guide user={user.id} summary={summary}/>}
    <div className="st-head st-only-phone-flex"><Logo/></div>
    <h1>{greeting()}{name?', '+name:''}</h1>
    {summary.step.done?<DoneCard counselor={Who} app={summary.apps.find(app=>['enrolled','offer_accepted'].includes(app.status))}/>:<ActionCard step={summary.step}/>}
    <div className="st-cols">
      <div className="st-home">{summary.helper&&<HelperCard helper={summary.helper} saved={reload}/>}<Journey stages={journeyStages(summary)}/>{summary.counselor&&<CounselorCard name={summary.counselor}/>}</div>
      <section className="st-list st-only-wide" aria-labelledby="home-updates">
        <div className="st-item"><h2 id="home-updates" className="st-grow">Updates</h2><Link className="st-link" to="/student/notifications">See all</Link></div>
        {inbox.length?inbox.slice(0,4).map(item=><Link key={item.id} className="st-item" to="/student/notifications">
          <span className="st-unread" data-on={!item.is_read||undefined}/><span className="st-grow st-tight"><span className={item.is_read?undefined:'st-strong'}>{item.title}</span><span className="fm-help">{when(item.created_at)}</span></span></Link>)
          :<p className="st-item fm-help">Nothing new. We will tell you here when something changes.</p>}
      </section>
    </div>
  </section>;
}
