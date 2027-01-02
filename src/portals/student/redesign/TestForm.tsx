import React from 'react';
import {TESTS,ENGLISH,overallOf,scoreProblem,testLine} from '@shared/testScores.mjs';

export type TestScore={type:string;score:string;date:string;parts?:Record<string,string>};
type Rule={key:string;label:string;min:number;max:number};
const names:Record<string,string>={'TOEFL 2026':'TOEFL, from 21 January 2026',TOEFL:'TOEFL, before 2026'};
export const ENGLISH_TESTS:string[]=ENGLISH;
export const problemIn=(test:TestScore)=>scoreProblem(test) as string;
export const lineOf=(test:TestScore)=>testLine(test) as string;

/** One test: each part, then the overall score. The app works out the overall where the test does. */
export function TestForm({types,tests,onChange,date=true}:{date?:boolean;types:string[];tests:TestScore[];onChange:(tests:TestScore[])=>void}){
  const [open,setOpen]=React.useState(tests[0]?.type||'');
  const mine=tests.find(test=>test.type===open),rule=(TESTS as Record<string,{parts:Rule[];overall:{min:number;max:number}}>)[open];
  const put=(change:Partial<TestScore>)=>{
    const next={type:open,score:'',date:'',parts:{},...mine,...change};
    if(change.parts){const sum=overallOf(open,change.parts);if(sum!==null)next.score=String(sum);}
    const empty=!next.score&&!Object.values(next.parts||{}).some(Boolean);
    onChange([...tests.filter(test=>test.type!==open),...(empty?[]:[next])]);
  };
  const clean=(value:string)=>value.replace(',','.').replace(/[^\d.]/g,'').slice(0,5);
  return <div className="st-stack">
    <div className="st-choices" role="group" aria-label="Test">{types.map(type=><button key={type} type="button" className="st-choice" aria-pressed={open===type} onClick={()=>setOpen(type)}>{names[type]||type}{tests.some(test=>test.type===type&&test.score)?' ✓':''}</button>)}</div>
    {rule&&<>
      <div className="st-two">{rule.parts.map(part=><div className="st-field" key={open+part.key}><label htmlFor={'part-'+part.key}>{part.label}</label>
        <input id={'part-'+part.key} inputMode="decimal" autoComplete="off" placeholder={part.min+' to '+part.max} value={mine?.parts?.[part.key]||''} onChange={event=>put({parts:{...mine?.parts,[part.key]:clean(event.target.value)}})}/></div>)}</div>
      <div className="st-two"><div className="st-field"><label htmlFor="test-overall">Overall</label><input id="test-overall" inputMode="decimal" autoComplete="off" placeholder={rule.overall.min+' to '+rule.overall.max} value={mine?.score||''} onChange={event=>put({score:clean(event.target.value)})}/></div>
        {date&&<div className="st-field"><label htmlFor="test-date">Test date</label><input id="test-date" type="date" max={new Date().toISOString().slice(0,10)} value={mine?.date||''} onChange={event=>put({date:event.target.value})}/></div>}</div>
      <p className="fm-help">Copy the numbers from your result. Many universities ask for a lowest score in each part.</p>
    </>}
  </div>;
}
