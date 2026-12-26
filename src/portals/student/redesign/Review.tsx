import React,{useRef,useState} from 'react';
import {Check,Upload} from 'lucide-react';
import {dueLabel} from '../../../shared/documentDue.mjs';
import {Chip} from './ui';

export type Upload={document_type:string;description?:string|null;max_file_size_mb?:number|null;allowed_file_types?:string[]|null;is_required?:boolean;
  needsFix?:boolean;rejection_reason?:string|null;next_step_note?:string|null;due?:string|null;country?:string|null};
const everywhere=/^(all|all countries|common)?$/i;
/** "For Canada and UK", or nothing when every country needs it. */
export function forCountry(country?:string|null){
  const list=(country||'').split(',').map(name=>name.trim()).filter(Boolean);
  return !list.length||list.some(name=>everywhere.test(name))?'':'For '+list.join(' and ');
}
/** "PDF or photo, up to 20 MB" */
export function fileRule(item:Upload){
  const types=(item.allowed_file_types||['pdf','jpg','png']).map(type=>type.toLowerCase().replace('.',''));
  const photo=types.some(type=>['jpg','jpeg','png','heic','webp'].includes(type));
  const names=[...types.filter(type=>!['jpg','jpeg','png','heic','webp'].includes(type)).map(type=>({doc:'Word',docx:'Word'}[type]||type.toUpperCase())),...(photo?['photo']:[])];
  return [...new Set(names)].join(' or ')+', up to '+(item.max_file_size_mb||20)+' MB.';
}

export function FileButton({item,busy,onFile,label,soft}:{item:Upload;busy?:boolean;onFile:(file:File)=>void;label:string;soft?:boolean}){
  const input=useRef<HTMLInputElement>(null);
  return <>
    <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={'Choose file for '+item.document_type} disabled={busy}
      accept={(item.allowed_file_types||['pdf','jpg','png']).map(type=>/^\.?jpe?g$/i.test(type)?'.jpg,.jpeg':'.'+type.replace('.','')).join(',')}
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)onFile(file);}}/>
    <button type="button" className={'st-btn'+(soft?' st-soft':'')} disabled={busy} onClick={()=>input.current?.click()}>{busy?'Uploading…':label}</button>
  </>;
}

/** One document the student has to send: what it is, why, and one button. */
export function DocumentCard({item,enabled,busy,onFile}:{item:Upload;enabled:boolean;busy?:boolean;onFile:(file:File)=>void}){
  const [over,setOver]=useState(false);
  const due=dueLabel(item.due);
  const about=item.needsFix?item.rejection_reason||'Your counselor needs a clearer or complete file.':item.description;
  return <article className="st-card st-doc" data-tone={item.needsFix?'danger':enabled?'now':undefined} data-over={over||undefined}
    onDragOver={event=>{if(enabled){event.preventDefault();setOver(true);}}} onDragLeave={()=>setOver(false)}
    onDrop={event=>{event.preventDefault();setOver(false);const file=event.dataTransfer.files[0];if(file&&enabled&&!busy)onFile(file);}}>
    <div className="st-stack">
      <div className="st-row" style={{flexWrap:'wrap',gap:8}}><Chip tone={item.needsFix?'danger':item.is_required?'warning':'neutral'}>{item.needsFix?'Send again':item.is_required?'To upload':'Optional'}</Chip>
        {due&&<span className="fm-help">{due}</span>}</div>
      <div className="st-tight"><h2>{item.document_type}</h2>{about&&<p className="fm-help">{about}</p>}
        <p className="fm-help">{[forCountry(item.country)&&forCountry(item.country)+'.',fileRule(item)].filter(Boolean).join(' ')}</p>
        {item.next_step_note&&<p className="fm-help">{item.next_step_note}</p>}</div>
    </div>
    {enabled?<div className="st-drop"><span className="st-only-wide st-strong"><Upload size={20} aria-hidden/> Drop the file here</span>
      <FileButton item={item} busy={busy} onFile={onFile} label={item.needsFix?'Upload again':'Choose a file or take a photo'}/></div>
      :<p className="st-note">Your counselor opens this upload when it is needed.</p>}
  </article>;
}

export const Done=()=><Check size={18} strokeWidth={3} aria-label="Approved" style={{color:'var(--success)'}}/>;
