import React from 'react';

/** An answer from the AI advisor, with where it came from when that is known. */
export function AdvisorAnswer({body,source}:{body:string,source?:string|null}){
  const label=source==='catalogue'?'From our university catalogue':source==='faq'?'From Fly Masters FAQs':null;
  const lines=source==='catalogue'?body.split(/\n(?=\s*\d+[.)]\s)/):[body];
  return <article aria-label="AI advisor" className="st-answer">
    {lines.map((line,index)=><p key={index}>{line}</p>)}
    {label&&<p className="st-time">{label}</p>}
  </article>;
}
