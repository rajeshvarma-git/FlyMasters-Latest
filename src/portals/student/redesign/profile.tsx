import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '@student/hooks/useAuth';
import {supabase} from '@student/integrations/supabase/client';
import {useToast} from '@student/hooks/use-toast';
import {apiUrl} from '@student/lib/apiBase';
import {sendWhatsAppOtp,verifyWhatsAppOtp} from '@student/lib/whatsappApi';
import {futureIntake,intakeError} from '@shared/intakeMonth.mjs';
import {LoadFailure} from '@shared/ScreenState';
import {Choices,Loading,Pair,Screen,Sheet} from './ui';

type Test={type:string;score:string;date:string};
export type Profile={
  version:string|null; first_name:string; last_name:string; phone:string; country:string; passport_number:string; date_of_birth:string;
  tenth_grade_score:string; twelfth_grade_score:string; bachelors_degree:string; bachelors_score:string; bachelors_institution:string;
  masters_degree:string; masters_score:string; masters_institution:string; backlogs_history:string; course_preferences:string;
  target_degree:string; highest_qualification:string; preferred_intake:string; study_budget:string; student_notes:string;
  interested_countries:string[]; test_scores:Test[];
  /** Answers given in the first questions. Shown, and replaced by the fields above once those are filled. */
  english:string; score:string;
};
type Key=Exclude<keyof Profile,'version'|'interested_countries'|'test_scores'|'english'|'score'>;

const englishTests=['IELTS','TOEFL','PTE','Duolingo'];
const allTests=[...englishTests,'GRE','GMAT','SAT'];
const levels=['Bachelors','Masters','PhD','Diploma','Certificate','Other','Not sure'];
const homes=['India','Nepal','Bangladesh','Sri Lanka','Pakistan','UAE','Qatar','Saudi Arabia','USA','UK','Canada','Australia'];
const places=['USA','UK','Canada','Australia','Germany','Ireland','France','New Zealand','Netherlands','Switzerland','Singapore','Italy','Spain','UAE','Japan','South Korea','Sweden','India','Nepal'];
const empty={first_name:'',last_name:'',phone:'',country:'',passport_number:'',date_of_birth:'',tenth_grade_score:'',twelfth_grade_score:'',bachelors_degree:'',
  bachelors_score:'',bachelors_institution:'',masters_degree:'',masters_score:'',masters_institution:'',backlogs_history:'',course_preferences:'',target_degree:'',
  highest_qualification:'',preferred_intake:'',study_budget:'',student_notes:''};

/** The mark that belongs to the highest study. Same rule as the server's scoreField. */
export function markField(qualification:string):Key{
  const lower=qualification.toLowerCase();
  if(lower.includes('master'))return 'masters_score';
  if(['bachelor','b.','btech','undergrad'].some(word=>lower.includes(word)))return 'bachelors_score';
  if(lower.includes('10')||lower.includes('tenth'))return 'tenth_grade_score';
  return 'twelfth_grade_score';
}

export async function loadProfile(userId:string):Promise<Profile>{
  const [{data:profile,error:one},{data:lead,error:two}]=await Promise.all([
    supabase.from('profiles').select('*').eq('user_id',userId).maybeSingle(),
    supabase.from('student_leads').select('*').eq('user_id',userId).maybeSingle(),
  ]) as any[];
  if(one||two)throw one||two;
  const p=profile||{},l=lead||{},extras=l.preferences||{};
  const either=(key:string)=>p[key]||extras[key]||'';
  // Older AI chat versions wrote the budget into the notes. lead.notes is the staff's own log: only that one budget line is read from it.
  const notes:string=either('student_notes');
  const noteBudget=[...String(l.notes||notes).matchAll(/Study budget \(AI chat\):\s*(.+)/g)].pop()?.[1]?.trim()||'';
  const list=[p.interested_countries,l.preferred_countries,extras.interested_countries].find(value=>Array.isArray(value)&&value.length)||[];
  return {
    ...Object.fromEntries(Object.keys(empty).map(key=>[key,either(key)])) as typeof empty,
    version:p.updated_at??null,
    first_name:p.first_name||l.first_name||'', last_name:p.last_name||l.last_name||'',
    phone:p.phone||l.phone||p.whatsapp_number||l.whatsapp_number||'',
    country:p.country||'', passport_number:p.passport_number||'', date_of_birth:(p.date_of_birth||'').slice(0,10),
    course_preferences:p.course_preferences||l.field_of_interest||extras.course_preferences||'',
    highest_qualification:p.highest_qualification||l.current_qualification||'',
    study_budget:either('study_budget')||noteBudget,
    student_notes:notes.replace(/^\s*Study budget \(AI chat\):.*$/gm,'').replace(/\n{2,}/g,'\n').trim(),
    interested_countries:list, test_scores:extras.test_scores||l.test_scores||p.test_scores||[],
    english:either('english_test'), score:p.academic_score||l.academic_score||'',
  };
}

export async function saveProfile(profile:Profile):Promise<string>{
  if(!profile.interested_countries.length)throw new Error('First choose the country you want to study in, in My study plan.');
  const {version,english,score,interested_countries,test_scores,...fields}=profile;
  const body={...Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,value||null])),
    first_name:fields.first_name, last_name:fields.last_name, target_degree:fields.target_degree||'Not sure', degree_level:fields.target_degree||'Not sure',
    interested_countries, test_scores, expected_updated_at:version};
  const {data:{session}}=await supabase.auth.getSession();
  const response=await fetch(apiUrl('/api/case/me/profile'),{method:'POST',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+(session?.access_token||'')},body:JSON.stringify(body)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok)throw new Error(result.error||'Your change was not saved. Please try again.');
  return result.updated_at;
}

export function useProfile(){
  const {user}=useAuth();
  const {toast}=useToast();
  const [profile,setProfile]=useState<Profile|null>(null);
  const [failed,setFailed]=useState(false);
  const [saving,setSaving]=useState(false);
  const load=()=>{setFailed(false);if(user)loadProfile(user.id).then(setProfile).catch(()=>setFailed(true));};
  useEffect(load,[user?.id]);
  async function save(change:Partial<Profile>){
    if(!profile||saving)return false;
    setSaving(true);
    try{
      const next={...profile,...change};
      next.version=await saveProfile(next);
      setProfile(next);
      toast({title:'Saved'});
      return true;
    }catch(error){
      toast({title:'Not saved',description:/failed to fetch/i.test(String(error))?'Check your connection and try again.':(error as Error).message,variant:'destructive'});
      return false;
    }finally{setSaving(false);}
  }
  return {user,profile,setProfile,failed,saving,save,load};
}

type Editor={label:string;help?:string;value:string;kind:'text'|'date'|'choice'|'countries'|'tests'|'intake'|'long';field?:Key;options?:string[];tests?:string[];placeholder?:string};
const testText=(list:Test[])=>list.map(test=>test.type+' '+test.score).join(', ');

export function planRows(p:Profile):Editor[]{
  const mark=markField(p.highest_qualification);
  const english=p.test_scores.filter(test=>englishTests.includes(test.type));
  return [
    {label:'Highest study',value:p.highest_qualification,kind:'text',field:'highest_qualification',placeholder:'For example B.Tech'},
    {label:'Marks',value:p[mark]||p.score,kind:'text',field:mark,placeholder:'For example 7.8 CGPA or 78%'},
    {label:'Next study',value:p.target_degree,kind:'choice',field:'target_degree',options:levels},
    {label:'Subject',value:p.course_preferences,kind:'text',field:'course_preferences',placeholder:'For example Computer Science'},
    {label:'Country',value:p.interested_countries.join(', '),kind:'countries',help:'Choose all that you would consider.'},
    {label:'Start',value:p.preferred_intake,kind:'intake',field:'preferred_intake'},
    {label:'Budget a year',value:p.study_budget,kind:'text',field:'study_budget',placeholder:'For example 25 lakh rupees'},
    {label:'English test',value:testText(english)||p.english,kind:'tests',tests:englishTests,help:'Leave this empty if you have not taken a test yet.'},
    {label:'Note for counselor',value:p.student_notes,kind:'long',field:'student_notes',help:'Anything your counselor should know. Your counselor and your branch can read it.',placeholder:'For example I want a course with a paid internship'},
  ];
}
export function markRows(p:Profile):Editor[]{
  const other=p.test_scores.filter(test=>!englishTests.includes(test.type));
  const text=(label:string,field:Key,placeholder?:string,kind:Editor['kind']='text'):Editor=>({label,field,value:p[field],kind,placeholder});
  return [
    {...text('Date of birth','date_of_birth',undefined,'date'),value:birthDate(p.date_of_birth)},
    {...text('Lives in','country',undefined,'choice'),options:homes},
    text('Passport','passport_number','Number on your passport'),
    text('10th marks','tenth_grade_score','For example 9.0 CGPA'),
    text('12th marks','twelfth_grade_score','For example 91%'),
    text('Bachelors','bachelors_degree','For example B.Tech in Computer Science'),
    text('Bachelors marks','bachelors_score','For example 7.8 CGPA'),
    text('College','bachelors_institution','Name of the college'),
    ...(p.masters_degree||p.masters_score||p.masters_institution||/master/i.test(p.highest_qualification)?[
      text('Masters','masters_degree','For example M.Tech'),text('Masters marks','masters_score','For example 8.2 CGPA'),text('Masters college','masters_institution','Name of the college')]:[]),
    text('Backlogs','backlogs_history','Write None if you have none'),
    {label:'Other tests',value:testText(other),kind:'tests',tests:allTests.filter(name=>!englishTests.includes(name)),help:'GRE, GMAT or SAT, if you have taken one.'},
  ];
}
function birthDate(value:string){
  const date=value?new Date(value+'T00:00:00'):null;
  return !date||Number.isNaN(date.getTime())?'':date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
}

function EditSheet({row,profile,saving,onClose,onSave}:{row:Editor;profile:Profile;saving:boolean;onClose:()=>void;onSave:(change:Partial<Profile>)=>Promise<boolean>}){
  const [value,setValue]=useState(row.field?(row.field===markField(profile.highest_qualification)&&row.label==='Marks'?profile[row.field]||profile.score:profile[row.field]):'');
  const [countries,setCountries]=useState(profile.interested_countries);
  const [other,setOther]=useState('');
  const mine=profile.test_scores.filter(test=>row.tests?.includes(test.type));
  const [tests,setTests]=useState<Record<string,string>>(Object.fromEntries(mine.map(test=>[test.type,test.score])));
  const [error,setError]=useState('');
  const [month,year]=value.split(' ');
  const years=Array.from({length:4},(_,i)=>String(new Date().getFullYear()+i));
  async function submit(event:React.FormEvent){
    event.preventDefault();
    setError('');
    let change:Partial<Profile>;
    if(row.kind==='countries'){
      const extra=other.trim().replace(/\b\w/g,letter=>letter.toUpperCase());
      const list=extra&&!countries.includes(extra)?[...countries,extra]:countries;
      if(!list.length)return setError('Choose at least one country.');
      change={interested_countries:list};
    }else if(row.kind==='tests'){
      const kept=profile.test_scores.filter(test=>!row.tests!.includes(test.type));
      change={test_scores:[...kept,...row.tests!.filter(type=>tests[type]?.trim()).map(type=>({type,score:tests[type].trim(),date:mine.find(test=>test.type===type)?.date||''}))]};
    }else{
      if(row.kind==='intake'&&value&&!futureIntake(value))return setError(intakeError);
      if(row.field==='target_degree'&&!value)return setError('Choose one answer.');
      change={[row.field!]:value.trim()};
    }
    if(await onSave(change))onClose();
  }
  const toggle=(country:string)=>setCountries(list=>list.includes(country)?list.filter(item=>item!==country):[...list,country]);
  const id='edit-value';
  return <Sheet open onClose={onClose} title={row.label} sub={row.help}>
    <form className="st-stack" onSubmit={submit}>
      {(row.kind==='text'||row.kind==='date')&&<input id={id} aria-label={row.label} type={row.kind==='date'?'date':'text'} max={row.kind==='date'?new Date().toISOString().slice(0,10):undefined}
        placeholder={row.placeholder} value={value} autoComplete="off" maxLength={300} onChange={event=>setValue(event.target.value)}/>}
      {row.kind==='long'&&<textarea id={id} aria-label={row.label} rows={5} placeholder={row.placeholder} value={value} maxLength={1000} onChange={event=>setValue(event.target.value)}/>}
      {row.kind==='choice'&&<div className="st-choices">{[...new Set([value,...row.options!].filter(Boolean))].map(option=>
        <button key={option} type="button" className="st-choice" aria-pressed={value===option} onClick={()=>setValue(option)}>{option}</button>)}</div>}
      {row.kind==='countries'&&<>
        <div className="st-choices">{[...new Set([...countries,...places])].map(country=>
          <button key={country} type="button" className="st-choice" aria-pressed={countries.includes(country)} onClick={()=>toggle(country)}>{country}</button>)}</div>
        <div className="st-field"><label htmlFor="other-country">Another country</label><input id="other-country" value={other} maxLength={100} onChange={event=>setOther(event.target.value)}/></div>
      </>}
      {row.kind==='intake'&&<>
        <div className="st-two">
          <div className="st-field"><label htmlFor="start-month">Month</label><select id="start-month" value={value==='Not decided'?'':month||''} onChange={event=>setValue(event.target.value+' '+(year&&/^\d/.test(year)?year:years[1]))}>
            <option value="" disabled>Choose</option>{['January','February','March','April','May','June','July','August','September','October','November','December'].map(name=><option key={name}>{name}</option>)}</select></div>
          <div className="st-field"><label htmlFor="start-year">Year</label><select id="start-year" value={/^\d{4}$/.test(year||'')?year:''} onChange={event=>setValue((value==='Not decided'||!month?'September':month)+' '+event.target.value)}>
            <option value="" disabled>Choose</option>{[...new Set([...(/^\d{4}$/.test(year||'')?[year]:[]),...years])].map(name=><option key={name}>{name}</option>)}</select></div>
        </div>
        <button type="button" className="st-choice" style={{alignSelf:'flex-start'}} aria-pressed={value==='Not decided'} onClick={()=>setValue('Not decided')}>Not decided</button>
      </>}
      {row.kind==='tests'&&<div className="st-two">{row.tests!.map(type=><div className="st-field" key={type}><label htmlFor={'test-'+type}>{type}</label>
        <input id={'test-'+type} inputMode="decimal" maxLength={20} placeholder="Score" value={tests[type]||''} onChange={event=>setTests({...tests,[type]:event.target.value})}/></div>)}</div>}
      {error&&<p role="alert" className="st-note" data-tone="danger">{error}</p>}
      <button className="st-btn" disabled={saving}>{saving?'Saving…':'Save'}</button>
    </form>
  </Sheet>;
}

/** Name and answer, one per row. Tap a row to change it. */
export function ProfileRows({rows,state}:{rows:(profile:Profile)=>Editor[];state:ReturnType<typeof useProfile>}){
  const [open,setOpen]=useState('');
  const {profile,failed,saving,save,load}=state;
  if(failed)return <LoadFailure message="Your details could not be loaded." retry={load}/>;
  if(!profile)return <div className="st-skeleton" style={{height:360}} role="status" aria-label="Loading your details"/>;
  const list=rows(profile);
  const row=list.find(item=>item.label===open);
  return <>
    <div className="st-list">{list.map(item=><Pair key={item.label} label={item.label} value={item.value||'Not added'} onClick={()=>setOpen(item.label)}/>)}</div>
    {row&&<EditSheet key={row.label} row={row} profile={profile} saving={saving} onClose={()=>setOpen('')} onSave={save}/>}
  </>;
}

const back={to:'/student/profile',label:'Me'};
export function StudyPlan(){
  const state=useProfile();
  return <Screen read title="My study plan" sub="Your courses come from these answers. Tap one to change it." back={back}
    foot={<Link className="st-btn" to="/student/universities">See my courses</Link>}><ProfileRows rows={planRows} state={state}/></Screen>;
}
export function PassportAndMarks(){
  const state=useProfile();
  return <Screen read title="Passport and marks" sub="Universities ask for these. Tap one to change it." back={back}><ProfileRows rows={markRows} state={state}/></Screen>;
}

export function ContactDetails(){
  const state=useProfile();
  const {profile,failed,load}=state;
  if(failed)return <Screen read title="Contact details" back={back}><LoadFailure message="Your details could not be loaded." retry={load}/></Screen>;
  if(!profile)return <Loading label="Loading your contact details"/>;
  return <ContactForm key={state.user?.id} state={state} profile={profile}/>;
}
export function ContactForm({state,profile}:{state:ReturnType<typeof useProfile>;profile:Profile}){
  const {user,saving,save,setProfile}=state;
  const [first,setFirst]=useState(profile.first_name);
  const [last,setLast]=useState(profile.last_name);
  const [changing,setChanging]=useState(false);
  const changed=first.trim()!==profile.first_name||last.trim()!==profile.last_name;
  return <Screen read title="Contact details" sub="Offer letters go to this email." back={back}>
    <form className="st-stack st-grow" onSubmit={event=>{event.preventDefault();void save({first_name:first.trim(),last_name:last.trim()});}}>
      <div className="st-field"><label htmlFor="first_name">First name</label><input id="first_name" autoComplete="given-name" required maxLength={100} value={first} onChange={event=>setFirst(event.target.value)}/></div>
      <div className="st-field"><label htmlFor="last_name">Last name</label><input id="last_name" autoComplete="family-name" required maxLength={100} value={last} onChange={event=>setLast(event.target.value)}/>
        <small>Use your name as it is on your passport.</small></div>
      <div className="st-list">
        <div className="st-item"><span className="st-grow st-tight"><span className="fm-help">Email</span><span className="st-strong">{user?.email||'Not added'}</span></span></div>
        <div className="st-item"><span className="st-grow st-tight"><span className="fm-help">WhatsApp number</span><span className="st-strong" dir="ltr">{profile.phone||'Not added'}</span></span>
          <button type="button" className="st-link" onClick={()=>setChanging(true)}>Change</button></div>
      </div>
      <p className="fm-help">We send a code to check a new number. To change your email, ask your counselor in Chat.</p>
      <div className="st-foot"><button className="st-btn" disabled={saving||!changed}>{saving?'Saving…':'Save changes'}</button></div>
    </form>
    {changing&&<ChangeNumber onClose={()=>setChanging(false)} onDone={(phone,version)=>{setProfile({...profile,phone,version:version||profile.version});setChanging(false);}}/>}
  </Screen>;
}

function ChangeNumber({onClose,onDone}:{onClose:()=>void;onDone:(phone:string,version?:string)=>void}){
  const {toast}=useToast();
  const [number,setNumber]=useState('');
  const [code,setCode]=useState('');
  const [sent,setSent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function go(confirm:boolean){
    if(busy)return;
    setBusy(true);setMessage('');
    try{
      if(!confirm){await sendWhatsAppOtp(number.trim(),true);setSent(true);return;}
      const result=await verifyWhatsAppOtp(number.trim(),code);
      if(!result.verified)throw new Error('That code did not match. Please try again.');
      toast({title:'WhatsApp number changed'});
      onDone(result.phone_number.replace(/\s/g,''),result.updated_at);
    }catch(error){setMessage(error instanceof Error?error.message:'Please try again.');}
    finally{setBusy(false);}
  }
  return <Sheet open onClose={onClose} title={sent?'Enter the code':'New WhatsApp number'} sub={sent?'Sent on WhatsApp to '+number+'. Your old number works until you confirm.':'Include the country code, for example +91.'}>
    <form className="st-stack" onSubmit={event=>{event.preventDefault();void go(sent);}}>
      {sent?<CodeBoxes value={code} onChange={setCode} label="WhatsApp code"/>
        :<input type="tel" autoComplete="tel" aria-label="New WhatsApp number" placeholder="+91 98765 43210" required value={number} onChange={event=>setNumber(event.target.value)}/>}
      {message&&<p role="alert" className="st-note" data-tone="danger">{message}</p>}
      <button className="st-btn" disabled={busy||(sent?code.length!==6:!number.trim())}>{busy?'Please wait…':sent?'Confirm':'Send code'}</button>
      {sent&&<div className="st-between"><button type="button" className="st-link" onClick={()=>{setSent(false);setCode('');setMessage('');}}>Change number</button>
        <button type="button" className="st-link" disabled={busy} onClick={()=>void go(false)}>Send again</button></div>}
    </form>
  </Sheet>;
}

/** Six boxes over one real input, so paste and the phone's own code filling both work. */
export function CodeBoxes({value,onChange,label='Six-digit code',disabled}:{value:string;onChange:(value:string)=>void;label?:string;disabled?:boolean}){
  return <div className="st-code">
    {Array.from({length:6},(_,i)=><span key={i} aria-hidden data-now={i===Math.min(value.length,5)?'':undefined}>{value[i]||''}</span>)}
    <input aria-label={label} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} disabled={disabled} value={value}
      onChange={event=>onChange(event.target.value.replace(/\D/g,'').slice(0,6))}/>
  </div>;
}
