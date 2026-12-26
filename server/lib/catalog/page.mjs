import { schoolMatch } from '../../../src/shared/schoolSearch.mjs';
import { searchTerms, levelFilter, feeLabel } from './searchTerms.mjs';
const aliases={uk:'UK',britain:'UK','united kingdom':'UK',usa:'USA',us:'USA','united states':'USA','united states of america':'USA'};
const canonical=value=>aliases[value.trim().toLowerCase()]||value.trim();
// Only public school pages are shared. Student favourites always use a separate query.
const pages=new WeakMap();
function publicPage(pool,key,read){
  let entries=pages.get(pool);
  if(!entries){entries=new Map();pages.set(pool,entries);}
  const current=entries.get(key);
  if(current && current.until>Date.now()) return current.result;
  if(entries.size>=64) entries.delete(entries.keys().next().value);
  const entry={until:Infinity,result:read()};
  entries.set(key,entry);
  entry.result.then(()=>{entry.until=Date.now()+4000;},()=>{if(entries.get(key)===entry)entries.delete(key);});
  return entry.result;
}

async function directory(pool, selected, query, offset) {
  const {words,level} = searchTerms(query);
  const bounded = !query && !selected.length;
  const source = `FROM catalog_records WHERE table_name='universities' AND coalesce(data->>'is_active','true')='true'`;
  const {rows} = await pool.query(`SELECT id,data ${source} ORDER BY lower(data->>'name'),id
    ${bounded ? 'LIMIT 26 OFFSET $1' : ''}`,bounded ? [offset] : []);
  const start = bounded ? 0 : offset;
  const countries = new Set();
  if (bounded && !offset) {
    const options = await pool.query(`SELECT DISTINCT data->>'country' AS country ${source}`);
    for (const row of options.rows) if (row.country) countries.add(canonical(row.country));
  }
  const schools = new Map();
  const needsCourse = [];
  for (const {id,data} of rows) {
    const country = canonical(data.country || '');
    if (country) countries.add(country);
    if (selected.length && !selected.includes(country.toLowerCase())) continue;
    const {left,score} = schoolMatch(data.name,[data.city,data.country,country].join(' '),query,words);
    schools.set(id,{...data,id,score});
    if (level || left.length) needsCourse.push({id,terms:left.map(w=>'%'+w+'%')});
  }
  // Group all remaining words on one course. A match cannot combine two unrelated courses.
  if (needsCourse.length) {
    const hits = await pool.query(`WITH wanted AS MATERIALIZED (
        SELECT k.original, w.id,w.terms FROM jsonb_to_recordset($1) AS w(id text,terms text[])
        JOIN catalog_school_keys k ON k.public_id=w.id
      )
      SELECT w.id,min(p.name) AS name FROM wanted w JOIN catalog_programs p ON p.university_id=w.original
      WHERE p.active AND CASE
        WHEN lower(concat_ws(' ',p.name,p.course,p.specialization)) LIKE ALL(w.terms)
        THEN ${level ? levelFilter('p.level',level) : 'true'}
        ELSE false END
      GROUP BY w.id`,[JSON.stringify(needsCourse)]);
    for (const hit of hits.rows) schools.get(hit.id).matched_program=hit.name;
    for (const {id} of needsCourse) if (!schools.get(id).matched_program) schools.delete(id);
  }
  const ranked = [...schools.values()].sort((a,b)=>b.score-a.score);
  const page = ranked.slice(start,start+25).map(({score,...school})=>school);
  if (page.length) {
    const fees = await pool.query(`SELECT DISTINCT ON (k.public_id) k.public_id,p.name,p.fee_text,p.fee_currency,p.fee_amount
      FROM catalog_school_keys k JOIN catalog_programs p ON p.university_id=k.original
      WHERE k.public_id=ANY($1::text[]) AND p.active AND (nullif(trim(p.fee_text),'') IS NOT NULL OR p.fee_amount>0)
      ORDER BY k.public_id,(p.name=($2::jsonb->>k.public_id)) DESC NULLS LAST,p.name,p.id`,
      [page.map(r=>r.id),Object.fromEntries(page.map(r=>[r.id,r.matched_program]))]);
    for (const fee of fees.rows) {
      const school=page.find(r=>r.id===fee.public_id);
      if (school.matched_program && school.matched_program!==fee.name) continue;
      school.description=[fee.name+': '+feeLabel(fee),school.description].filter(Boolean).join(' · ');
    }
  }
  return {rows:page,more:ranked.length>start+25,countries:offset?undefined:[...countries].sort()};
}

export async function universityPage(pool,userId,countries,q,offset){
  const selected=countries.map(canonical).filter(Boolean).map(s=>s.toLowerCase());
  const query=q.trim().slice(0,160);
  const source="FROM catalog_records WHERE table_name='universities' AND coalesce(data->>'is_active','true')='true'";
  const [page,saved]=await Promise.all([
    publicPage(pool,JSON.stringify([selected,query,offset]),()=>directory(pool,selected,query,offset)),
    offset?null:pool.query("SELECT data->>'university_id' AS id FROM app_records WHERE table_name='user_favorites' AND data->>'user_id'=$1",[userId])
      .then(({rows})=>rows.length ? pool.query(`SELECT id,data->>'name' AS name ${source} AND id=ANY($1::text[])`,[rows.map(r=>r.id)]) : {rows:[]})
  ]);
  return {...page,saved:saved&&Object.fromEntries(saved.rows.map(r=>[r.id,r.name]))};
}
