type Listed={name?:string|null;city?:string|null;country?:string|null};
const plain=(value?:string|null)=>(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/** The catalogue has universities with no city, so every field may be missing. */
export function filterUniversities<T extends Listed>(rows:T[],search:string,country:string):T[]{
  const words=plain(search).split(/\s+/).filter(Boolean);
  return rows.filter(row=>{
    if(country!=='all' && row.country!==country)return false;
    const text=plain([row.name,row.city,row.country].filter(Boolean).join(' '));
    return words.every(word=>text.includes(word));
  });
}

/** Some imported rows repeat a university with quote marks around its fields. Show each university once. */
export function tidyUniversities<T extends Listed>(rows:T[]):T[]{
  const bare=(value?:string|null)=>(value||'').trim().replace(/^(['"])(.*)\1$/,'$2').trim();
  const seen=new Set<string>();
  return rows.map(row=>({...row,name:bare(row.name),city:bare(row.city)}))
    .filter(row=>{
      const key=plain(row.name)+'|'+row.country;
      if(!row.name || seen.has(key))return false;
      seen.add(key);
      return true;
    })
    .sort((a,b)=>a.name.localeCompare(b.name));
}
