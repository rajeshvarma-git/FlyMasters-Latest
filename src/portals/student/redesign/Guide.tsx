import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {Bell,FileText,GraduationCap,Heart,House,LayoutGrid,ListChecks,MessageSquare,Send,Sparkles,type LucideIcon} from 'lucide-react';
import type {Summary} from './summary';

type Stop={
  id:string;icon:LucideIcon;title:string;
  /** What the student sees or does there, and the reason for it. */
  what:string;why:string;
  /** Shown on a laptop, where the menu is always open at the left. */
  wideWhat?:string;wideTitle?:string;
  /** What to light up: the first of these that is on the screen. */
  at?:string[];
  /** The entry of the quick menu this stop is about. */
  menu?:boolean;
};

/** The whole tour, in the order a student uses the app. Keep every sentence short and plain. */
export const stops:Stop[]=[
  {id:'welcome',icon:Sparkles,title:'Welcome to Fly Masters',what:'This short guide shows where everything is. It takes about a minute.',why:'You will know what to do next, and who does what.'},
  {id:'next',icon:House,title:'Do this next',at:['.st-next','.st-done'],what:'This card always shows the one thing to do now. Press its button and the right page opens.',why:'You never have to guess what comes next.'},
  {id:'journey',icon:ListChecks,title:'Your journey',at:['[aria-labelledby="journey-title"]'],what:'Your steps, from your profile to your offer. A green tick means a step is done.',why:'You can see how far you are and what is left.'},
  {id:'menu',icon:LayoutGrid,title:'Quick menu',wideTitle:'Menu',at:['.st-quick','.st-side nav'],what:'Press this button to open every page. You can slide it anywhere on the screen.',wideWhat:'This menu opens every page.',why:'Every page is one press away.'},
  {id:'courses',icon:GraduationCap,title:'Courses',at:['.st-side a[href="/student/universities"]'],menu:true,what:'Search by subject, country, level or fee. Press the heart to save a course.',why:'The courses you save become your list.'},
  {id:'list',icon:Heart,title:'My list',at:['.st-side a[href="/student/shortlists"]'],menu:true,what:'Put your favourite first. Then allow your counselor to apply.',why:'Your counselor applies in your order, and only with your permission.'},
  {id:'documents',icon:FileText,title:'Documents',at:['.st-side a[href="/student/documents"]'],menu:true,what:'See which files are needed. Take a photo or choose a file, and your counselor checks it.',why:'Universities ask for these files. A clear file avoids delays.'},
  {id:'applications',icon:Send,title:'Applications',at:['.st-side a[href="/student/applications"]'],menu:true,what:'Your counselor sends each application. You see every step, and answer your offers here.',why:'You always know what the university said.'},
  {id:'chat',icon:MessageSquare,title:'Chat',at:['.st-side a[href="/student/messages"]'],menu:true,what:'Ask a question at any time. The AI advisor and your counselor answer in the same chat.',why:'All your answers stay in one place.'},
  {id:'top',icon:Bell,title:'Search, updates and me',at:['.st-top','.st-side .st-me'],what:'Search finds any page or course. The bell shows what is new. The person opens your details.',wideWhat:'Updates and Search are in this menu. Your name opens your details.',why:'Keep your number and email right, so that we can reach you. You can open this guide again from Me.'},
];
/** The quick menu as the student sees it, for the small picture on a phone. */
const inMenu:Pick<Stop,'id'|'icon'|'title'>[]=[{id:'home',icon:House,title:'Home'},...stops.filter(stop=>stop.menu)];

const key=(user:string)=>'student:guide-seen:'+user;
const shownNow=new Set<string>();
export function guideSeen(user:string){
  if(shownNow.has(user))return true;
  try{return localStorage.getItem(key(user))==='1';}catch{return false;}
}
export function markGuideSeen(user:string){
  shownNow.add(user);
  try{localStorage.setItem(key(user),'1');}catch{/* storage is off: once for this visit */}
}
/** A first-time student: nothing saved, applied for or approved yet. Others open the guide from Me. */
export const isNewStudent=(s:Pick<Summary,'apps'|'choices'|'approved'>)=>!s.apps.length&&!s.choices&&!s.approved;

type Box={left:number;top:number;width:number;height:number};
/** Where the card goes: away from the lit part. In the middle when nothing is lit or neither side has room. */
export function cardPlace(box:Box|null,screen:number,card:number):'top'|'bottom'|'middle'{
  if(!box)return 'middle';
  if(screen-(box.top+box.height)>=card+24)return 'bottom';
  return box.top>=card+24?'top':box.top+box.height/2>screen/2?'top':'bottom';
}

const find=(at?:string[])=>at?.map(name=>document.querySelector<HTMLElement>(name)).find(el=>el&&el.getClientRects().length)||null;

export function Guide({user,summary}:{user:string;summary:Summary}){
  const {search}=useLocation();
  const navigate=useNavigate();
  const asked=new URLSearchParams(search).get('guide')==='1';
  const [open,setOpen]=useState(false);
  const [at,setAt]=useState(0);
  const [box,setBox]=useState<Box|null>(null);
  const [place,setPlace]=useState<'top'|'bottom'|'middle'>('middle');
  const card=useRef<HTMLDivElement>(null),next=useRef<HTMLButtonElement>(null);
  const stop=stops[at],wide=typeof window!=='undefined'&&window.innerWidth>=900;

  // Opens by itself once, after the logo opening has finished, and again when asked from Me.
  useEffect(()=>{
    if(!asked&&(guideSeen(user)||!isNewStudent(summary)))return;
    let timer=0;
    const start=()=>{
      if(document.documentElement.dataset.opening){timer=window.setTimeout(start,150);return;}
      setAt(0);setOpen(true);
    };
    timer=window.setTimeout(start,asked?0:500);
    return ()=>window.clearTimeout(timer);
  },[asked,user]);

  const close=()=>{markGuideSeen(user);setOpen(false);if(asked)navigate('/student',{replace:true});};

  // Room below a short page, so that any part of it can move up, out of the way of the card.
  useLayoutEffect(()=>{
    if(!open)return;
    const body=document.body,before=body.style.paddingBottom;
    body.style.paddingBottom='60vh';
    return ()=>{body.style.paddingBottom=before;window.scrollTo(0,0);};
  },[open]);

  useLayoutEffect(()=>{
    if(!open)return;
    const target=find(stop.at);
    // Parts of the page go to the top, so that the card below them hides as little as possible.
    if(!target)window.scrollTo(0,0);
    else if(getComputedStyle(target).position!=='fixed')window.scrollTo(0,Math.max(0,window.scrollY+target.getBoundingClientRect().top-24));
    const measure=()=>{
      const rect=target?.getBoundingClientRect(),gap=6;
      const lit=rect?{left:rect.left-gap,top:rect.top-gap,width:rect.width+gap*2,height:rect.height+gap*2}:null;
      setBox(lit);
      setPlace(cardPlace(lit,window.innerHeight,card.current?.offsetHeight||260));
    };
    measure();
    next.current?.focus({preventScroll:true});
    window.addEventListener('resize',measure);
    window.addEventListener('scroll',measure,true);
    return ()=>{window.removeEventListener('resize',measure);window.removeEventListener('scroll',measure,true);};
  },[open,at]);

  if(!open)return null;
  const last=at===stops.length-1,Icon=stop.icon;
  return <Dialog.Root open onOpenChange={value=>{if(!value)close();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="st-guide-shade" data-lit={!!box||undefined}>
        {box&&<span className="st-guide-light" style={{left:box.left,top:box.top,width:box.width,height:box.height}}/>}
      </Dialog.Overlay>
      <Dialog.Content ref={card} className="fm st-guide" data-place={place} aria-describedby="guide-what"
        onOpenAutoFocus={event=>{event.preventDefault();next.current?.focus({preventScroll:true});}}
        onPointerDownOutside={event=>event.preventDefault()} onInteractOutside={event=>event.preventDefault()}>
        <div className="st-between"><p className="fm-help">{at+1} of {stops.length}</p>
          {!last&&<button type="button" className="st-link" onClick={close}>Skip guide</button>}</div>
        <div className="st-row"><span className="st-guide-icon"><Icon size={22} aria-hidden/></span><Dialog.Title asChild><h2>{wide&&stop.wideTitle||stop.title}</h2></Dialog.Title></div>
        <div id="guide-what" className="st-stack" aria-live="polite">
          <p>{wide&&stop.wideWhat||stop.what}</p>
          <p className="st-guide-why"><strong>Why: </strong>{stop.why}</p>
        </div>
        {stop.menu&&!box&&<div className="st-guide-menu" aria-hidden>{inMenu.map(item=><span key={item.id} data-on={item.id===stop.id||undefined}><item.icon size={20}/>{item.title}</span>)}</div>}
        <div className="st-guide-go">
          {at>0&&<button type="button" className="st-btn st-line" onClick={()=>setAt(at-1)}>Back</button>}
          <button ref={next} type="button" className="st-btn" onClick={()=>last?close():setAt(at+1)}>{at===0?'Show me':last?'Start':'Next'}</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
