import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Link, useLocation} from 'react-router-dom';
import {Menu, X, GraduationCap} from 'lucide-react';
import {useSiteBranding} from '@student/hooks/useSiteBranding';
import {useAuth} from '@student/hooks/useAuth';
import {publicImage} from '@shared/publicMedia';
import './public.css';

const links=[['Countries','/#countries'],['Services','/#services'],['Universities','/universities']];
export function PublicFrame({children, page}:{children:ReactNode;page:string}){
  const {user}=useAuth();
  const {branding}=useSiteBranding();
  const logo=publicImage(branding.logoUrl);
  const [open,setOpen]=useState(false);
  const toggle=useRef<HTMLButtonElement>(null);
  const {pathname,hash}=useLocation();
  useEffect(()=>{
    setOpen(false);
    if(hash)document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0,0);
  },[pathname,hash]);
  return <div className="fm public-site" data-page={page}>
    <header className="pub-bar" onKeyDown={event=>{
      if(event.key==='Escape'){setOpen(false);toggle.current?.focus()}
    }}>
      <div className="pub-wrap pub-row">
        <Link className="pub-brand" to="/">{logo?<img src={logo} width="32" height="32" alt=""/>:<GraduationCap aria-hidden/>}Fly Masters</Link>
        <nav id="public-links" aria-label="Explore" data-open={open}>
          {links.map(([label,to])=><Link key={to} to={to} onClick={()=>setOpen(false)}>{label}</Link>)}
        </nav>
        <Link className="pub-sign" to={user?"/student":"/auth"}>{user?"Dashboard":"Sign in"}</Link>
        <button ref={toggle} type="button" className="pub-menu" aria-label={open?'Close menu':'Open menu'}
          aria-controls="public-links" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button>
      </div>
    </header>
    <div className="pub-content">{children}</div>
    <footer className="pub-foot"><div className="pub-wrap">
      <div><strong>Fly Masters</strong><p>Hyderabad &amp; Vizag</p>
        <a href="tel:+919010425365">+91 90104 25365</a></div>
      <div><strong>Talk to us</strong>
        {['krishna','rajesh'].map(name=><a key={name} href={'mailto:'+name+'@flymasters.in'}>{name}@flymasters.in</a>)}</div>
      <nav aria-label="More from Fly Masters">
        <Link to="/chat">Ask the assistant</Link><Link to="/travel">Travel</Link><Link to="/#contact">Contact us</Link>
      </nav>
      <nav aria-label="Policies">
        <Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/delete-account">Delete account</Link>
      </nav>
    </div></footer>
  </div>
}
