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

export function courseFacts(course){
  const starts=Array.isArray(course.intakes)?course.intakes.map(tidy).filter(Boolean):[];
  const ielts=tidy(course.ielts);
  return [
    {label:'Fee a year',value:tidy(course.fee_text).replace(/^([A-Z]{3})\s*(\d{4,})(?=\D|$)/,(_,money,amount)=>money+' '+Number(amount).toLocaleString('en'))},
    {label:'Duration',value:tidy(course.duration)},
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
