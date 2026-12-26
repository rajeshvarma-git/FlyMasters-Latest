import './student.css';
import React,{useEffect,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {Bell,FileText,GraduationCap,Heart,House,LayoutGrid,MessageSquare,Search,Send,SlidersHorizontal,UserRound,X} from 'lucide-react';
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
const tabs=[['Home','',House],["Courses","universities",GraduationCap],['Chat','messages',MessageSquare],['Me','profile',UserRound]] as const;
const href=(path:string)=>path?'/student/'+path:'/student';
const Count=({n,label}:{n:number;label:string})=>n>0?<span className="st-count" aria-label={n+' '+label}>{n>9?'9+':n}</span>:null;

/** Phone: four places, and one round button in the middle for everything else. */
export function StudentTabs({pathname,chats,badge=0,open=false,onQuick}:{pathname:string;chats:number;badge?:number;open?:boolean;onQuick?:()=>void}){
  const section=sectionOf(pathname);
  const current=section==='shortlists'?'universities':['','universities','messages','profile'].includes(section)?section:'';
  const tab=([label,path,Icon]:typeof tabs[number])=><Link key={label} to={href(path)} aria-current={current===path?'page':undefined}>
    <Icon aria-hidden size={22}/><span>{label}</span>{path==='messages'&&<Count n={chats} label="new messages"/>}</Link>;
  return <nav className="fm-tabs" aria-label="Student">
    {tabs.slice(0,2).map(tab)}
    <button type="button" className="st-quick" aria-haspopup="dialog" aria-expanded={open} aria-label="Quick menu" onClick={onQuick}><LayoutGrid size={22} aria-hidden/><Count n={badge} label="waiting for you"/></button>
    {tabs.slice(2).map(tab)}
  </nav>;
}

export function QuickMenu({open,onClose,onSearch,pathname,unread}:{open:boolean;onClose:()=>void;onSearch:()=>void;pathname:string;unread:number}){
  const {summary}=useSummary();
  const section=sectionOf(pathname);
  const places=[
    ['My list','shortlists',Heart,summary?.suggestions||0,'new suggestions'],['Documents','documents',FileText,summary?.toUpload||0,'to upload'],
    ['Applications','applications',Send,0,''],['Updates','notifications',Bell,unread,'unread'],
  ] as const;
  return <Dialog.Root open={open} onOpenChange={next=>{if(!next)onClose();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="fm-scrim"/>
      <Dialog.Content className="fm st-menu" aria-describedby={undefined}>
        <Dialog.Title className="sr-only">Quick menu</Dialog.Title>
        <nav className="st-menu-panel" aria-label="Quick menu">
          {places.map(([label,path,Icon,n,what])=><Link key={path} to={href(path)} onClick={onClose} aria-current={section===path?'page':undefined}>
            <span><Icon size={24} aria-hidden/><Count n={n} label={what}/></span><span>{label}</span></Link>)}
          <Link to="/student/profile?section=plan" onClick={onClose}><span><SlidersHorizontal size={24} aria-hidden/></span><span>Study plan</span></Link>
          <button type="button" onClick={()=>{onClose();onSearch();}}><span><Search size={24} aria-hidden/></span><span>Search</span></button>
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
  const [menu,setMenu]=useState(false);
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
    <QuickMenu open={menu} onClose={()=>setMenu(false)} onSearch={()=>setSearch(true)} pathname={pathname} unread={unread}/>
    <StudentTabs pathname={pathname} chats={chats} badge={(summary?.toUpload||0)+(summary?.suggestions||0)} open={menu} onQuick={()=>setMenu(true)}/>
  </>;
}
