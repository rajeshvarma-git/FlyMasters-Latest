import {BranchChange} from './BranchChange';
import React from 'react';
import { Link } from 'react-router-dom';
import {ArrowRight,ChevronRight} from 'lucide-react';
import {useAuth} from '@student/hooks/useAuth';
import {whatsappLink} from '@student/lib/contact';

export function Me(){
  const {signOut,userProfile}=useAuth();
  const name=[userProfile?.first_name,userProfile?.last_name].filter(Boolean).join(' ');
  return <div className="mobile-page-content space-y-5">
    <header>
      <h1 className="text-3xl">Me</h1>
      {name && <p className="font-bold break-words">{name}</p>}
      {userProfile?.phone && <p dir="ltr">{userProfile.phone}</p>}
    </header>
    <section className="fm-panel space-y-4">
      <h2 className="text-xl">My profile</h2>
      <p>Keep your qualifications, study goals and contact details up to date.</p>
      <Link className="fm-action" to="/student/profile">Edit profile<ArrowRight aria-hidden size={18}/></Link>
    </section>
    <nav className="fm-panel divide-y" aria-label="My account">
      {['My list','Documents','Applications','Updates'].map((label,i)=>
        <Link key={label} className="flex justify-between items-center min-h-14 font-bold" to={'/student/'+['shortlists','documents','applications','notifications'][i]}>{label}<ChevronRight aria-hidden size={18} className="text-[var(--muted-ink)]"/></Link>)}
      <Link className="flex justify-between items-center min-h-14 font-bold" to="/student?journey=open">My journey<ChevronRight aria-hidden size={18} className="text-[var(--muted-ink)]"/></Link>
      <BranchChange/>
      <Link className="flex items-center min-h-14 text-red-700" to="/student/profile?section=delete">Delete my account</Link>
    </nav>
    <div className="flex flex-wrap gap-x-5 text-[var(--link)]">
      <a className="py-4" href={whatsappLink('Hi, I need help with my study abroad application.')}>WhatsApp support</a>
      <a className="py-4" href="tel:+919259597979">Call support</a>
      <button className="py-4" type="button" onClick={()=>void signOut()}>Sign out</button>
    </div>
    <footer className="flex gap-5 text-blue-700">
      <Link className="py-4" to="/privacy">Privacy</Link><Link className="py-4" to="/terms">Terms</Link>
    </footer>
  </div>;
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

export function EmailDetails({email}:{email?:string}){
  return <section className="mobile-page-content space-y-4">
    <h1 className="fm-title">Email for offer letters</h1>
    {email&&<p className="fm-panel">{email}</p>}
    <p>Email verification by code is unavailable. If this address needs changing, contact your counselor.</p>
    <Link className="fm-action" to="/student/messages">Open chat</Link>
    <Link className="block py-4" to="/student">Back to Home</Link>
  </section>;
}
