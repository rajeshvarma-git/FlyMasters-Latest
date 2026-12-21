import './student.css';
import {Link,useLocation} from 'react-router-dom';
import {Bell,House,GraduationCap,MessagesSquare,UserRound,Search} from 'lucide-react';
import {useAuth} from '@student/hooks/useAuth';

import {GlobalSearch} from '@student/components/GlobalSearch';
import {useEffect,useState} from 'react';

const items=[
  ['Home','',House],['Matches','universities',GraduationCap],
  ['Chat','messages',MessagesSquare],['Me','profile',UserRound]
] as const;

export function StudentNavigation({unread,chats}:{unread:number;chats:number}){
  const {pathname}=useLocation();
  const {user}=useAuth();
  const [search,setSearch]=useState(false);
  useEffect(()=>{
    const shortcut=(event:KeyboardEvent)=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setSearch(true);}
    };
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  return <>
    <header className="fm-header">
      <Link to="/student" className="mr-auto">Fly Masters</Link>
      <button className="min-w-12 grid place-items-center" aria-label="Search everything" onClick={()=>setSearch(true)}><Search size={20}/></button>
      <Link className="min-w-12 justify-center" aria-label={'Updates, '+unread+' unread'} to="/student/notifications"><Bell size={21}/>{unread||null}</Link>
    </header>
    <GlobalSearch open={search} onOpenChange={setSearch} userRole="student" userId={user?.id}/>
    <StudentTabs pathname={pathname} chats={chats}/>
  </>;
}

export function StudentTabs({pathname,chats}:{pathname:string;chats:number}){
  const section=pathname.split('/')[2]||'';
  const current=['shortlists','universities'].includes(section)?'universities':
    ['messages','chat','telecaller-chat'].includes(section)?'messages':
    ['profile','me','documents','applications','notifications'].includes(section)?'profile':'';
  return <nav className="fm-tabs" aria-label="Student">
      {items.map(([label,path,Icon])=><Link key={label} to={path==='profile'?'/student/profile?view=me':path?'/student/'+path:'/student'}
        aria-current={current===path?'page':undefined}><Icon aria-hidden size={22}/>
        <span>{label}{path==='messages' && chats>0?' ('+chats+')':''}</span></Link>)}
    </nav>;
}
