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
export function Intake({field,send,busy}:{field:string;send:(s:string)=>void;busy:boolean}){
  const item=questions[field];
  if(!item)return null;
  const [section,title,choices]=item;
  return <section className="fm-panel mx-4 my-2 max-h-[38dvh] overflow-y-auto" aria-label={section}>
    <p className="text-xs font-bold text-blue-700">{section}</p>
    <h2 className="!text-xl !my-2">{title}</h2>
    {field==='confirm'?<>
      <details><summary className="min-h-12 cursor-pointer text-blue-700">Edit an answer</summary>
        <div className="fm-options">{Object.entries({home_city:'Home city',completion_year:'Completion year',english_test:'English test',qualification:'Qualification',target_degree:'Next degree',country:'Countries',field:'Subject',score:'Marks',intake:'Intake',budget:'Budget'}).map(([key,label])=>
          <button key={key} disabled={busy} onClick={()=>send('Edit '+key)}>{label}</button>)}</div>
      </details>
      <button disabled={busy} className="fm-action" onClick={()=>send('Confirm')}>Confirm my answers</button>
    </>:<>
      {field==='country' && <p className="mb-2 text-sm">For several countries, type them together separated by commas.</p>}
      <div className="fm-options">{choices.map(value=><button key={value} disabled={busy} onClick={()=>send(value)}>{value}</button>)}</div>
    </>}
  </section>;
}
