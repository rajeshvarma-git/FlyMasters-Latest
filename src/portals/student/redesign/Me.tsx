import React from 'react';
import {Link} from 'react-router-dom';
import {ChevronLeft} from 'lucide-react';
import {useAuth} from '@student/hooks/useAuth';
import { whatsappLink, PHONE_LINK } from '@student/lib/contact';
import {studentDisplayName,studentInitials} from '../components/dashboard/student/studentIdentity';
import {useBranchName} from './BranchChange';
import {ProfileRows,planRows,useProfile} from './profile';
import {Go,Screen} from './ui';

export function Me(){
  const {signOut,user,userProfile}=useAuth();
  const state=useProfile();
  const branch=useBranchName();
  const name=studentDisplayName(user,userProfile);
  const p=state.profile;
  const plan=p?[p.target_degree,p.course_preferences,p.interested_countries.join(', ')].filter(Boolean).join(', '):'';
  return <section className="st-screen">
    <Link className="st-link st-back st-only-phone-flex" to="/student"><ChevronLeft size={18} aria-hidden/>Home</Link>
    <header className="st-row">
      <span className="st-avatar" aria-hidden>{studentInitials(name)}</span>
      <div><h1>{name}</h1>{(p?.phone||userProfile?.phone)&&<p className="fm-help" dir="ltr">{p?.phone||userProfile?.phone}</p>}</div>
    </header>
    <div className="st-cols">
      <section className="st-stack st-only-wide"><h2>My study plan</h2><ProfileRows rows={planRows} state={state}/><p className="fm-help">Your courses come from these answers.</p></section>
      <div className="st-stack">
        <h2 className="st-only-wide">My details</h2>
        <nav className="st-list" aria-label="My details">
          <div className="st-only-phone"><Go title="My study plan" sub={p?plan||'Not added yet':'Your goals and budget'} to="/student/profile?section=plan"/></div>
          <Go title="Passport and marks" sub={p?(p.passport_number?'Passport added':'Passport not added yet'):'For your applications'} to="/student/profile?section=marks"/>
          <Go title="Contact details" sub="WhatsApp number and email" to="/student/profile?section=contact"/>
          <Go title="My branch" sub={branch||'Your Fly Masters office'} to="/student/profile?section=branch"/>
          <Go title="Report a problem" sub="Goes to our managers, not to the person" to="/student/profile?section=report"/>
          <Go title="App guide" sub="Where everything is, and why" to="/student?guide=1"/>
        </nav>
        <h2>Talk to Fly Masters</h2>
        <div className="st-two">
          <a className="st-btn st-soft" href={whatsappLink('Hi, I need help with my study abroad application.')}>WhatsApp</a>
          <a className="st-btn st-soft" href={PHONE_LINK}>Call</a>
        </div>
      </div>
    </div>
    <footer className="st-end">
      <div className="st-between">
        <button type="button" className="st-link" data-tone="ink" onClick={()=>void signOut()}>Sign out</button>
        <Link className="st-link" data-tone="danger" to="/student/profile?section=delete">Delete my account</Link>
      </div>
      <div className="st-row"><Link className="st-link" to="/privacy">Privacy</Link><Link className="st-link" to="/terms">Terms</Link></div>
    </footer>
  </section>;
}
export function Connectivity({initiallyOffline=typeof navigator!=='undefined' && navigator.onLine===false}:{initiallyOffline?:boolean}={}){
  const [offline,setOffline]=React.useState(initiallyOffline);
  React.useEffect(()=>{
    const sync=()=>setOffline(!navigator.onLine);
    window.addEventListener('online',sync);
    window.addEventListener('offline',sync);
    return ()=>{window.removeEventListener('online',sync);window.removeEventListener('offline',sync)};
  },[]);
  return offline?<aside role="status" className="sticky top-0 z-50 border-b bg-amber-50 p-3 text-center text-sm">
    <strong>You’re offline</strong><p>Reconnect before sending a message or saving changes.</p>
  </aside>:null;
}
