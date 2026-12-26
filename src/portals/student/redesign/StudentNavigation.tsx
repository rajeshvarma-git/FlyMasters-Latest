import './student.css';
import React,{useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {Bell,FileText,GraduationCap,Heart,House,LayoutGrid,MessageSquare,Search,Send,UserRound,X} from 'lucide-react';
import {useAuth} from '@student/hooks/useAuth';
import {GlobalSearch} from '@student/components/GlobalSearch';
import {studentDisplayName,studentInitials} from '../components/dashboard/student/studentIdentity';
import {useSummary} from './summary';
import {Logo} from './ui';

/** The menu entry each address belongs to. */
export function sectionOf(pathname:string){
  const section=pathname.split('/')[2]||'';
  if(['messages','chat','telecaller-chat'].includes(section))return 'messages';
  return section==='me'?'profile':section;
}
const href=(path:string)=>path?'/student/'+path:'/student';
const Count=({n,label}:{n:number;label:string})=>n>0?<span className="st-count" aria-label={n+' '+label}>{n>9?'9+':n}</span>:null;

type Spot={x:number;y:number};
const PLACE='student:quick-menu-place';
const inside=(n:number)=>Math.min(1,Math.max(0,n));
function savedSpot():Spot{
  try{const {x,y}=JSON.parse(localStorage.getItem(PLACE)||'');if(Number.isFinite(x)&&Number.isFinite(y))return {x:inside(x),y:inside(y)};}catch{/* first visit, or storage is off */}
  return {x:1,y:1};
}

/**
 * Phone: one round button for every page. The student can slide it anywhere and it stays there.
 * The place is kept as a share of the free space, so it is right on every screen size and after turning the phone.
 */
export function QuickButton({pathname='',badge=0,open=false,onOpen}:{pathname?:string;badge?:number;open?:boolean;onOpen?:(button:DOMRect)=>void}){
  const [spot,setSpot]=useState(savedSpot);
  const [sliding,setSliding]=useState(false);
  const button=useRef<HTMLButtonElement>(null);
  const drag=useRef<{dx:number;dy:number;x:number;y:number;from:{left:number;top:number};to:{left:number;top:number};moved:boolean}|null>(null);
  const handled=useRef(0);
  const latest=useRef(spot);
  const [aside,setAside]=useState(0);
  // After the page has loaded, scrolled or changed size, step aside if a control is underneath.
  useEffect(()=>{
    let timer=0;
    const look=()=>{
      const el=button.current;
      if(!el||drag.current||!el.offsetParent&&getComputedStyle(el).display==='none')return;
      const {from,to}=ends(el),left=el.offsetLeft,top=el.offsetTop,size=el.offsetWidth;
      const taken=[...document.querySelectorAll(controls)].map(item=>item.getBoundingClientRect()).filter(box=>box.width&&box.bottom>0&&box.top<window.innerHeight);
      setAside(clearOf({left,right:left+size,top,bottom:top+size},taken,from.top,to.top));
    };
    const soon=()=>{window.clearTimeout(timer);timer=window.setTimeout(look,180);};
    again.current=soon;
    const page=document.querySelector('.fm-page'),watch=new ResizeObserver(soon);
    if(page)watch.observe(page);
    window.addEventListener('scroll',soon,{passive:true});
    window.addEventListener('resize',soon);
    soon();
    return ()=>{window.clearTimeout(timer);watch.disconnect();window.removeEventListener('scroll',soon);window.removeEventListener('resize',soon);};
  },[pathname]);
  const again=useRef<()=>void>(()=>{});
  const place=(next:Spot)=>{latest.current=next;setSpot(next);};
  const keep=()=>{try{localStorage.setItem(PLACE,JSON.stringify(latest.current));}catch{/* the place lasts until the app closes */}};
  // The first and last place the button can have, measured, so notches and the message box are respected.
  const ends=(el:HTMLElement)=>{
    const put=(x:number,y:number)=>{el.style.setProperty('--x',String(x));el.style.setProperty('--y',String(y));return {left:el.offsetLeft,top:el.offsetTop};};
    const from=put(0,0),to=put(1,1);
    put(latest.current.x,latest.current.y);
    return {from,to};
  };
  const start=(event:React.PointerEvent<HTMLButtonElement>)=>{
    if(event.button)return;
    const el=event.currentTarget,rect=el.getBoundingClientRect();
    drag.current={dx:event.clientX-rect.left,dy:event.clientY-rect.top,x:event.clientX,y:event.clientY,...ends(el),moved:false};
    el.setPointerCapture(event.pointerId);
  };
  const slide=(event:React.PointerEvent)=>{
    const d=drag.current;
    if(!d)return;
    if(!d.moved&&Math.hypot(event.clientX-d.x,event.clientY-d.y)<8)return;
    if(!d.moved){d.moved=true;setSliding(true);setAside(0);}
    place({x:inside((event.clientX-d.dx-d.from.left)/Math.max(1,d.to.left-d.from.left)),y:inside((event.clientY-d.dy-d.from.top)/Math.max(1,d.to.top-d.from.top))});
  };
  const show=()=>onOpen?.(button.current!.getBoundingClientRect());
  // Opens as the finger lifts. A phone can drop the click of a tap that comes right after a slide.
  const stop=(lifted:boolean)=>{
    const d=drag.current;
    drag.current=null;
    if(!d)return;
    handled.current=Date.now();
    if(d.moved){setSliding(false);keep();again.current();}
    else if(lifted)show();
  };
  const keys=(event:React.KeyboardEvent)=>{
    const step=({ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]} as Record<string,number[]>)[event.key];
    if(!step)return;
    event.preventDefault();
    place({x:inside(latest.current.x+step[0]),y:inside(latest.current.y+step[1])});
    keep();
  };
  return <button ref={button} type="button" className="st-quick" data-sliding={sliding||undefined} style={{'--x':spot.x,'--y':spot.y,'--aside':aside+'px'} as React.CSSProperties}
    aria-haspopup="dialog" aria-expanded={open} aria-label="Quick menu" title="Quick menu. Slide it anywhere."
    onPointerDown={start} onPointerMove={slide} onPointerUp={()=>stop(true)} onPointerCancel={()=>stop(false)} onTouchEnd={event=>event.preventDefault()} onKeyDown={keys}
    onClick={()=>{if(Date.now()-handled.current>600)show();}}>
    <LayoutGrid size={24} aria-hidden/><Count n={badge} label="waiting for you"/></button>;
}

const controls='.fm-page :is(.st-btn,.st-link,.st-icon,.st-heart,.st-choice,.st-send,.st-fold,input,select,textarea)';
type Box={left:number;right:number;top:number;bottom:number};
/** How far to move the button, up or down, so that it covers nothing the student may want to press. 0 when no near place is free. */
export function clearOf(button:Box,taken:Box[],min:number,max:number){
  const near=taken.filter(box=>box.right>button.left&&box.left<button.right);
  const free=(by:number)=>near.every(box=>box.bottom+4<=button.top+by||box.top-4>=button.bottom+by);
  for(let step=0;step<=360;step+=4)for(const by of [-step,step])if(button.top+by>=min&&button.top+by<=max&&free(by))return by+0;
  return 0;
}

/** Phone: search, updates and the student's own page, at the top right of every page except Chat. */
export function TopIcons({pathname,unread,onSearch}:{pathname:string;unread:number;onSearch?:()=>void}){
  const section=sectionOf(pathname);
  if(section==='messages')return null;
  return <nav className="st-top" aria-label="Search, updates and me">
    <button type="button" aria-label="Search" onClick={onSearch}><Search size={20} aria-hidden/></button>
    <Link className={unread?'st-dot':undefined} to="/student/notifications" aria-current={section==='notifications'?'page':undefined} aria-label={unread?'Updates, '+unread+' unread':'Updates'}><Bell size={20} aria-hidden/></Link>
    <Link to="/student/profile" aria-current={section==='profile'?'page':undefined} aria-label="Me"><UserRound size={20} aria-hidden/></Link>
  </nav>;
}

export function QuickMenu({open,at,onClose,pathname,chats}:{open:boolean;at?:DOMRect|null;onClose:()=>void;pathname:string;chats:number}){
  const {summary}=useSummary();
  const section=sectionOf(pathname);
  const places=[
    ['Home','',House,0,''],['Courses','universities',GraduationCap,0,''],['My list','shortlists',Heart,summary?.suggestions||0,'new suggestions'],
    ['Documents','documents',FileText,summary?.toUpload||0,'to upload'],['Applications','applications',Send,0,''],['Chat','messages',MessageSquare,chats,'new messages'],
  ] as const;
  // Turning the phone moves the button, so the menu closes.
  useEffect(()=>{
    if(!open)return;
    window.addEventListener('resize',onClose);
    return ()=>window.removeEventListener('resize',onClose);
  },[open]);
  // Opens level with the button and always whole on the screen.
  const settle=(el:HTMLDivElement|null)=>{
    if(!el||!at)return;
    const room=window.innerHeight-el.offsetHeight;
    el.style.top=Math.max(0,Math.min(room,at.top+at.height/2-el.offsetHeight/2))+'px';
  };
  return <Dialog.Root open={open} onOpenChange={next=>{if(!next)onClose();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="fm-scrim"/>
      <Dialog.Content ref={settle} className="fm st-menu" aria-describedby={undefined} onOpenAutoFocus={event=>{event.preventDefault();(event.currentTarget as HTMLElement|null)?.focus();}}>
        <Dialog.Title className="sr-only">Quick menu</Dialog.Title>
        <nav className="st-menu-panel" aria-label="Quick menu">
          {places.map(([label,path,Icon,n,what])=><Link key={label} to={href(path)} onClick={onClose} aria-current={section===path?'page':undefined}>
            <span><Icon size={24} aria-hidden/><Count n={n} label={what}/></span><span>{label}</span></Link>)}
        </nav>
        <Dialog.Close className="st-menu-close" aria-label="Close quick menu"><X size={24} aria-hidden/></Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function StudentNavigation({unread,chats}:{unread:number;chats:number}){
  const {pathname}=useLocation();
  const {user,userProfile}=useAuth();
  const {summary}=useSummary();
  const [search,setSearch]=useState(false);
  const [menu,setMenu]=useState<DOMRect|null>(null);
  useEffect(()=>{
    const shortcut=(event:KeyboardEvent)=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setSearch(true);}
    };
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  const section=sectionOf(pathname);
  const name=studentDisplayName(user,userProfile);
  const side=[
    ['Home','',House,''],["Courses","universities",GraduationCap,""],['My list','shortlists',Heart,summary?.suggestions?summary.suggestions+' new':''],
    ['Documents','documents',FileText,summary?.toUpload||''],['Applications','applications',Send,''],['Chat','messages',MessageSquare,chats||''],['Updates','notifications',Bell,unread||''],
  ] as const;
  return <>
    <aside className="st-side" aria-label="Student menu">
      <Link to="/student" className="st-brand" aria-label="Fly Masters home"><Logo/></Link>
      <nav aria-label="Student pages">{side.map(([label,path,Icon,badge])=><Link key={label} to={href(path)} aria-current={section===path?'page':undefined}>
        <Icon size={18} aria-hidden/>{label}{badge?<span className="st-chip" data-tone="warning">{badge}</span>:null}</Link>)}</nav>
      <button type="button" onClick={()=>setSearch(true)}><Search size={18} aria-hidden/>Search everything</button>
      <Link to="/student/profile" className="st-me" aria-current={section==='profile'?'page':undefined}><span className="st-avatar" aria-hidden>{studentInitials(name)}</span>{name}</Link>
    </aside>
    <GlobalSearch open={search} onOpenChange={setSearch} userRole="student" userId={user?.id}/>
    <TopIcons pathname={pathname} unread={unread} onSearch={()=>setSearch(true)}/>
    <QuickMenu open={!!menu} at={menu} onClose={()=>setMenu(null)} pathname={pathname} chats={chats}/>
    <QuickButton pathname={pathname} badge={(summary?.toUpload||0)+(summary?.suggestions||0)+chats} open={!!menu} onOpen={setMenu}/>
  </>;
}
