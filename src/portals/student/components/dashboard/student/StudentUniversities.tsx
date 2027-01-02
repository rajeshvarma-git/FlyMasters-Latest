import React,{useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {Check,ChevronLeft,Heart,Search} from 'lucide-react';
import {LoadFailure} from '@shared/ScreenState';
import {useAuth} from '@student/hooks/useAuth';
import {useToast} from '@student/hooks/use-toast';
import {supabase} from '@student/integrations/supabase/client';
import {searchUniversities,universityCourses,type PublicCourse,type PublicUniversity,type SearchOptions} from '@student/lib/publicUniversities';
import {normalizeCountry} from '@student/lib/universityRecommendations';
import {FEE_NOTE} from '../../../../../shared/feeNote.mjs';
import {courseFacts,firstSubject,levelFor,levelName,mastersFirst,meetsEnglish,popularFirst} from '../../../redesign/courses.mjs';
import {loadProfile,type Profile} from '../../../redesign/profile';
import {useCounselor,useSummary} from '../../../redesign/summary';
import {MatchGroups,Reasons,schoolOf,useMatches,verdict} from '../../../redesign/Matches';
import type {Match} from '@shared/MatchList';
import {Chip,Choices,Empty,Loading,Pair,Sheet,plural} from '../../../redesign/ui';
import {UniversityInfoView} from './UniversityInfoView';

type Pick={school:PublicUniversity;course:PublicCourse|null;match?:Match};
type Saved={university_id:string;course_name?:string|null};
type Filters={q:string;country:string;level:string;max_fee:string};
const placeOf=(school:PublicUniversity)=>[school.city,school.country].filter(Boolean).join(', ');
const keyOf=(pick:Pick)=>pick.course?.id||pick.school.ids[0];
/** Round yearly fees worth filtering by, in the money of that country. */
const feeSteps:Record<string,number[]>={INR:[200000,500000,1000000],JPY:[1000000,2000000,3000000]};

export function StudentUniversities(){
  const {user}=useAuth();
  const {toast}=useToast();
  const {summary,reload}=useSummary();
  const {who}=useCounselor();
  const [params,setParams]=useSearchParams();
  const [profile,setProfile]=useState<Profile|null>(null);
  const [ready,setReady]=useState(false);
  const [saved,setSaved]=useState<Saved[]>([]);
  const [saving,setSaving]=useState('');
  const [rows,setRows]=useState<PublicUniversity[]>([]);
  const [total,setTotal]=useState(0);
  const [similar,setSimilar]=useState(false);
  const [currency,setCurrency]=useState<string|null>(null);
  const [options,setOptions]=useState<SearchOptions>({countries:[],levels:[],fields:[]});
  const [more,setMore]=useState(false);
  const [offset,setOffset]=useState(0);
  const [loading,setLoading]=useState(true);
  const [failed,setFailed]=useState('');
  const [again,setAgain]=useState(0);
  const [picked,setPicked]=useState<Pick|null>(null);
  const [sheet,setSheet]=useState(false);
  const filters:Filters={q:params.get('q')||'',country:params.get('country')||'',level:params.get('level')||'',max_fee:params.get('fee')||''};
  const [text,setText]=useState(filters.q);
  const [draft,setDraft]=useState(filters);
  const opened=params.get('course');

  const change=(next:Partial<Filters>)=>{
    const all={...filters,...next};
    const url=new URLSearchParams();
    // "all" remembers that the student cleared everything, so the study plan is not filled in again.
    url.set('all','1');
    if(all.q.trim())url.set('q',all.q.trim());
    if(all.country)url.set('country',all.country);
    if(all.level)url.set('level',all.level);
    if(all.max_fee&&all.country)url.set('fee',all.max_fee);
    setOffset(0);
    setParams(url,{replace:true});
  };

  useEffect(()=>{
    if(!user)return;
    let live=true;
    void readSaved();
    loadProfile(user.id).then(value=>{if(live)setProfile(value);}).catch(()=>{}).finally(()=>{if(live)setReady(true);});
    return ()=>{live=false;};
  },[user?.id]);
  async function readSaved(){
    const {data}=await supabase.from('user_favorites').select('*').eq('user_id',user!.id);
    if(data)setSaved(data as Saved[]);
  }

  // The first visit shows the courses that fit the study plan. Searching everything is one tap away.
  const started=['q','country','level','fee','all'].some(key=>params.has(key));
  const matches=useMatches(!started&&!!user);
  const searchAll=async()=>{
    const levels=options.levels.length?options.levels:await searchUniversities({q:'',country:'',level:'',field:'',max_fee:''},0).then(page=>page.options?.levels||[]).catch(()=>[]);
    change({q:firstSubject(profile?.course_preferences),country:normalizeCountry(profile?.interested_countries[0]),level:levelFor(profile?.target_degree,levels)});
  };

  useEffect(()=>setText(filters.q),[filters.q]);
  useEffect(()=>{
    if(text.trim()===filters.q||!started)return;
    const timer=setTimeout(()=>change({q:text}),400);
    return ()=>clearTimeout(timer);
  },[text]);

  const query=JSON.stringify(filters);
  const shown=useRef('');
  useEffect(()=>{
    if(!started){setLoading(false);return;}
    const controller=new AbortController();
    setLoading(true);setFailed('');
    searchUniversities({...filters,field:''},offset,controller.signal).then(page=>{
      // Names that only look alike ignore the filters, so they are offered only when there are none.
      const rows=page.similar&&(filters.country||filters.level)?[]:page.rows;
      setRows(old=>offset&&shown.current===query?[...old,...rows]:rows);
      shown.current=query;
      setTotal(page.total);setMore(page.more);setSimilar(page.similar);setCurrency(page.currency);
      if(page.options)setOptions(page.options);
      setLoading(false);
    }).catch(error=>{if(!controller.signal.aborted){setFailed(error.message);setLoading(false);}});
    return ()=>controller.abort();
  },[query,offset,again,started]);

  const matched:Pick[]=matches.data?(['top','medium','low','later'] as const).flatMap(group=>matches.data![group]).map(match=>({school:schoolOf(match),course:match.facts as PublicCourse,match})):[];
  const picks:Pick[]=!started?matched:rows.map(school=>({school,course:school.programs[0]||null}));
  const current=picked&&keyOf(picked)===opened?picked:picks.find(pick=>keyOf(pick)===opened)||null;
  const pane=current||picks[0]||null;
  const savedFor=(pick:Pick)=>saved.find(row=>pick.school.ids.includes(String(row.university_id)));
  const isSaved=(pick:Pick)=>{const row=savedFor(pick);return !!row&&(!row.course_name||!pick.course||row.course_name===pick.course.name);};

  const open=(pick:Pick)=>{setPicked(pick);const url=new URLSearchParams(params);url.set('course',keyOf(pick));setParams(url,{replace:!!opened});};
  const close=()=>{const url=new URLSearchParams(params);url.delete('course');setParams(url,{replace:true});};
  // On a phone a course replaces the list, so it starts at its own top.
  useEffect(()=>{if(opened&&window.matchMedia('(max-width:899px)').matches)window.scrollTo(0,0);},[opened]);

  async function toggle(pick:Pick){
    if(!user||saving)return;
    const row=savedFor(pick),remove=isSaved(pick);
    setSaving(keyOf(pick));
    try{
      const {error}=remove
        ?await supabase.from('user_favorites').delete().eq('user_id',user.id).eq('university_id',row!.university_id)
        :await supabase.from('user_favorites').insert({user_id:user.id,university_id:row?.university_id||pick.school.ids[0],course_name:pick.course?.name||null} as any);
      if(error)throw error;
      await readSaved();
      reload();
      toast({title:remove?'Removed from my list':'Saved to my list'});
    }catch(error){toast({title:'Not saved',description:error instanceof Error?error.message:'Please try again.',variant:'destructive'});}
    finally{setSaving('');}
  }

  const listCount=summary?summary.choices:saved.length;
  const active=[filters.level,filters.max_fee].filter(Boolean).length;
  const openFilters=()=>{setDraft(filters);setSheet(true);};
  const preferred=[...new Set((profile?.interested_countries||[]).map(normalizeCountry))];
  const known=popularFirst(options.countries.map(country=>country.name));
  const steps=(currency&&feeSteps[currency])||[20000,30000,40000];

  const details=(pick:Pick)=><CourseDetails key={keyOf(pick)} pick={pick} profile={profile} match={pick.match} saved={isSaved(pick)} busy={!!saving} who={who} onSave={()=>void toggle(pick)}
    onOpen={course=>open({school:pick.school,course})}/>;
  if(!ready&&!rows.length)return <Loading label="Loading courses"/>;

  return <>
    <section className={'st-screen'+(opened&&current?' st-only-wide-flex':'')}>
      <header className="st-head"><h1>Courses</h1></header>
      <div className="st-choices" role="group" aria-label="Courses to show"><button type="button" className="st-choice" aria-pressed={!started} onClick={()=>{setOffset(0);setParams(new URLSearchParams(),{replace:true});}}>For you</button>
        <button type="button" className="st-choice" aria-pressed={started} onClick={()=>{if(!started)void searchAll();}}>Search all</button><Link className="st-link st-only-phone" style={{marginLeft:'auto',alignSelf:'center'}} to="/student/shortlists">My list{listCount?' ('+listCount+')':''}</Link></div>
      {!started?<div className="st-cols st-cols-pane">
        <div className="st-stack"><MatchGroups state={matches} isSaved={match=>isSaved({school:schoolOf(match),course:match.facts as PublicCourse})} busy={!!saving} current={pane?keyOf(pane):''} who={who}
          onOpen={match=>open(matched.find(pick=>pick.match===match)!)} onSave={match=>void toggle(matched.find(pick=>pick.match===match)!)}/><p className="fm-help">{FEE_NOTE}</p></div>
        {pane&&<div className="st-card st-only-wide st-pane">{details(pane)}</div>}
      </div>:<>
      <div className="st-search"><Search size={18} aria-hidden/><input type="search" enterKeyHint="search" aria-label="Search courses or universities" placeholder="Course or university" maxLength={120} value={text} onChange={event=>setText(event.target.value)}/></div>
      <div className="st-choices">
        <button type="button" className="st-choice" data-on={!!filters.country||undefined} onClick={openFilters}>{filters.country||'Any country'}</button>
        <button type="button" className="st-choice" data-on={!!filters.level||undefined} onClick={openFilters}>{filters.level?levelName(filters.level):'Any level'}</button>
        <button type="button" className="st-choice" data-on={!!filters.max_fee||undefined} onClick={openFilters}>{filters.max_fee?'Under '+[currency,Number(filters.max_fee).toLocaleString('en')].filter(Boolean).join(' '):'More filters'}</button>
      </div>
      {failed?<LoadFailure message={failed} retry={()=>setAgain(n=>n+1)}/>:<div className="st-between st-results"><p className="fm-help" role="status">{loading&&!offset?'Looking for courses…':!rows.length?'':similar?'No exact match. These names are close.':plural(total,'university','universities')+', best match first'}</p></div>}
      {loading&&!rows.length&&<div className="st-stack">{[1,2,3].map(n=><div key={n} className="st-skeleton" style={{height:132}}/>)}</div>}
      {!!rows.length&&<div className="st-cols st-cols-pane" aria-busy={loading}>
        <div className="st-stack">
          {picks.map(pick=><CourseCard key={pick.school.ids[0]} pick={pick} saved={isSaved(pick)} busy={!!saving} current={pane===pick||!!pane&&keyOf(pane)===keyOf(pick)} onOpen={()=>open(pick)} onSave={()=>void toggle(pick)}/>)}
          <p className="fm-help">{FEE_NOTE}</p>
          {more&&<button type="button" className="st-btn st-soft" disabled={loading} onClick={()=>setOffset(rows.length)}>{loading?'Loading…':'Show more'}</button>}
        </div>
        {pane&&<div className="st-card st-only-wide st-pane">{details(pane)}</div>}
      </div>}
      {!loading&&!failed&&!rows.length&&<Empty title={'No '+(filters.q?'“'+filters.q+'” ':'')+'courses'+(filters.country?' in '+filters.country:'')}
        action={<div className="st-stack">{(filters.country||filters.level||filters.max_fee)&&<button type="button" className="st-btn" onClick={()=>change({country:'',level:'',max_fee:''})}>Search every country</button>}
          <Link className="st-btn st-soft" to="/student/messages" state={{draft:'Please help me find a course'+(filters.q?' in '+filters.q:'')+(filters.country?', '+filters.country:'')+'.'}}>Ask {who} to find one</Link></div>}>Try a wider subject, or look in every country.</Empty>}
      </>}
    </section>
    {opened&&current&&<section className="st-screen st-only-phone-flex"><button type="button" className="st-link st-back" onClick={close}><ChevronLeft size={18} aria-hidden/>Courses</button>{details(current)}</section>}

    <Sheet open={sheet} onClose={()=>setSheet(false)} title="Filters">
      <div className="st-field"><label htmlFor="filter-country">Country</label>
        <select id="filter-country" value={draft.country} onChange={event=>setDraft({...draft,country:event.target.value,max_fee:''})}>
          <option value="">Any country</option>
          {preferred.filter(name=>known.includes(name)).length>0&&<optgroup label="In my study plan">{preferred.filter(name=>known.includes(name)).map(name=><option key={name}>{name}</option>)}</optgroup>}
          <optgroup label="All countries">{[...new Set([...(draft.country?[draft.country]:[]),...known])].filter(name=>!preferred.includes(name)||!known.includes(name)).map(name=><option key={name}>{name}</option>)}</optgroup>
        </select></div>
      <Choices label="Level" value={draft.level} onChange={level=>setDraft({...draft,level})} options={[{value:'',label:'Any'},...[...new Set([...(draft.level?[draft.level]:[]),...mastersFirst(options.levels)])].map(value=>({value,label:levelName(value)}))]}/>
      {draft.country&&draft.country===filters.country&&currency?<Choices label="Fee" value={draft.max_fee} onChange={max_fee=>setDraft({...draft,max_fee})}
        options={[{value:'',label:'Any'},...steps.map(step=>({value:String(step),label:'Under '+currency+' '+step.toLocaleString('en')}))]}/>:<p className="fm-help">Choose a country and press Search. Then you can filter by fee.</p>}
      <button type="button" className="st-btn" onClick={()=>{setSheet(false);change(draft);}}>Search</button>
      <button type="button" className="st-btn st-line" onClick={()=>{setSheet(false);change({country:'',level:'',max_fee:''});}}>Clear all</button>
    </Sheet>
  </>;
}

function CourseCard({pick:{school,course},saved,busy,current,onOpen,onSave}:{pick:Pick;saved:boolean;busy:boolean;current:boolean;onOpen:()=>void;onSave:()=>void}){
  const facts=course?courseFacts(course).slice(0,3):[];
  const name=course?.name||school.name;
  return <article className="st-card st-stack st-course" data-current={current||undefined}>
    <div className="st-row" style={{alignItems:'flex-start'}}>
      <button type="button" className="st-open" data-testid="view-university" onClick={onOpen}><h2>{name}</h2>{course&&<span>{school.name}</span>}<span className="fm-help">{placeOf(school)}</span></button>
      <button type="button" className="st-heart" aria-pressed={saved} disabled={busy} aria-label={(saved?'Remove from my list: ':'Save to my list: ')+name} onClick={onSave}><Heart size={20} aria-hidden fill={saved?'currentColor':'none'}/></button>
    </div>
    {facts.length>0&&<dl className="st-inline-facts">{facts.map(fact=><div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
    {school.programs_total>1&&<button type="button" className="st-link st-tail" onClick={onOpen}>{plural(school.programs_total-1,'more course')} here</button>}
  </article>;
}

export function CourseDetails({pick:{school,course},match,profile,saved,busy,who,onSave,onOpen}:{pick:Pick;match?:Match;profile:Profile|null;saved:boolean;busy:boolean;who:string;onSave:()=>void;onOpen:(course:PublicCourse)=>void}){
  const [others,setOthers]=useState<PublicCourse[]|null>(null);
  const [more,setMore]=useState(false);
  const [message,setMessage]=useState('');
  const english=course&&!match?meetsEnglish(course.ielts,profile?.test_scores,profile?.english):null;
  async function load(){
    setMessage('Loading…');
    try{
      const page=await universityCourses(school.ids,{q:'',country:'',level:course?.level||'',field:'',max_fee:''},others?.length||0);
      setOthers([...(others||[]),...page.rows]);setMore(page.more);setMessage('');
    }catch(error){setMessage(error instanceof Error?error.message:'Please try again.');}
  }
  return <div className="st-stack st-grow" data-testid="university-panel">
    <div className="st-tight"><h2 className="fm-title">{course?.name||school.name}</h2>{course&&<p>{school.name}</p>}<p className="fm-help">{placeOf(school)}</p></div>
    {course&&<div className="st-list">{[...courseFacts(course),...(course.level?[{label:'Level',value:levelName(course.level)}]:[])].map(fact=><Pair key={fact.label} label={fact.label} value={fact.value}/>)}
      {!!school.rank&&<Pair label="World rank" value={school.rank+(school.rank_year?' in '+school.rank_year:'')}/>}</div>}
    {match&&<div className="st-tight"><h3>{verdict(match)}</h3><Reasons match={match} all/><p className="fm-help">The university decides.</p></div>}
    {english&&<p className="st-row" style={{gap:8,color:english.meets?'var(--success)':'var(--warning)',fontWeight:700}}>{english.meets&&<Check size={18} aria-hidden/>}{english.text}</p>}
    <p className="fm-help">{FEE_NOTE}</p>
    {saved&&<div><Chip tone="success">In my list</Chip></div>}
    <button type="button" className={'st-btn'+(saved?' st-line':'')} disabled={busy} onClick={onSave}>{saved?'Remove from my list':'Save to my list'}</button>
    <Link className="st-btn st-soft" to="/student/messages" state={{draft:'I would like to know more about '+[course?.name,school.name].filter(Boolean).join(' at ')+'.'}}>Ask {who}</Link>
    <details className="st-more"><summary className="st-link">About the university</summary><UniversityInfoView universityId={school.ids[0]}/></details>
    {school.programs_total>1&&(others?<><h3>Other courses here</h3><div className="st-list">{others.filter(item=>item.id!==course?.id).map(item=><button key={item.id} type="button" className="st-item" onClick={()=>onOpen(item)}>
      <span className="st-grow st-tight"><span className="st-strong">{item.name}</span><span className="fm-help">{courseFacts(item).slice(0,2).map(fact=>fact.value).join(', ')}</span></span></button>)}</div></>:null)}
    {school.programs_total>1&&(!others||more)&&<button type="button" className="st-link" onClick={()=>void load()}>{others?'Show more courses':'See other courses here'}</button>}
    {message&&<p role="status" className="fm-help">{message}</p>}
  </div>;
}
