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
export async function catalogueAnswer(p, reads) {
  const countries=Array.isArray(p.interested_countries)?p.interested_countries:[];
  const subject=String(p.course_preferences||"").trim();
  const degree=String(p.target_degree||"").trim();
  const budget=money(p.study_budget);
  const matches=new Map();
  if (degree && subject && !/^(not sure|undecided)$/i.test(subject)) {
    for (const country of new Set(countries.filter(c=>typeof c==="string" && c.trim()))) {
      const {rows}=await reads.searchUniversityPrograms({country,degree,q:subject,limit:100});
      for (const r of rows) {
        if (!r.university_name || !r.program_name || String(r.is_active)==="false" ||
            ![r.program_name,r.course,r.specialization].some(s=>String(s||"").toLowerCase().includes(subject.toLowerCase()))) continue;
        const price=money(r.fee_amount ? String(r.fee_currency||"")+" "+r.fee_amount : r.fee_text||r.fee);
        const comparable=budget?.unit && price?.unit===budget.unit;
        if (comparable && price.amount>budget.amount) continue;
        const label=r.university_name+" — "+r.program_name+" ("+r.country+")";
        if (!matches.has(label) || comparable) matches.set(label,{label,id:r.id,rank:comparable?0:1});
      }
    }
  }
  const list=[...matches.values()].sort((a,b)=>a.rank-b.rank).slice(0,5);
  const intro=savedDetails(p);
  const body=list.length ? list.map((r,i)=>(i+1)+". "+r.label).join("\n") : "I couldn't verify matching programs. Check your saved destinations, intended degree and subject.";
  return {reply:[intro,body,"Your counselor will confirm availability, eligibility and fees. Budget fit is unverified where currencies or amounts are missing or differ."].filter(Boolean).join("\n\n"),
    sources:list.map(r=>r.id),source:list.length?"catalogue":null};
}
export async function personalAnswer(text,p,pool,university) {
  if (university) return catalogueAnswer(p,catalogReads(pool));
  if (/\b(my (profile|grades?|marks?|score|details|budget|subject|degree|intake|countries|preferences|qualification|12th)|what (do you know|have you saved) about me)\b/i.test(text))
    return {reply:savedDetails(p)||"No study details are saved yet.",sources:[]};
}
