import {catalogKeys} from "../csvImport.mjs";
import {createHash} from "node:crypto";
import {createInterface} from "node:readline";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import iso from "i18n-iso-countries";

export const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const norm = value => String(value??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
export const universityKey = value => norm(value).replace(/^the /,"");
const header = s => norm(s).replace(/[^a-z0-9]/g,"");
const registry = {
  university:"uni|university name|institution|institution name", name:"program name|programme name|program|programme",
  level:"degree|study level|degree type", course:"course name", specialization:"concentration|spec|specialisation",
  city:"loc|location|campus", country:"country code", website:"website url", type:"university type",
  duration:"", language:"lang", fee_text:"yearly tuition fees|fee|fees|tuition fee|tuition fees", fee_currency:"currency",
  deadline_text:"deadline|application deadline", intakes:"open intakes", intake_year:"", application_fee:"",
  eligibility:"entry requirements|eligcriteria", description:"progdesc|program description", career:"",
  ielts:"IELTS score", ielts_min_band:"IELTS no band less than", toefl:"TOEFL score", toefl_min_band:"TOEFL no band less than",
  pte:"PTE score", pte_min_band:"PTE no band less than", det:"DET score|duolingo", english_waiver:"English Proficiency Exam Waiver",
  scholarship:"scholarship available", scholarship_detail:"scholarship details", backlog_range:"", remarks:"",
  application_mode:"", ranking:"university ranking", ranking_year:"", serial:"serial no", source_sheet:"",
  gre:"gre score", gmat:"gmat score", gmat_waiver:"", esl:"ESL/ELP Detail", sat:"SAT score", act:"ACT score", c:"", is_tie_up:""
};
export const fields = Object.keys(registry);
const names = new Map(fields.flatMap(f=>[f,...registry[f].split("|")].filter(Boolean).map(a=>[header(a),f])));
export const suggest = cells => cells.map(c=>names.get(header(c))||"");
const countries = new Map(Object.entries(iso.getNames("en")).map(([code,name])=>[header(name),code]));
export function countryCode(value) {
  const key=header(value);
  const alias={uk:"GB",greatbritain:"GB",usa:"US",unitedstates:"US",unitedstatesofamerica:"US",oz:"AU",unitedkingdom:"GB"};
  const code=alias[key] || countries.get(key) || key.toUpperCase();
  return /^[A-Z]{2}$/.test(code) && iso.isValid(code) ? code : "";
}
export function suggestCountry(file){
  const codes={usa:"US",us:"US",uk:"GB",aus:"AU",oz:"AU",canada:"CA",nz:"NZ",ir:"IE",fr:"FR",hun:"HU",germany:"DE",italy:"IT"};
  for(const part of file.split(/[\\/]/).reverse()){
    const text=part.replace(/\.[^.]+$/,"").toLowerCase();
    const found=text.match(/(?:^|[^a-z])(united states|united kingdom|new zealand|australia|ireland|france|hungary|usa|us|uk|aus|oz|canada|nz|ir|fr|hun|germany|italy)(?![a-z])/);
    if(found)return codes[found[1]]||countryCode(found[1]);
  }
  return "";
}
export const countryName = code => ({GB:"UK",US:"USA"})[code] || iso.getName(code,"en");
export function rankings(text="",year="") {
  const result=[];
  const parts=[...text.matchAll(/\b(QS|webometrics|U\.?S\.?\s*News|national)\b/ig)];
  for(const [index,part] of parts.entries()){
    const section=text.slice(part.index+part[0].length,parts[index+1]?.index);
    const date=section.match(/\b(?:19|20)\d{2}\b/)?.[0] || year;
    const numbers=section.replace(/\b(?:19|20)\d{2}\b/g,"").replace(/(\d),(?=\d{3})/g,"$1");
    const rank=Number(numbers.match(/\b\d{1,6}\b/)?.[0]);
    if(!rank) continue;
    const source=({qs:"QS",webometrics:"Webometrics",national:"National"})[header(part[0])]||"US News";
    result.push({source,year:/^(19|20)\d{2}$/.test(date)?Number(date):0,raw_text:text,
      [source==="National"?"rank_national":"rank_world"]:rank});
  }
  return result;
}
const cell = v => v instanceof Date ? v.toISOString() : v?.richText ? v.richText.map(x=>x.text).join("") :
  typeof v==="object" && v ? String(v.result??v.text??v.error??"") : String(v??"");

// Only a quote at a field boundary opens a cell. Apostrophes inside names stay literal.
async function* delimited(stream,file) {
  let sep, quoted="", cells=[], value="", start=1, n=0, preamble=[];
  for await (let line of createInterface({input:stream,crlfDelay:Infinity})) {
    n++;
    if(n===1) line=line.replace(/^\uFEFF/,"");
    if(!sep) {
      const candidates=["\t",",",";","|"].map(d=>({d,score:suggest(line.split(d)).filter(Boolean).length}));
      const best=candidates.sort((a,b)=>b.score-a.score)[0];
      if(best.score<2 && n<50) {preamble.push([n,[line]]);continue;}
      sep=best.score>=2?best.d:file.endsWith(".tsv")?"\t":",";
      yield* preamble; preamble=[];
    }
    if(!quoted) start=n;
    for(let i=0;i<line.length;i++){
      const ch=line[i];
      if(quoted) {
        if(ch===quoted && line[i+1]===quoted){value+=ch;i++;}
        else if(ch===quoted && (line.slice(i+1).replace(/^ +/,"").startsWith(sep) || /^ *$/.test(line.slice(i+1)))) {
          quoted="";
          while(line[i+1]===" ") i++;
        }
        else value+=ch;
      } else if(ch===sep){cells.push(value);value="";}
      else if(!value.trim() && (ch==="'"||ch==='"')) {value="";quoted=ch;}
      else value+=ch;
    }
    if(quoted) {value+="\n";continue;}
    yield [start,[...cells,value]];
    cells=[];value="";
  }
  yield* preamble;
  if(quoted) yield [start,[...cells,value],["unclosed quote"]];
}

export async function parseFile(stream,file,emit){
  const sheets=[];
  async function consume(sheet,rows) {
    const meta={sheet,headers:[],headerRow:0,rows:0,blank:0,preamble:0};
    sheets.push(meta);
    let pending=[];
    async function save([row,raw,flags=[]]){
      if(!meta.headerRow) flags.push("no header detected");
      if(raw.length>meta.headers.length && raw.slice(meta.headers.length).some(Boolean)) flags.push("values beyond header");
      meta.width=Math.max(meta.width||0,raw.length);
      meta.rows++;
      await emit({sheet,row,raw,flags});
    }
    for await (const entry of rows) {
      const [n,cells]=entry;
      if(!cells.some(v=>v.trim())) {meta.blank++;continue;}
      if(!meta.headerRow){
        const mapped=suggest(cells);
        if(mapped.includes("university") && mapped.includes("name")){
          meta.headerRow=n;meta.headers=cells;meta.signature=digest(cells.map(header));meta.mapping=mapped;
          meta.preamble=pending.length;meta.intro=pending;pending=[];
          continue;
        }
        if(pending.length<50){pending.push(entry);continue;}
        for(const item of pending) await save(item);
        pending=[];
      }
      await save(entry);
    }
    for(const item of pending) await save(item);
    meta.status=meta.headerRow?"mapped":meta.rows?"no header":"empty";
  }
  if(/\.xlsx$/i.test(file)){
    const chunks=[];
    for await(const chunk of stream) chunks.push(Buffer.from(chunk));
    const buffer=Buffer.concat(chunks);
    let book=new ExcelJS.Workbook(), replacement;
    try{await book.xlsx.load(buffer);}
    catch(error){
      if(!error.message.includes('The name "History" is protected')) throw error;
      const zip=await JSZip.loadAsync(buffer);
      const xml=await zip.file("xl/workbook.xml").async("string");
      replacement="History_import";
      while(xml.includes(replacement)) replacement+="_";
      zip.file("xl/workbook.xml",xml.replace(/(<sheet\b[^>]*\bname=)(["'])History\2/g,"$1$2"+replacement+"$2"));
      book=new ExcelJS.Workbook();
      await book.xlsx.load(await zip.generateAsync({type:"nodebuffer"}));
    }
    for(const sheet of book.worksheets){
      function* rows(){
        for(let n=1;n<=sheet.rowCount;n++){
          const row=sheet.getRow(n), flags=[];
          const cells=Array.from({length:row.cellCount},(_,j)=>{
            const v=row.getCell(j+1).value;
            if(v instanceof Date || v?.result instanceof Date) flags.push("Excel date in column "+(j+1));
            return cell(v);
          });
          yield [n,cells,flags];
        }
      }
      await consume(sheet.name===replacement?"History":sheet.name,rows());
    }
  } else await consume("Data",delimited(stream,file));
  return sheets;
}

export function mapRow(raw,meta,job,aliases=new Map(),flags=[]){
  const obj={}, reasons=[...flags];
  meta.mapping?.forEach((f,i)=>{if(f && raw[i]?.trim()) obj[f]=raw[i].trim();});
  const university=obj.university||"", name=obj.name||"";
  const labels=new Set(meta.headers.map(header).filter(Boolean));
  if(!university || !name) reasons.push("missing university or program");
  if([university,name].some(v=>labels.has(header(v))||["name","university"].includes(names.get(header(v))))) reasons.push("repeated header");
  const folder=job.file_name.split(/[\\/]/).slice(0,-1).reverse().find(part=>countryCode(part));
  const code=countryCode(obj.country || job.options?.country || folder);
  if(!code) reasons.push("missing or invalid country");
  if(/(^|[\\/])Skipped[\\/]/i.test(job.file_name)&&/nexus/i.test(job.dataset)) reasons.push("excluded Skipped folder");
  if(reasons.some(x=>!x.startsWith("Excel date"))) return {reasons,code,status:"rejected"};
  if(!obj.course && /^courses k/i.test(job.dataset)) obj.course=meta.sheet;
  const key=universityKey(university);
  const uid=aliases.get(code+"|"+key) || "cu-"+digest([code,key]).slice(0,32);
  const level=norm(obj.level), normalized=norm(name);
  const pid="cp-"+digest([uid,normalized,level]).slice(0,32);
  const fee=obj.fee_text || "";
  const amount=fee.replace(/,/g,"").match(/^(?:[A-Z]{3}|[$£€])?\s*(\d+(?:\.\d+)?)\s*(?:[A-Z]{3})?$/);
  const currency=obj.fee_currency || fee.match(/\b[A-Z]{3}\b/)?.[0] || (fee.includes("£")?"GBP":fee.includes("€")?"EUR":"");
  const mapped={...obj,level,normalized,university_id:uid,university_key:key,country_code:code,country:countryName(code),
    intakes:obj.intakes?.split(/[,;\n|]+/).map(x=>x.trim()).filter(Boolean)||[],fee_amount:amount?.[1]||null,fee_currency:currency,
    rankings:rankings(obj.ranking,obj.ranking_year)};
  const fingerprint=digest(Object.keys(mapped).sort().filter(k=>!["serial","source_sheet","university"].includes(k)).map(k=>[k,mapped[k]]));
  mapped.legacy=catalogKeys({country:mapped.country,university_name:university,program_name:name});
  return {code,pid,mapped,fingerprint,reasons};
}
