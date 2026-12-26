import './student.css';
import React from 'react';
import {Link} from 'react-router-dom';
import {Steps} from './ui';

const promise=[['Profile','Tell us your goals'],['My list','Save the courses you like'],['Documents','Upload what is needed'],['Applications','Your counselor applies for you'],['Offer and visa','Your counselor guides you']];

/** Every screen before the student's own pages: a form on a phone, with the five steps beside it on a laptop. */
export function Access({children,started,home=true,onSignOut}:{children:React.ReactNode;started?:boolean;home?:boolean;onSignOut?:()=>void}){
  return <div className="fm fm-access">
    <aside className="st-promise">
      <span className="st-brand" style={{color:'#fff'}}>Fly Masters</span>
      <h2>Study abroad, one clear step at a time</h2>
      <Steps label="How it works" items={promise.map(([title,sub],i)=>({title,sub,state:started&&!i?'now' as const:'next' as const}))}/>
    </aside>
    <div className="st-access">
      <header className="st-access-top">{home?<Link to="/" className="st-brand" aria-label="Fly Masters home">Fly Masters</Link>:<span className="st-brand">Fly Masters</span>}
        {onSignOut&&<button type="button" className="st-link" data-tone="ink" onClick={onSignOut}>Sign out</button>}</header>
      {children}
    </div>
  </div>;
}
