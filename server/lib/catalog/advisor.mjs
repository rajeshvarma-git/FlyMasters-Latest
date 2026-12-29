import iso from "i18n-iso-countries";
import { catalogReads } from "./reads.mjs";

const fields = {
  highest_qualification:"Completed qualification", tenth_grade_score:"10th", twelfth_grade_score:"12th",
  bachelors_score:"Bachelor’s score", masters_score:"Master’s score", academic_score:"Academic score",
  target_degree:"Intended degree", course_preferences:"Intended subject", interested_countries:"Destinations",
  preferred_intake:"Intake", study_budget:"Budget"
};
export function savedDetails(p) {
  return Object.entries(fields).flatMap(([key,label]) => {
    const value = Array.isArray(p[key]) ? p[key].join(", ") : p[key];
    return value != null && String(value).trim() ? [label+": "+value] : [];
  }).join("\n");
}
function money(value) {
  const m=String(value||"").replace(/,/g,"").trim().match(/^(?:(₹|INR|USD|GBP|CAD|EUR|AUD|£|€)\s*)?(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|l|k)?\s*(INR|USD|GBP|CAD|EUR|AUD)?$/i);
  if (!m) return null;
  const currency=(m[1]||m[4]||"").toUpperCase();
  return {unit:({"₹":"INR","£":"GBP","€":"EUR"})[currency]||currency, amount:Number(m[2])*(m[3]?m[3].toLowerCase()==="k"?1000:100000:1)};
}
// Match country names absent from onboarding choices too. Never treat a
// lower-case pronoun such as "us" as an explicit destination.
const countryNames=new Map(Object.values(iso.getNames('en')).map(name=>[name.toLowerCase(),name]));
const topics = [
  ['Computer Science','computer science','computing','software','data science'],
  ['Data Science','data science','data analytics'],
  ['Software Engineering','software engineering','software development'],
  ['Mechanical Engineering','mechanical engineering'],
  ['Civil Engineering','civil engineering'],
  ['Electrical Engineering','electrical engineering'],
  ['Business Administration','business administration','mba'],
  ['Artificial Intelligence','artificial intelligence','machine learning'],
  ['Nursing','nursing'],['Finance','finance'],['Psychology','psychology'],
  ['Marketing','marketing'],['Architecture','architecture'],['Cybersecurity','cybersecurity','cyber security']
];
const levels=[
  ['Masters',/\b(?:masters?|ms|msc|mtech|mba|m\.s|m\.sc)\b/i,['masters','master','ms','msc','postgraduate','pg','mba']],
  ['Bachelors',/\b(?:bachelors?|bs|bsc|btech|undergraduate)\b/i,['bachelors','bachelor','undergraduate','bs','bsc','ug']],
  ['PhD',/\b(?:phd|doctorate)\b/i,['phd','doctorate']],
  ['Diploma',/\bdiploma\b/i,['diploma']]
];
export function advisorCriteria(text,p,named=[]){
  const any=/\b(any country|anywhere|all countries|worldwide|koi bhi country|ye country aina)\b/i.test(text);
  const requested=new Set(named);
  const words=text.toLowerCase().match(/[a-z]+/g)||[];
  for(let i=0;i<words.length;i++){
    for(let n=Math.min(5,words.length-i);n>0;n--){
      const found=countryNames.get(words.slice(i,i+n).join(' '));
      if(!found)continue;
      requested.add(found==='United States of America'||found==='United States'?'USA':found==='United Kingdom'?'UK':found);
      i+=n-1;break;
    }
  }
  const countries=any?['']:requested.size?[...requested]:Array.isArray(p.interested_countries)?p.interested_countries:[];
  const level=levels.find(([,pattern])=>pattern.test(text));
  const degree=level?.[0] || String(p.target_degree||'').trim();
  const aliases=level?.[2] || levels.find(([name])=>name.toLowerCase()===degree.toLowerCase())?.[2] || [degree.toLowerCase()];
  const phrase=text.replace(/కంప్యూటర్ సైన్స్/g,'Computer Science').replace(/డేటా సైన్స్/g,'Data Science').replace(/\bCS\b/ig,'Computer Science').replace(/\bCSE\b/ig,'Computer Science');
  const explicit=topics.find(([name])=>phrase.toLowerCase().includes(name.toLowerCase()));
  const fallback=phrase.match(/\b(?:masters?|ms|msc|bachelors?|phd|programs?|courses?)\s+(?:in|for)\s+([a-z][a-z &-]{1,60}?)(?=\s+(?:in|at|from|for|universities|colleges)\b|[?.!,]|$)/i)?.[1]?.trim();
  const candidate=explicit?.[0] || (fallback&&!named.some(n=>n.toLowerCase()===fallback.toLowerCase()) ? fallback : null)
    || (/\bcomputing\b/i.test(text)?'Computing':p.course_preferences);
  const subject=String(candidate||'').trim().replace(/^other: */i,'');
  const topic=topics.find(([name])=>name.toLowerCase()===subject.toLowerCase());
  const terms=topic?topic.slice(1):[subject.toLowerCase()];
  // "Not sure" is an answer, but never a country, a degree or a subject to search for.
  const known=value=>/^(not sure|not decided|undecided|unknown|need guidance)$/i.test(String(value||'').trim())?'':value;
  return {countries:any?countries:countries.filter(known),degree:known(degree),aliases,subject:known(subject),terms,any};
}

export async function catalogueAnswer(p, reads, text='',named=[]) {
  const {countries,degree,aliases,subject,terms,any}=advisorCriteria(text,p,named);
  const budget=money(p.study_budget);
  const matches=new Map();
  if(degree && subject){
    for(const country of new Set(countries.filter(c=>typeof c==='string' && (any||c.trim())))){
      const {rows}=await reads.searchUniversityPrograms({country,degree,q:subject,limit:100,advisor:{terms,aliases}});
      for(const r of rows){
        if(!r.university_name || !r.program_name || String(r.is_active)==='false' ||
          (!any && String(r.country).toLowerCase()!==country.toLowerCase()) ||
          !aliases.includes(String(r.degree||r.level||'').toLowerCase())) continue;
        const index=terms.findIndex(term=>[r.program_name,r.course,r.specialization].some(s=>String(s||'').toLowerCase().includes(term)));
        if(index<0)continue;
        const price=money(r.fee_amount ? String(r.fee_currency||"")+" "+r.fee_amount : r.fee_text||r.fee);
        const comparable=budget?.unit && price?.unit===budget.unit;
        if(comparable && price.amount>budget.amount)continue;
        const label=r.university_name+" — "+r.program_name+" ("+r.country+")";
        const rank=index*2+(comparable?0:1);
        if(!matches.has(label)||matches.get(label).rank>rank)matches.set(label,{label,id:r.id,rank});
      }
    }
  }
  const list=[...matches.values()].sort((a,b)=>a.rank-b.rank).slice(0,5);
  const intro=degree&&subject?('Based on '+degree+' in '+subject+(budget?', budget '+p.study_budget:'')).replace(/\s+/g,' ').slice(0,140):'';
  const missing=[!any&&!countries.length&&'a country',!degree&&'a degree',!subject&&'a subject'].filter(Boolean);
  if(!list.length && missing.length){
    const wanted=missing.length>1?missing.slice(0,-1).join(', ')+' and '+missing.at(-1):missing[0];
    return {reply:"To find courses I need "+wanted+". Write them here, for example: Masters in Computer Science in Canada. Still deciding? Your counselor will help you choose.",sources:[],source:null};
  }
  const body=list.length ? list.map((r,i)=>(i+1)+". "+r.label).join("\n") : "I couldn't verify matching programs. Check your saved destinations, intended degree and subject.";
  return {reply:[intro,body,"Your counselor will confirm availability, eligibility and fees. Budget fit is unverified where currencies or amounts are missing or differ."].filter(Boolean).join("\n\n"),
    sources:list.map(r=>r.id),source:list.length?"catalogue":null};
}
export async function personalAnswer(text,p,pool,university,named=[]) {
  if (university) return catalogueAnswer(p,catalogReads(pool),text,named);
  if (/\b(my (profile|grades?|marks?|score|details|budget|subject|degree|intake|countries|preferences|qualification|12th)|what (do you know|have you saved) about me)\b/i.test(text))
    return {reply:savedDetails(p)||"No study details are saved yet.",sources:[]};
}

// Country and degree alone are not a search intent for process questions.
export function faqIntent(text) {
  return /\b(documents?|paperwork|checklists?|transcripts?|how (?:do|can|should) (?:i|we) apply|application process|process|procedure|steps to apply|how to apply)\b/i.test(text);
}
