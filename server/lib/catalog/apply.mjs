import {lock,transaction,reject} from "./pipeline.mjs";
import {universityKey} from "./parser.mjs";

const specs={
  universities:{key:["id"],cols:"country_code country name normalized slug city website type active priority import_id updated_at"},
  programs:{key:["id"],cols:"university_id name normalized level course specialization duration language fee_amount fee_currency fee_text application_fee deadline_text intakes intake_year eligibility ielts ielts_min_band toefl toefl_min_band pte pte_min_band det english_waiver scholarship scholarship_detail backlog_range remarks application_mode description career active source_file source_sheet source_row import_id priority fingerprint extra updated_at"},
  rankings:{key:["university_id","source","year"],cols:"rank_world rank_national raw_text import_id priority active"}
};
function upsert(kind,query){
  const {key,cols}=specs[kind];
  return "INSERT INTO catalog_"+kind+" ("+[...key,...cols.split(" ")].join(",")+") "+query+
    " ON CONFLICT ("+key.join(",")+") DO UPDATE SET "+cols.split(" ").map(c=>c+"=excluded."+c).join(",");
}
const rankKey="jsonb_build_array(university_id,source,year)::text";
async function snapshot(db,kind,where,params){
  const key=kind==="rankings"?rankKey:"id";
  await db.query("INSERT INTO catalog_changes SELECT $1,'"+kind+"',"+key+",to_jsonb(t) FROM catalog_"+kind+" t WHERE "+where,params);
}
export async function apply(pool,id,approval){
  return transaction(pool,async db=>{
    const {job,revision}=await lock(db,id,["preview"]);
    if(job.revision!==revision || !approval?.approve || approval.approve!==true ||
        JSON.stringify(approval.retire||[])!==JSON.stringify(job.options.retire)) reject("Review the latest preview and confirm the exact retirement selection.");
    if(job.counts.total===(job.counts.statuses.rejected||0))reject("No usable rows. Skip the file or correct the mapping.");
    const priority=job.priority;
    await db.query(`CREATE TEMP TABLE winners ON COMMIT DROP AS
      SELECT s.program_id AS pid,s.mapped AS m,s.mapped->>'university_id' AS uid,s.file,s.sheet,s.row_no,s.fingerprint
      FROM catalog_source_rows s LEFT JOIN catalog_programs p ON p.id=s.program_id
      WHERE s.import_id=$1 AND (s.status IN ('new','updated') OR
        (s.status='unchanged' AND (p.id IS NULL OR p.priority<$2) AND NOT ('duplicate in file'=ANY(s.reasons))))`,[id,priority]);
    await db.query("CREATE UNIQUE INDEX ON winners(pid)");
    await db.query("ANALYZE winners");
    await db.query(`CREATE TEMP TABLE schools ON COMMIT DROP AS
      SELECT DISTINCT ON (uid) uid,m FROM winners ORDER BY uid,sheet,row_no`);
    await snapshot(db,"universities","id IN (SELECT uid FROM schools) AND priority<=$2",[id,priority]);
    await db.query(upsert("universities",`SELECT uid,m->>'country_code',m->>'country',fm_display(m->>'university'),m->>'university_key',
      regexp_replace(m->>'university_key','[^a-z0-9]+','-','g')||'-'||right(uid,8),fm_display(m->>'city',true),m->>'website',m->>'type',true,$2,$1,now()
      FROM schools WHERE NOT EXISTS (SELECT 1 FROM catalog_universities u WHERE u.id=uid AND u.normalized<>m->>'university_key')`)+` WHERE catalog_universities.priority<=excluded.priority AND catalog_universities.normalized=excluded.normalized`,[id,priority]);
    await snapshot(db,"programs","id IN (SELECT pid FROM winners)",[id]);
    const attrs=specs.programs.cols.split(" ").slice(1,-9);
    const columns=attrs.map(c=>c==="name"?"fm_display(m->>'name')":c==="intakes"?"ARRAY(SELECT jsonb_array_elements_text(m->'intakes'))":
      c==="fee_amount"?"(m->>'fee_amount')::numeric":"m->>'"+c+"'").join(",");
    await db.query(upsert("programs","SELECT pid,uid,"+columns+",true,file,sheet,row_no,$1,$2,fingerprint,m - ARRAY['rankings','university','city','website'],now() FROM winners"),[id,priority]);
    await db.query(`CREATE TEMP TABLE ranks ON COMMIT DROP AS SELECT DISTINCT ON (uid,r->>'source',r->>'year')
       uid,r FROM winners CROSS JOIN LATERAL jsonb_array_elements(m->'rankings') r ORDER BY uid,r->>'source',r->>'year',sheet,row_no`);
    await snapshot(db,"rankings","priority<=$2 AND (university_id,source,year) IN (SELECT uid,r->>'source',(r->>'year')::int FROM ranks)",[id,priority]);
    await db.query(upsert("rankings",`SELECT uid,r->>'source',(r->>'year')::int,(r->>'rank_world')::int,(r->>'rank_national')::int,r->>'raw_text',$1,$2,true FROM ranks`)+
      " WHERE catalog_rankings.priority<=excluded.priority",[id,priority]);
    if(job.options.retire.length){
      const where=`active AND university_id IN (SELECT id FROM catalog_universities WHERE country_code=ANY($2))
       AND priority<=$3 AND NOT EXISTS (SELECT 1 FROM catalog_source_rows s WHERE s.import_id=$1 AND s.program_id=t.id)`;
      const args=[id,job.options.retire,priority];
      await snapshot(db,"programs",where,args);
      await db.query("UPDATE catalog_programs t SET active=false,import_id=$1,updated_at=now() WHERE "+where,args);
    }
    await db.query(`INSERT INTO catalog_legacy_ids(old_id,current_id,import_id)
      SELECT old_id,min(current_id),$1 FROM (
        SELECT m#>>'{legacy,universityId}' old_id,uid current_id FROM winners
        UNION ALL SELECT m#>>'{legacy,programId}',pid FROM winners
        WHERE NOT EXISTS (SELECT 1 FROM app_records l WHERE l.table_name='university_programs'
          AND l.id=m#>>'{legacy,programId}' AND lower(trim(coalesce(l.data->>'degree','')))<>m->>'level')
      ) refs WHERE old_id IS NOT NULL GROUP BY old_id HAVING count(DISTINCT current_id)=1
      ON CONFLICT(old_id) DO NOTHING`,[id]);
    await db.query("UPDATE catalog_settings SET revision=revision+1");
    await db.query("UPDATE catalog_imports SET status='applied',applied_at=clock_timestamp() WHERE id=$1",[id]);
    return job.counts;
  });
}
export async function rollback(pool,id){
  return transaction(pool,async db=>{
    const {job}=await lock(db,id,["applied"]);
    if(job.purged_at) reject("Raw file purged. Undo is disabled.");
    // Undo newest first. A prior snapshot must never replace a later edit.
    if((await db.query("SELECT 1 FROM catalog_imports WHERE status='applied' AND applied_at>(SELECT applied_at FROM catalog_imports WHERE id=$1) LIMIT 1",[id])).rowCount)
      reject("Undo newer imports first to preserve later changes.");
    for(const kind of ["programs","rankings","universities"]){
      await db.query("UPDATE catalog_"+kind+" SET active=false WHERE import_id=$1",[id]);
      const {key,cols}=specs[kind];
      await db.query(upsert(kind,"SELECT "+[...key,...cols.split(" ")].map(c=>"x."+c).join(",")+
        " FROM catalog_changes c CROSS JOIN LATERAL jsonb_populate_record(null::catalog_"+kind+", c.prior) x WHERE c.import_id=$1 AND c.kind=$2"),[id,kind]);
    }
    await db.query("UPDATE catalog_imports SET status='rolled_back',rolled_back_at=clock_timestamp() WHERE id=$1",[id]);
    await db.query("UPDATE catalog_settings SET revision=revision+1");
  });
}

export async function alias(pool,target,name){
  return transaction(pool,async db=>{
    await db.query("SELECT revision FROM catalog_settings FOR UPDATE");
    const dest=(await db.query("SELECT * FROM catalog_universities WHERE id=$1 AND active",[target])).rows[0];
    const key=universityKey(name);
    if(!dest || !key || key===dest.normalized) reject("Choose a different university name in the same country.");
    const old=(await db.query("SELECT id FROM catalog_universities WHERE normalized=$1 AND country_code=$2 AND active",[key,dest.country_code])).rows[0];
    if((await db.query(`SELECT 1 FROM catalog_university_aliases
        WHERE (country_code=$1 AND normalized=$2) OR university_id=$3 LIMIT 1`,[dest.country_code,dest.normalized,old?.id])).rowCount)
      reject("Merge into a primary university only. Resolve existing aliases first.");
    if(old){
      if((await db.query(`SELECT 1 FROM catalog_programs a JOIN catalog_programs b USING(normalized,level)
          WHERE a.university_id=$1 AND b.university_id=$2 AND a.active AND b.active LIMIT 1`,[target,old.id])).rowCount)
        reject("Overlapping programs need review before merging.");
    }
    await db.query(`INSERT INTO catalog_university_aliases VALUES($1,$2,$3,$4)
        ON CONFLICT(country_code,normalized) DO UPDATE SET university_id=excluded.university_id,name=excluded.name`,[dest.country_code,key,name,target]);
    await db.query("UPDATE catalog_settings SET revision=revision+1");
  });
}
