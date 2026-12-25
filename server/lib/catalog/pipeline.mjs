import {UserFacingError} from "../UserFacingError.mjs";
import {createHash} from "node:crypto";
import {Readable} from "node:stream";
import {parseFile,mapRow,fields,countryCode,suggestCountry} from "./parser.mjs";

export const reject = message => { throw Object.assign(new UserFacingError(message),{status:409}); };
export async function transaction(pool,work){
  const db=await pool.connect();
  try {
    await db.query("BEGIN");
    const result=await work(db);
    await db.query("COMMIT");
    return result;
  }catch(e){await db.query("ROLLBACK");throw e;}
  finally{db.release();}
}
async function lock(db,id,states){
  const revision=(await db.query("SELECT revision FROM catalog_settings WHERE singleton FOR UPDATE")).rows[0].revision;
  const job=(await db.query("SELECT * FROM catalog_imports WHERE id=$1 FOR UPDATE",[id])).rows[0];
  if(!job || !states.includes(job.status)) reject("This import has changed. Refresh the list.");
  return {job,revision};
}
export async function upload(db,stream,{file,dataset,actor,country="",priority}){
  if(!/\.(csv|tsv|xlsx)$/i.test(file)) reject("Choose CSV, TSV or XLSX.");
  const rank=priority==null ? (/nexus/i.test(dataset)?30:/courses k/i.test(dataset)?20:10) : Number(priority);
  if(!Number.isSafeInteger(rank)||Math.abs(rank)>100000) reject("Invalid priority.");
  const {id}=(await db.query(`INSERT INTO catalog_imports(file_name,dataset,uploaded_by,priority,options)
    VALUES($1,$2,$3,$4,$5) RETURNING id`,[file,dataset,actor,rank,{country}])).rows[0];
  const hash=createHash("sha256");
  let size=0,part=0,chunk=[];
  async function flush(){
    await db.query("INSERT INTO catalog_files VALUES($1,$2,$3)",[id,part++,Buffer.concat(chunk)]);
    chunk=[];size=0;
  }
  for await(const data of stream){
    const buf=Buffer.from(data);
    hash.update(buf);size+=buf.length;chunk.push(buf);
    if(size>=1024*1024) await flush();
  }
  if(size) await flush();
  if(!part || stream.truncated) reject("Empty or incomplete upload.");
  await db.query("UPDATE catalog_imports SET sha256=$2,status='queued' WHERE id=$1",[id,hash.digest("hex")]);
  return id;
}
async function* parts(db,id){
  for(let offset=0;;offset+=4){
    const {rows}=await db.query("SELECT content FROM catalog_files WHERE import_id=$1 AND part>=$2 ORDER BY part LIMIT 4",[id,offset]);
    for(const row of rows) yield row.content;
    if(rows.length<4) break;
  }
}
export async function stage(pool,id){
  return transaction(pool,async db=>{
    const job=(await db.query("SELECT * FROM catalog_imports WHERE id=$1 AND status='queued' FOR UPDATE SKIP LOCKED",[id])).rows[0];
    if(!job) return;
    const saved=new Map((await db.query("SELECT * FROM catalog_templates")).rows.map(t=>[t.signature,t.mapping]));
    let batch=[];
    async function flush(){
      if(!batch.length)return;
      await db.query(`INSERT INTO catalog_source_rows(import_id,file,sheet,row_no,raw,status,reasons)
        SELECT $1,$2,sheet,row,raw,'pending',flags FROM jsonb_to_recordset($3) AS x(sheet text,row int,raw jsonb,flags text[])`,[id,job.file_name,JSON.stringify(batch)]);
      batch=[];
    }
    const sheets=await parseFile(Readable.from(parts(db,id)),job.file_name,async row=>{
      batch.push(row);if(batch.length>=1000) await flush();
    });
    await flush();
    for(const s of sheets) if(saved.has(s.signature)){s.mapping=saved.get(s.signature);s.template=true;}
    await db.query("UPDATE catalog_imports SET sheets=$2,options=$3,status='mapping' WHERE id=$1",[id,JSON.stringify(sheets),{...job.options,suggestion:suggestCountry(job.file_name)}]);
    return sheets;
  });
}
export async function confirm(pool,id,choices,{country,reuse={}}={}){
  return transaction(pool,async db=>{
    const {job}=await lock(db,id,["mapping","confirmed","preview"]);
    const mapping={};
    for(const s of job.sheets.filter(s=>s.signature)){
      const list=choices[s.signature];
      if(!Array.isArray(list)||list.length!==s.headers.length||list.some(x=>x!==""&&!fields.includes(x))||
        !list.includes("name")||!list.includes("university")||new Set(list.filter(Boolean)).size!==list.filter(Boolean).length)
        reject("Confirm distinct columns including university and program on "+s.sheet);
      mapping[s.signature]=list;
      await db.query(`INSERT INTO catalog_templates VALUES($1,$2) ON CONFLICT(signature) DO UPDATE SET mapping=excluded.mapping`,[s.signature,JSON.stringify(list)]);
    }
    const borrowed=Object.create(null);
    for(const s of job.sheets.filter(s=>s.status==="no header")){
      if(!Object.hasOwn(reuse,s.sheet)||!reuse[s.sheet])continue;
      const donor=job.sheets.find(d=>d.signature===reuse[s.sheet]&&d.headers.length===s.width);
      if(!donor)reject("Choose a header with the same number of columns.");
      borrowed[s.sheet]=donor.signature;
    }
    const selected=countryCode(country??job.options.country);
    if(Object.values(mapping).some(m=>!m.includes("country"))&&!selected)
      reject("Choose a country for sheets without a country column.");
    await db.query("UPDATE catalog_imports SET mapping=$2,options=$3,status='confirmed',counts='{}' WHERE id=$1",[id,mapping,{...job.options,country:selected,reuse:borrowed,retire:[]}]);
  });
}
export async function preview(pool,id,retire=[]){
  return transaction(pool,async db=>{
    const {job,revision}=await lock(db,id,["confirmed","preview"]);
    // Merged schools retain existing program IDs so a renamed source cannot duplicate a course.
    const redirected=new Map((await db.query(`SELECT k.canonical,p.normalized,p.level,p.id
      FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
      WHERE k.original<>k.canonical AND p.active`)).rows.map(p=>[JSON.stringify([p.canonical,p.normalized,p.level]),p.id]));
    const aliases=new Map((await db.query("SELECT * FROM catalog_university_aliases")).rows.map(a=>[a.country_code+"|"+a.normalized,a.university_id]));
    for(const sheet of job.sheets){
      const donor=job.sheets.find(d=>d.signature&&d.signature===job.options.reuse?.[sheet.sheet]);
      const meta={...sheet,headers:donor?.headers||sheet.headers,mapping:job.mapping[donor?.signature||sheet.signature]};
      if(meta.mapping&&!meta.mapping.includes("country")&&!countryCode(job.options.country))reject("Choose a country and confirm columns first.");
      let last=0;
      for(;;){
        const {rows}=await db.query(`SELECT row_no,raw,reasons FROM catalog_source_rows WHERE import_id=$1 AND sheet=$2 AND row_no>$3 ORDER BY row_no LIMIT 1000`,[id,sheet.sheet,last]);
        if(!rows.length) break;
        const batch=rows.map(r=>{
          const flags=r.reasons.filter(x=>/^(Excel date|unclosed quote)/.test(x));
          if(!meta.mapping)flags.push("no header detected");
          if(r.raw.slice(meta.headers.length).some(Boolean))flags.push("values beyond header");
          return {n:r.row_no,...mapRow(r.raw,meta,job,aliases,flags)};
        });
        for(const r of batch) if(r.mapped){
          const m=r.mapped;
          r.pid=redirected.get(JSON.stringify([m.university_id,m.normalized,m.level]))||r.pid;
        }
        await db.query(`UPDATE catalog_source_rows s SET mapped=b.mapped,country_code=coalesce(nullif(b.code,''),'??'),
          program_id=b.pid,status=coalesce(b.status,'pending'),fingerprint=b.fingerprint,reasons=b.reasons
          FROM jsonb_to_recordset($3) AS b(n int,mapped jsonb,code text,pid text,status text,fingerprint text,reasons text[])
          WHERE s.import_id=$1 AND s.sheet=$2 AND s.row_no=b.n`,[id,sheet.sheet,JSON.stringify(batch)]);
        last=rows.at(-1).row_no;
      }
    }
    await db.query(`WITH candidates AS (
      SELECT s.sheet,s.row_no,s.fingerprint, p.id, p.priority,p.active,p.fingerprint existing,
        l.id legacy_id, l.data->>'is_active' IS DISTINCT FROM 'false' AND
          jsonb_strip_nulls(jsonb_build_object('name',l.data->>'program_name','fee_text',l.data->>'fee',
            'course',l.data->>'course','specialization',l.data->>'specialization','duration',l.data->>'duration',
            'city',l.data->>'city','language',l.data->>'language','description',l.data->>'program_description',
            'eligibility',l.data->>'eligibility','career',l.data->>'career','deadline_text',l.data->>'deadline'))
          = (s.mapped - ARRAY['legacy','normalized','university_id','university_key','country_code','country','university',
            'level','fee_currency','fee_amount','rankings','serial','source_sheet']) - CASE WHEN s.mapped->'intakes'='[]'::jsonb THEN 'intakes' ELSE '' END legacy_same,
        row_number() OVER w AS position,first_value(s.fingerprint) OVER w AS winner
      FROM catalog_source_rows s LEFT JOIN catalog_programs p ON p.id=s.program_id
      LEFT JOIN app_records l ON p.id IS NULL AND l.table_name='university_programs'
        AND l.id=s.mapped#>>'{legacy,programId}' AND lower(trim(coalesce(l.data->>'degree','')))=s.mapped->>'level'
      WHERE s.import_id=$1 AND s.status='pending'
      WINDOW w AS (PARTITION BY s.program_id ORDER BY s.sheet,s.row_no)
    ), plan AS (
      SELECT *, CASE
       WHEN position>1 THEN CASE WHEN fingerprint=winner THEN 'unchanged' ELSE 'conflict' END
       WHEN id IS NULL AND legacy_id IS NOT NULL THEN CASE WHEN legacy_same THEN 'unchanged' ELSE 'updated' END
       WHEN id IS NULL THEN 'new'
       WHEN active AND existing=fingerprint THEN 'unchanged'
       WHEN active AND priority>$2 THEN 'conflict'
       ELSE 'updated' END AS action FROM candidates
    ) UPDATE catalog_source_rows s SET status=b.action,reasons=s.reasons || ARRAY[CASE
        WHEN b.position>1 THEN 'duplicate in file'
        WHEN b.action='conflict' THEN 'higher priority already active'
        WHEN b.action='updated' THEN 'replaces current version'
        ELSE b.action END]
      FROM plan b WHERE s.import_id=$1 AND s.sheet=b.sheet AND s.row_no=b.row_no`,[id,job.priority]);
    const {rows}=await db.query(`SELECT file,country_code,status,count(*)::int n FROM catalog_source_rows WHERE import_id=$1 GROUP BY 1,2,3 ORDER BY 1,2,3`,[id]);
    const counts={file:job.file_name,total:job.sheets.reduce((n,s)=>n+s.rows,0),countries:{},statuses:{},retire:{}};
    for(const r of rows){
      const c=counts.countries[r.country_code]??={total:0};
      c.total+=r.n;c[r.status]=r.n;counts.statuses[r.status]=(counts.statuses[r.status]||0)+r.n;
    }
    if(Object.values(counts.statuses).reduce((a,b)=>a+b,0)!==counts.total) reject("Source row tally failed.");
    if(!Array.isArray(retire)||retire.some(c=>!counts.countries[c]||c==="??"||counts.countries[c].rejected||counts.countries[c].conflict))
      reject("Retirement requires a country in this file without rejected or conflicting rows.");
    if(retire.length && (counts.countries["??"]||job.sheets.some(s=>s.status==="no header"))) reject("Resolve unknown rows before retiring.");
    for(const r of (await db.query(`SELECT u.country_code,count(*)::int n FROM catalog_programs p JOIN catalog_universities u ON u.id=p.university_id
      WHERE p.active AND u.country_code=ANY($2) AND p.priority<=$3 AND NOT EXISTS
      (SELECT 1 FROM catalog_source_rows s WHERE s.import_id=$1 AND s.program_id=p.id) GROUP BY 1`,[id,retire,job.priority])).rows) counts.retire[r.country_code]=r.n;
    await db.query("UPDATE catalog_imports SET revision=$2,counts=$3,options=$4,status='preview' WHERE id=$1",[id,revision,counts,{...job.options,retire}]);
    return counts;
  });
}
export async function skip(pool,id){
  return transaction(pool,async db=>{
    await lock(db,id,["preview"]);
    await db.query("UPDATE catalog_imports SET status='skipped' WHERE id=$1",[id]);
  });
}
export {lock};
