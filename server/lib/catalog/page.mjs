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
export async function universityPage(pool,userId,countries,q,offset){
  const selected=countries.map(canonical).filter(Boolean);
  const query=q.trim().slice(0,160);
  const source="FROM catalog_records WHERE table_name='universities' AND coalesce(data->>'is_active','true')='true'";
  const country="coalesce($1::jsonb->>lower(trim(data->>'country')),data->>'country')";
  const [[page,options],saved]=await Promise.all([
    publicPage(pool,JSON.stringify([selected,query,offset]),()=>Promise.all([
    pool.query(`${query ? `WITH matches AS (
      SELECT k.public_id, min(p.name) AS matched_program
      FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
      WHERE p.active AND strpos(lower(concat_ws(' ',p.name,p.course,p.specialization)),$3)>0
      GROUP BY k.public_id
    )` : ''}
      SELECT id,data${query ? ',m.matched_program' : ''}
      FROM catalog_records ${query ? 'LEFT JOIN matches m ON m.public_id=id' : ''}
      WHERE table_name='universities' AND coalesce(data->>'is_active','true')='true'
      AND (cardinality($2::text[])=0 OR lower(${country})=ANY($2))
      AND ($3='' OR strpos(lower(concat_ws(' ',data->>'name',data->>'country',data->>'city')),$3)>0 OR lower(${country})=$4
        ${query ? 'OR m.public_id IS NOT NULL' : ''})
      ORDER BY lower(data->>'name'),id LIMIT 26 OFFSET $5`,
      [aliases,selected.map(c=>c.toLowerCase()),query.toLowerCase(),canonical(query).toLowerCase(),offset]),
    offset?null:pool.query(`SELECT DISTINCT ${country} AS country ${source}`,[aliases])])),
    offset?null:pool.query("SELECT data->>'university_id' AS id FROM app_records WHERE table_name='user_favorites' AND data->>'user_id'=$1",[userId])
      .then(({rows})=>rows.length ? pool.query(`SELECT id,data->>'name' AS name ${source} AND id=ANY($1::text[])`,[rows.map(r=>r.id)]) : {rows:[]})
  ]);
  return {rows:page.rows.slice(0,25).map(({id,data,matched_program})=>({...data,id,...(matched_program ? {matched_program} : {})})),more:page.rows.length>25,
    countries:options?.rows.map(r=>r.country).filter(Boolean).sort(),
    saved:saved&&Object.fromEntries(saved.rows.map(r=>[r.id,r.name]))};
}
