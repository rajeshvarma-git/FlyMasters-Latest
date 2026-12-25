const india=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'});
export function indiaDate(now=new Date()){
  const parts=Object.fromEntries(india.formatToParts(now).map(({type,value})=>[type,value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
function calendarDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10)===value;
}
export function validDueDate(value,today=indiaDate()){
  return calendarDate(value) && value>=today;
}
export function dueLabel(value,today=indiaDate()){
  if(!calendarDate(value))return '';
  const days=(Date.parse(today)-Date.parse(value))/86400000;
  if(days>0)return days+' day'+(days===1?'':'s')+' late';
  const date=new Date(value);
  return 'Due '+date.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).replace(',','');
}

export function replyLabel(value,today=indiaDate()){
  return dueLabel(value,today).replace(/^Due /,'Reply by ');
}
