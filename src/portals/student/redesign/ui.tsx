import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {Link} from 'react-router-dom';
import {Check,ChevronLeft,ChevronRight,X} from 'lucide-react';

/** The company logo. The page around it says what it links to. */
export const Logo=()=><img src="/logo.png" alt="Fly Masters" width={809} height={228} className="st-logo"/>;

type Kids={children?:React.ReactNode};

/** One screen: a way back, a title, the content and the main action at the end. */
export function Screen({title,sub,back,side,foot,read,children}:Kids & {
  title:React.ReactNode; sub?:React.ReactNode; back?:{to:string;label:string}|{onClick:()=>void;label:string};
  side?:React.ReactNode; foot?:React.ReactNode; read?:boolean;
}){
  const inner=back && <><ChevronLeft size={18} aria-hidden/>{back.label}</>;
  return <section className="st-screen" data-width={read?'read':undefined}>
    {back && ('to' in back ? <Link className="st-link st-back" to={back.to}>{inner}</Link>
      : <button type="button" className="st-link st-back" onClick={back.onClick}>{inner}</button>)}
    <header className="st-head">
      <div><h1>{title}</h1>{sub && <p className="fm-help">{sub}</p>}</div>
      {side && <div className="st-head-side">{side}</div>}
    </header>
    {children}
    {foot && <div className="st-foot">{foot}</div>}
  </section>;
}

export type Tone='success'|'warning'|'danger'|'neutral'|'info';
export const Chip=({tone='info',children}:Kids & {tone?:Tone})=><span className="st-chip" data-tone={tone}>{children}</span>;

/** A name and its value. With `to` or `onClick` the whole row is the button. */
export function Pair({label,value,to,onClick}:{label:string;value:React.ReactNode;to?:string;onClick?:()=>void}){
  const body=<><span className="st-pair"><span>{label}</span><span>{value}</span></span>{(to||onClick) && <ChevronRight size={18} aria-hidden/>}</>;
  if(to)return <Link className="st-item" to={to}>{body}</Link>;
  if(onClick)return <button type="button" className="st-item" onClick={onClick}>{body}</button>;
  return <div className="st-item">{body}</div>;
}

/** A place to go: a name, a short line under it and an arrow. */
export const Go=({title,sub,to,lead}:{title:string;sub?:React.ReactNode;to:string;lead?:React.ReactNode})=>
  <Link className="st-item" to={to}>{lead}<span className="st-grow st-tight"><span className="st-strong">{title}</span>{sub && <span className="fm-help">{sub}</span>}</span><ChevronRight size={18} aria-hidden/></Link>;

export type StepState='done'|'now'|'next'|'stop';
export type StepItem={state:StepState;title:string;sub?:string;to?:string;when?:string};
const spoken:Record<StepState,string>={done:'Done',now:'Now',next:'Later',stop:'Stopped'};
export function Steps({items,label}:{items:StepItem[];label:string}){
  return <ol className="st-steps" aria-label={label}>{items.map(item=>{
    const body=<><span><strong>{item.title}</strong>{item.sub && <small>{item.sub}</small>}</span>
      {item.when && <span className="st-when">{item.when}</span>}{item.to && <ChevronRight size={18} aria-hidden/>}</>;
    return <li key={item.title} data-state={item.state} aria-current={item.state==='now'?'step':undefined}>
      <span className="st-mark" role="img" aria-label={spoken[item.state]}>{item.state==='done'?<Check size={14} strokeWidth={3} aria-hidden/>:item.state==='stop'?<X size={14} strokeWidth={3} aria-hidden/>:null}</span>
      {item.to?<Link className="st-step" to={item.to}>{body}</Link>:<span className="st-step">{body}</span>}
    </li>;
  })}</ol>;
}

export function Sheet({open,onClose,title,sub,children}:Kids & {open:boolean;onClose:()=>void;title:string;sub?:string}){
  return <Dialog.Root open={open} onOpenChange={next=>{if(!next)onClose();}}>
    <Dialog.Portal>
      <Dialog.Overlay className="fm-scrim"/>
      <Dialog.Content className="fm st-sheet" {...(sub?{}:{'aria-describedby':undefined})}>
        <header className="st-head">
          <div><Dialog.Title asChild><h2>{title}</h2></Dialog.Title>{sub && <Dialog.Description className="fm-help">{sub}</Dialog.Description>}</div>
          <Dialog.Close className="st-icon" aria-label="Close"><X size={20} aria-hidden/></Dialog.Close>
        </header>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Choices({label,options,value,onChange}:{label:string;options:{value:string;label:string}[];value:string;onChange:(value:string)=>void}){
  return <fieldset className="st-stack"><legend className="fm-label" style={{marginBottom:8}}>{label}</legend>
    <div className="st-choices">{options.map(option=><button key={option.value} type="button" className="st-choice" aria-pressed={option.value===value}
      onClick={()=>onChange(option.value)}>{option.label}</button>)}</div>
  </fieldset>;
}

export const Loading=({label='Loading'}:{label?:string})=><section className="st-screen" role="status" aria-label={label}>
  {[40,150,220].map(height=><div key={height} className="st-skeleton" style={{height,width:height===40?'55%':undefined}}/>)}
</section>;

/** Nothing here yet: what it means and the one thing to do. */
export const Empty=({title,children,action}:Kids & {title:string;action?:React.ReactNode})=>
  <div className="st-card st-stack"><div className="st-tight"><h2>{title}</h2>{children && <p className="fm-help">{children}</p>}</div>{action}</div>;

const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
/** "4 December", with the year only when it is not this year. */
export function shortDate(value?:string|null,now=new Date()){
  const date=value?new Date(value):null;
  if(!date||Number.isNaN(date.getTime()))return '';
  return date.getDate()+' '+months[date.getMonth()]+(date.getFullYear()===now.getFullYear()?'':' '+date.getFullYear());
}
export function timeOf(value?:string|null){
  const date=value?new Date(value):null;
  if(!date||Number.isNaN(date.getTime()))return '';
  return date.toLocaleTimeString('en-GB',{hour:'numeric',minute:'2-digit',hour12:true}).toLowerCase();
}
/** "Today, 10:18 am", "Yesterday" or "9 December". */
export function when(value?:string|null,now=new Date()){
  const date=value?new Date(value):null;
  if(!date||Number.isNaN(date.getTime()))return '';
  const day=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();
  const days=Math.round((day(now)-day(date))/86400000);
  return days===0?'Today, '+timeOf(value):days===1?'Yesterday':shortDate(value,now);
}
export const plural=(n:number,one:string,many=one+'s')=>n+' '+(n===1?one:many);
