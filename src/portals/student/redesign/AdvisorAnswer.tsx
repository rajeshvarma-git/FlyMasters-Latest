import React from 'react';

export function AdvisorAnswer({body,source}:{body:string,source?:string|null}){
  const label=source==='catalogue'?'From our university catalogue':source==='faq'?'From Fly Masters FAQs':null;
  const lines=source==='catalogue'?body.split(/\n(?=\s*\d+[.)]\s)/):[body];
  return <article aria-label="AI Advisor">
    <header className="flex gap-2 items-center mb-2 font-bold text-blue-700 text-sm">
      AI Advisor
      {label&&<span className="rounded-full bg-blue-50 px-2 py-1 text-xs">{label}</span>}
    </header>
    {lines.map((line,index)=><p key={index} className={'whitespace-pre-wrap text-sm leading-relaxed '+(index?'border-t mt-3 pt-3':'')}>{line}</p>)}
  </article>;
}
