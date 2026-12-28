// Words for one course. A fact the catalogue does not hold is left out, never guessed.
const tidy=value=>String(value??'').replace(/^[\s"'‘’“”]+|[\s"'‘’“”]+$/g,'').trim();
export const levelName=value=>{const text=tidy(value);return /^[a-z]/.test(text)?text[0].toUpperCase()+text.slice(1):text;};

/** The catalogue's own name for the level the student wants, or nothing when it has none. */
export function levelFor(degree,levels){
  const word={Bachelors:/^(bachelor|undergrad|ug\b)/i,Masters:/^(master|postgrad|pg\b)/i,PhD:/^(ph\.?d|doctor)/i,Diploma:/^diploma/i,Certificate:/^certificate/i}[degree];
  return (word&&levels.find(level=>word.test(tidy(level))))||'';
}
/** "Computer Science, Data Science" searches for the first one. Two subjects at once would find almost nothing. */
export const firstSubject=value=>tidy(String(value||'').split(/[,/;|\n]|\bor\b|\band\/or\b/i)[0]).replace(/^other:\s*/i,'').replace(/^(not sure|not decided|any)$/i,'').slice(0,80);

const months={jan:'January',feb:'February',mar:'March',apr:'April',may:'May',jun:'June',jul:'July',aug:'August',sep:'September',sept:'September',oct:'October',nov:'November',dec:'December'};
/** The fee as published, easier to read. It is called yearly only when the source says so: some are per semester. */
export function feeFact(text){
  const raw=tidy(text);
  if(!/\d/.test(raw))return null;
  const period=raw.match(/\(?\bper (semester|term|month|trimester|credit|course)\b\)?/i);
  const yearly=/annual|per year|a year|p\.?a\.?\b/i.test(raw);
  const amount=raw.replace(/\([^)]*\)/g,'').replace(/\bper \w+/i,'').replace(/\.00\b/g,'').replace(/([^\d\s])\s+(?=\d)/g,(all,mark)=>/[A-Za-z]/.test(mark)?all:mark)
    .replace(/\d{4,}/g,digits=>Number(digits).toLocaleString('en')).replace(/\s+/g,' ').trim();
  return {label:yearly&&!period?'Fee a year':'Fee',value:amount+(period?' per '+period[1].toLowerCase():'')};
}
const lengthOf=value=>tidy(value).replace(/^1 (year|month|week)s\b/i,'1 $1').replace(/\b(Years?|Months?|Weeks?|Semesters?)\b/g,word=>word.toLowerCase());

export function courseFacts(course){
  const starts=Array.isArray(course.intakes)?course.intakes.flatMap(value=>String(value).split('/')).map(tidy).filter(Boolean).map(name=>months[name.toLowerCase()]||name):[];
  const ielts=tidy(course.ielts);
  return [
    feeFact(course.fee_text)||{value:''},
    {label:'Duration',value:lengthOf(course.duration)},
    {label:'Starts',value:starts.join(', ')},
    {label:'English test',value:ielts&&(/[a-z]/i.test(ielts)?ielts:'IELTS '+ielts)},
  ].filter(fact=>fact.value);
}

/** Compares IELTS with IELTS only. Other tests use other scales, so nothing is said about them. `answer` is what the student wrote in the first questions. */
export function meetsEnglish(required,tests,answer=''){
  const need=Number(tidy(required).match(/\d(?:\.\d)?/)?.[0]);
  const mine=Number((Array.isArray(tests)?tests:[]).find(test=>/^ielts/i.test(test.type||''))?.score || String(answer||'').match(/\bielts\D{0,12}(\d(?:\.\d)?)(?!\d)/i)?.[1]);
  if(!(need>0&&need<=9&&mine>0&&mine<=9))return null;
  return mine>=need?{meets:true,text:'Your IELTS '+mine+' meets the requirement'}:{meets:false,text:'This course asks for IELTS '+need+'. Yours is '+mine+'.'};
}

const popular=['USA','UK','Canada','Australia'];
const countryKey=name=>({'united states':'USA','united states of america':'USA','us':'USA','united kingdom':'UK','great britain':'UK'})[tidy(name).toLowerCase()]||tidy(name);
const first=(list,rank)=>list.map((item,at)=>({item,at,rank:rank(item)})).sort((a,b)=>a.rank-b.rank||a.at-b.at).map(row=>row.item);
/** USA, UK, Canada and Australia first, because most students look for them. The others keep their order. */
export const popularFirst=(list,name=item=>item)=>first(list,item=>{const at=popular.indexOf(countryKey(name(item)));return at<0?popular.length:at;});
/** Masters first. The other levels keep their order. */
export const mastersFirst=list=>first(list,item=>/^(master|postgrad)/i.test(tidy(item))?0:1);
