import React from 'react';

const questions: Record<string,[string,string,string[]]> = {
  home_city:['About you','Where do you live?',[]],
  qualification:['Your studies','What have you finished?',['Bachelors','12th','Diploma','Masters','Currently studying']],
  target_degree:['Your goals','What do you want to study next?',['Bachelors','Masters','PhD','Diploma','Not sure']],
  country:['Your goals','Where would you like to study?',['Canada','UK','Australia','Germany','USA','Not sure']],
  field:['Your goals','Which subject interests you?',['Computer Science','Mechanical Engineering','Business','Not sure']],
  score:['Your studies','Marks or CGPA',['Results pending']],
  intake:['Your goals','When do you want to start?',['Not decided']],
  budget:['Your goals','What is your annual budget?',['Need guidance']],
  completion_year:['Your studies','When did you finish?',['Not sure']],
  english_test:['Your studies','Have you taken an English test?',['Not yet','Not sure']],
  confirm:['Check','Check your answers',[]],
};
const labels:Record<string,string>={home_city:'Home city',completion_year:'Completion year',english_test:'English test',qualification:'Qualification',target_degree:'Intended degree',country:'Destination',field:'Field',score:'Score',intake:'Intake',budget:'Budget'};
export function Intake({field,send,busy,summary=''}:{summary?:string;field:string;send:(s:string)=>void;busy:boolean}){
  const answers = summary.split('\n').flatMap(line=>{
    const split=line.indexOf(':');
    const match=Object.entries(labels).find(([,label])=>label.toLowerCase()===line.slice(0,split).trim().toLowerCase());
    return split>0 && match ? [{key:match[0],label:match[1],value:line.slice(split+1).trim()}] : [];
  });
  const item=questions[field];
  if(!item)return null;
  const [section,title,choices]=item;
  return <section className="fm-panel mx-4 my-2 max-h-[38dvh] overflow-y-auto" aria-label={section}>
    <p className="text-xs font-bold text-blue-700">{section}</p>
    <h2 className="!text-xl !my-2">{title}</h2>
    {field==='confirm'?<>
      <p className="text-sm">Edit an answer</p>
      <div className="divide-y mb-3 max-h-[16dvh] overflow-y-auto">
        {(answers.length ? answers : Object.entries(labels).map(([key,label])=>({key,label,value:''}))).map(({key,label,value})=>
          <button type="button" key={key} className="flex w-full items-center justify-between gap-3 text-left min-h-12 py-2" disabled={busy} onClick={()=>send('Edit '+key)}>
            <span className="min-w-0 break-words"><small className="block">{label}</small>{value}</span>
            <span className="font-bold text-blue-700">Edit</span>
          </button>)}
      </div>
      <button disabled={busy} className="fm-action sticky bottom-0" onClick={()=>send('Confirm')}>Confirm my answers</button>
    </>:<>
      {field==='country' && <p className="mb-2 text-sm">For several countries, type them together separated by commas.</p>}
      <div className="fm-options">{choices.map(value=><button key={value} disabled={busy} onClick={()=>send(value)}>{value}</button>)}</div>
    </>}
  </section>;
}
