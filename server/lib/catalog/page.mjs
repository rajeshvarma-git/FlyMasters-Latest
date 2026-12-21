const aliases={uk:'UK',britain:'UK','united kingdom':'UK',usa:'USA',us:'USA','united states':'USA','united states of america':'USA'};
const canonical=value=>aliases[value.trim().toLowerCase()]||value.trim();
export async function universityPage(pool,userId,countries,q,offset){
  const selected=countries.map(canonical).filter(Boolean);
  const query=q.trim().slice(0,160);
  const source="FROM catalog_records WHERE table_name='universities' AND coalesce(data->>'is_active','true')='true'";
  const country="coalesce($1::jsonb->>lower(trim(data->>'country')),data->>'country')";
  const [page,options,saved]=await Promise.all([
    pool.query(`SELECT id,data ${source}
      AND (cardinality($2::text[])=0 OR lower(${country})=ANY($2))
      AND ($3='' OR strpos(lower(concat_ws(' ',data->>'name',data->>'country',data->>'city')),$3)>0 OR lower(${country})=$4)
      ORDER BY lower(data->>'name'),id LIMIT 26 OFFSET $5`,
      [aliases,selected.map(c=>c.toLowerCase()),query.toLowerCase(),canonical(query).toLowerCase(),offset]),
    offset?null:pool.query(`SELECT DISTINCT ${country} AS country ${source}`,[aliases]),
    offset?null:pool.query(`SELECT id,data->>'name' AS name ${source} AND id IN
      (SELECT data->>'university_id' FROM app_records WHERE table_name='user_favorites' AND data->>'user_id'=$1)`,[userId])
  ]);
  return {rows:page.rows.slice(0,25).map(({id,data})=>({...data,id})),more:page.rows.length>25,
    countries:options?.rows.map(r=>r.country).filter(Boolean).sort(),
    saved:saved&&Object.fromEntries(saved.rows.map(r=>[r.id,r.name]))};
}
