import React,{useState} from 'react';
import {ChevronRight} from 'lucide-react';
import {ENGLISH_TESTS,TestForm,lineOf,problemIn,type TestScore} from './TestForm';

type Kind='choice'|'many'|'text';
type Question={title:string;help?:string;choices?:string[];kind:Kind;placeholder?:string};
const order=['home_city','country','target_degree','budget','field','intake','qualification','score','completion_year','english_test'];
const questions: Record<string,Question> = {
  home_city:{title:'Where do you live?',help:'Your city. We use it to find your nearest branch.',kind:'text',placeholder:'For example Vizag'},
  country:{title:'Where would you like to study?',help:'Choose all that you would consider.',kind:'many',choices:['USA','UK','Canada','Australia','Germany','Ireland']},
  target_degree:{title:'What do you want to study next?',kind:'choice',choices:['Masters','Bachelors','PhD','Diploma','Not sure']},
  budget:{title:'What is your budget a year?',help:'Include fees and living costs, with the currency.',kind:'text',placeholder:'For example 25 lakh rupees',choices:['Need guidance']},
  field:{title:'Which subject interests you?',kind:'text',placeholder:'For example Computer Science',choices:['Computer Science','Data Science','Business','Mechanical Engineering','Not sure']},
  intake:{title:'When do you want to start?',help:'Write a month and a year.',kind:'text',placeholder:'For example September 2027',choices:['Not decided']},
  qualification:{title:'What have you finished?',kind:'choice',choices:['12th','Diploma','Bachelors','Masters','Currently studying']},
  score:{title:'What were your marks?',help:'Your latest percentage or CGPA.',kind:'text',placeholder:'For example 7.8 CGPA or 78%',choices:['Results pending']},
  completion_year:{title:'Which year did you finish?',kind:'text',placeholder:'For example 2025',choices:['Not sure']},
  english_test:{title:'Have you taken an English test?',help:'Choose the test and copy your result.',kind:'text',placeholder:'For example IELTS 7',choices:['Not taken','Not sure']},
};
const labels:Record<string,string>={home_city:'Home city',country:'Destination',target_degree:'Intended degree',budget:'Budget',field:'Field',intake:'Intake',qualification:'Qualification',score:'Score',completion_year:'Completion year',english_test:'English test'};
const shown:Record<string,string>={country:'Country',target_degree:'Next study',budget:'Budget a year',field:'Subject',intake:'Start',qualification:'Highest study',score:'Marks',completion_year:'Year finished'};

const marker='Please check your details:';
/** The check message without its typing instructions: the screen has buttons for them. */
export const checkYourDetails=(body:string)=>body.includes(marker)?body.split('To change one answer, reply Edit followed by')[0].replace(/\n*Reply Confirm if correct\.?\s*$/,'').trim():body;
export function answersFrom(summary:string){
  return summary.split('\n').flatMap(line=>{
    const split=line.indexOf(':');
    const match=Object.entries(labels).find(([,label])=>label.toLowerCase()===line.slice(0,split).trim().toLowerCase());
    return split>0 && match ? [{key:match[0],label:shown[match[0]]||match[1],value:line.slice(split+1).trim()}] : [];
  });
}

type Message={sender_role:string;body:string};
type Props={field:string;send:(answer:string)=>void;busy:boolean;done?:boolean;messages?:Message[];requested?:boolean;onCall?:()=>void};

/** The first questions, one screen each. The answers go through the same chat the counselor reads. */
export function Intake({field,send,busy,done,messages=[],requested,onCall}:Props){
  if(done)return <div className="st-form"><div className="st-tight"><h1>Your study plan is ready</h1><p className="fm-help">Your counselor sees your answers. You can change them any time in Me.</p></div>
    {/* A full load, so the account opens with the answers just saved. */}
    <div className="st-foot"><a className="st-btn" href="/student/universities">See my courses</a><a className="st-btn st-soft" href="/student">Go to Home</a>
      <button type="button" className="st-link" style={{justifyContent:'center'}} disabled={busy||requested} onClick={onCall}>{requested?'Call requested':'Ask for a call'}</button></div></div>;
  if(field==='confirm'){
    const summary=[...messages].reverse().find(m=>m.sender_role==='ai'&&m.body.includes(marker))?.body||'';
    const answers=answersFrom(summary);
    return <div className="st-form"><div className="st-tight"><h1>Check your answers</h1><p className="fm-help">Tap one to change it.</p></div>
      <div className="st-list">{(answers.length?answers:order.map(key=>({key,label:shown[key]||labels[key],value:''}))).map(({key,label,value})=>
        <button type="button" key={key} className="st-item" disabled={busy} aria-label={'Change '+label} onClick={()=>send('Edit '+key)}><span className="st-pair"><span>{label}</span><span>{value}</span></span><ChevronRight size={18} aria-hidden/></button>)}</div>
      <div className="st-foot"><button type="button" className="st-btn" disabled={busy} onClick={()=>send('Confirm')}>{busy?'Saving…':'Confirm my answers'}</button></div></div>;
  }
  const question=questions[field];
  if(!question)return null;
  // The server asks again when it cannot use an answer. Its reason is the last thing the advisor said.
  const last=messages[messages.length-1],before=messages[messages.length-2];
  const problem=last?.sender_role==='ai'&&before?.sender_role==='student'&&!last.body.includes('·')&&/^(enter|choose|please|sorry|check|use|that)/i.test(last.body)?last.body:'';
  if(field==='english_test')return <EnglishTest key={field} question={question} step={order.indexOf(field)+1} busy={busy} problem={problem} send={send}/>;
  return <Ask key={field} question={question} step={order.indexOf(field)+1} busy={busy} problem={problem} send={send}/>;
}

function Ask({question,step,busy,problem,send}:{question:Question;step:number;busy:boolean;problem:string;send:(answer:string)=>void}){
  const [picked,setPicked]=useState<string[]>([]);
  const [text,setText]=useState('');
  const answer=text.trim()||picked.join(', ');
  const pick=(value:string)=>{setText('');setPicked(list=>question.kind==='many'?list.includes(value)?list.filter(item=>item!==value):[...list.filter(item=>item!=='Not sure'),value]:[value]);};
  const options=question.kind==='many'?[...question.choices!,'Not sure']:question.choices||[];
  const input=<div className="st-field"><label htmlFor="answer">{question.kind==='text'?'Your answer':'Another answer'}</label>
    <input id="answer" autoComplete="off" maxLength={200} placeholder={question.placeholder} value={text} onChange={event=>{setText(event.target.value);if(question.kind!=='many')setPicked([]);}}/></div>;
  return <form className="st-form" onSubmit={event=>{event.preventDefault();const typed=text.trim();const full=question.kind==='many'&&typed?[...picked.filter(item=>item!=='Not sure'),typed].join(', '):answer;if(full&&!busy)send(full);}}>
    <div className="st-stack"><p className="fm-help" style={{textAlign:'right'}}>{step} of {order.length}</p>
      <div className="st-progress" role="progressbar" aria-label="Questions" aria-valuemin={1} aria-valuemax={order.length} aria-valuenow={step}><i style={{width:100*step/order.length+'%'}}/></div></div>
    <div className="st-tight"><h1>{question.title}</h1>{question.help&&<p className="fm-help">{question.help}</p>}</div>
    {question.kind==='text'&&input}
    {options.length>0&&(question.kind==='text'?<div className="st-choices">{options.map(value=><button key={value} type="button" className="st-choice" aria-pressed={picked.includes(value)} onClick={()=>pick(value)}>{value}</button>)}</div>
      :<div className="st-stack" role={question.kind==='many'?'group':'radiogroup'} aria-label={question.title}>{options.map(value=><label key={value} className="st-radio"><input type={question.kind==='many'?'checkbox':'radio'} name="answer" checked={picked.includes(value)}
        onChange={()=>value==='Not sure'&&question.kind==='many'?setPicked(['Not sure']):pick(value)}/>{value}</label>)}</div>)}
    {question.kind==='many'&&input}
    {problem&&<p role="alert" className="st-note" data-tone="danger">{problem}</p>}
    <div className="st-foot"><button className="st-btn" disabled={busy||!answer}>{busy?'Saving…':'Continue'}</button></div>
  </form>;
}

/** The test part by part. The answer goes to the chat as one line: "IELTS 6.5 (L 7, R 6.5, W 6, S 6.5)". */
function EnglishTest({question,step,busy,problem,send}:{question:Question;step:number;busy:boolean;problem:string;send:(answer:string)=>void}){
  const [tests,setTests]=useState<TestScore[]>([]);
  const [error,setError]=useState('');
  return <form className="st-form" onSubmit={event=>{event.preventDefault();const wrong=tests.map(problemIn).find(Boolean);if(wrong)return setError(wrong);setError('');if(tests.length&&!busy)send(tests.map(lineOf).join(', '));}}>
    <div className="st-stack"><p className="fm-help" style={{textAlign:'right'}}>{step} of {order.length}</p>
      <div className="st-progress" role="progressbar" aria-label="Questions" aria-valuemin={1} aria-valuemax={order.length} aria-valuenow={step}><i style={{width:100*step/order.length+'%'}}/></div></div>
    <div className="st-tight"><h1>{question.title}</h1>{question.help&&<p className="fm-help">{question.help}</p>}</div>
    <div className="st-choices">{question.choices!.map(value=><button key={value} type="button" className="st-choice" disabled={busy} onClick={()=>send(value)}>{value}</button>)}</div>
    <TestForm date={false} types={ENGLISH_TESTS} tests={tests} onChange={setTests}/>
    {(error||problem)&&<p role="alert" className="st-note" data-tone="danger">{error||problem}</p>}
    <div className="st-foot"><button className="st-btn" disabled={busy||!tests.length}>{busy?'Saving…':'Continue'}</button></div>
  </form>;
}
