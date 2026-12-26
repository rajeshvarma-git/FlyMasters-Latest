import {indiaDate,validDueDate} from "./documentDue.mjs";
export {indiaDate as indiaToday};

// Use the same English country names on Node and in the browser, plus common abbreviations.
const regions = new Intl.DisplayNames(['en'], {type:'region',fallback:'none'});
const countries = new Set(['uk','usa','uae','united states of america','south korea','not sure']);
for (let i=0;i<676;i++) {
  const code=String.fromCharCode(65+Math.floor(i/26),65+i%26);
  const name=regions.of(code);
  if (name && !['ZZ','EU','UN','XA','XB'].includes(code)) {
    countries.add(name.toLowerCase());
    countries.add(code.toLowerCase());
  }
}

export function destinationsFor(lead) {
  const prefs=lead?.preferences || {};
  for(const raw of [lead?.preferred_countries,lead?.preferred_country,lead?.interested_countries,
    prefs.interested_countries,lead?.study_country_answer,prefs.study_country_answer]){
    const list=(Array.isArray(raw)?raw:[raw]).filter(x=>typeof x==='string')
      .flatMap(x=>x.split(',')).map(x=>x.trim()).filter(Boolean);
    if(list.length)return list;
  }
  return [];
}

export function leadError(body,creating=false,savedDate=null) {
  if ((creating || 'firstName' in body || 'first_name' in body) &&
      !String(body.first_name ?? body.firstName ?? '').trim()) return 'Enter a first name.';
  if ((creating || 'phone' in body) && !/^\+?\d{7,15}$/.test(String(body.phone ?? '').replace(/[ ()-]/g,'')))
    return 'Enter a valid phone number with 7 to 15 digits.';
  const raw=body.preferred_countries ?? body.countries;
  if (raw!=null && (typeof raw!=='string' && !Array.isArray(raw) ||
      (Array.isArray(raw)?raw:raw.split(',')).some(x=>typeof x!=='string'||(x.trim()&&!countries.has(x.trim().toLowerCase())))))
    return 'Enter valid destination countries separated by commas.';
  const date=body.next_follow_up_date;
  if (date!=null && date!=='' && !validDueDate(date,!creating && date===String(savedDate||'').slice(0,10) ? date : indiaDate()))
    return 'Choose a valid follow-up date today or later.';
  return '';
}
