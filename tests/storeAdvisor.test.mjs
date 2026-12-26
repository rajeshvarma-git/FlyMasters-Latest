import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {storeLogin} from "../server/student/store.ts";
import {hashPassword} from "../server/student/password.ts";
import {catalogueAnswer,personalAnswer} from "../server/lib/catalog/advisor.mjs";
const read=file=>readFileSync(file,"utf8");
const p={interested_countries:["Canada"],target_degree:"Masters",course_preferences:"Mechanical Engineering",study_budget:"CAD 20000",twelfth_grade_score:"95%"};
test("saved profile facts are separate and notes cannot supply facts",async()=>{
  const {reply}=await personalAnswer("my profile",{...p,student_notes:"Invented GPA"});
  assert.match(reply,/12th: 95%/);assert.match(reply,/Intended subject: Mechanical Engineering/);
  assert.doesNotMatch(reply,/GPA|Bachelor/);
});
test("only matching real programs, prefer comparable budgets and never pad",async()=>{
  const rows=Array.from({length:8},(_,i)=>({id:String(i),country:"Canada",degree:"Masters",program_name:p.course_preferences,university_name:"School "+i,fee_amount:i?15000:30000,fee_currency:"CAD"}));
  const reads={async searchUniversityPrograms({country,degree,q}){
    assert.deepEqual([country,degree,q],["Canada","Masters",p.course_preferences]);return {rows};
  }};
  const result=await catalogueAnswer(p,reads);
  assert.equal(result.source,"catalogue");assert.equal(result.sources.length,5);
  assert.doesNotMatch(result.reply,/School 0|30000/);assert.match(result.reply,/your counselor will confirm/i);
  rows.splice(2);assert.deepEqual((await catalogueAnswer(p,reads)).sources,["1"]);
  rows.splice(0);assert.equal((await catalogueAnswer(p,reads)).source,null);
});
test("review login is gated, audited and never issues a student token",async()=>{
  const email="review@example.test",env={STORE_REVIEW_EMAIL:email,STORE_REVIEW_PASSWORD_HASH:hashPassword("fixture")};
  const events=[];
  const db={query:async(sql,args)=>sql.startsWith("SELECT")?{rowCount:0}:events.push(args[0])};
  assert.equal(await storeLogin(db,email,"fixture",env),null);
  env.STORE_REVIEW_ENABLED="1";
  assert.equal(await storeLogin(db,"other@example.test","fixture",env),null);
  assert.equal(await storeLogin(db,email,"wrong",env),false);
  assert.equal(await storeLogin(db,email,"fixture",env),true);
  assert.deepEqual(events,["store.review.denied","store.review.signin"]);
  assert.equal(await storeLogin({query:async()=>({rowCount:1})},email,"fixture",env),false);
  assert.match(read("src/portals/student/lib/studentPreviewMock.ts"),/if \(reviewing\) return json\(\{error:"Unavailable/);
});
test("chat polling, scroll and source UI contracts",()=>{
  for(const file of ["src/shared/components/CaseInbox.tsx","src/portals/student/components/dashboard/student/StudentCaseChat.tsx"]){
    const s=read(file);for(const part of ["4000","document.hidden","New messages ↓","useChatScroll"])assert.ok(s.includes(part));
  }
  assert.match(read("src/shared/components/CaseInbox.tsx"),/15000/);
  assert.match(read("src/shared/components/CaseInbox.tsx"),/catalogue/);
  assert.match(read("src/portals/student/components/dashboard/student/StudentCaseChat.tsx"),/<AdvisorAnswer[^>]+source=\{m.source\}/);
  const answer=read("src/portals/student/redesign/AdvisorAnswer.tsx");
  assert.match(answer,/From our university catalogue/);
  assert.match(answer,/From Fly Masters FAQs/);
});
test("Android release, public pages, deletion and document fallback",()=>{
  assert.match(read("android/variables.gradle"),/compileSdkVersion = 36[\s\S]*targetSdkVersion = 36/);
  assert.match(read(".github/workflows/android-apk.yml"),/android-actions\/setup-android@[a-f0-9]{40}[\s\S]*platforms;android-36[\s\S]*command -v sdkmanager/);
  assert.match(read(".github/workflows/android-apk.yml"),/ANDROID_KEYSTORE_BASE64[\s\S]*bundleRelease[\s\S]*jarsigner/);
  assert.match(read("src/portals/student/App.tsx"),/privacy.*terms.*delete-account/);
  assert.match(read("src/portals/student/components/StoreInfo.tsx"),/confirm!=="DELETE"[\s\S]*request_erasure/);
  assert.match(read("src/portals/counselor/counselor/Documents.tsx"),/countriesLabel\(doc\.countries\)/);
});
test("Nexus nested Skipped directories only",()=>{
  const expr=read("src/portals/admin/admin/CatalogImports.tsx").match(/filter\(f=>(.*)\);e.target.value/)[1];
  const accepts=Function("dataset","f","return "+expr);
  const file={webkitRelativePath:"Folder/UK/Skipped/2026/test.csv",name:"test.csv"};
  assert.equal(accepts("Nexus Courses",file),false);
  assert.equal(accepts("Courses K",file),true);
  assert.equal(accepts("Nexus Courses",{...file,webkitRelativePath:"NotSkipped/test.csv"}),true);
});

const questions=[
 ['QA test: suggest universities in Canada for MS in Computer Science','Canada','Computer Science'],
 ['Canada lo MS Computing universities cheppandi','Canada','Computing'],
 ['జర్మనీలో డేటా సైన్స్ యూనివర్సిటీలు చెప్పండి','Germany','Data Science'],
 ['UK Software Engineering courses','UK','Software Engineering'],
 ['Australia lo Mechanical Engineering colleges','Australia','Mechanical Engineering'],
 ['Canada mein Nursing courses','Canada','Nursing'],
 ['USA MS Civil Engineering universities','USA','Civil Engineering'],
 ['Nepal lo Finance courses','Nepal','Finance'],
 ['UK universities for psychology','UK','Psychology'],
 ['India colleges for Marketing','India','Marketing'],
 ['Australia colleges for Architecture','Australia','Architecture'],
 ['Any country MS Computer Science universities','','Computer Science'],
 ['Any country Data Science courses','','Data Science'],
 ['UK mein Electrical Engineering universities','UK','Electrical Engineering'],
 ['Ireland lo Cybersecurity courses','Ireland','Cybersecurity'],
 ['Germany mein Artificial Intelligence courses','Germany','Artificial Intelligence'],
 ['Canada universities for Business Administration','Canada','Business Administration'],
 ['USA universities for CSE','USA','Computer Science'],
 ['UK lo Bachelors in Nursing courses','UK','Nursing'],
 ['France universities for Masters in Finance','France','Finance']
];
for(const [question,country,subject] of questions)test('advisor scope '+question,async()=>{
  const {namedDestinations}=await import('../server/routes/cases.mjs');
  const degree=question.includes('Bachelors')?'Bachelors':'Masters';
  const row={id:'real',country:country||'Germany',program_name:subject,degree,university_name:'School'};
  const result=await catalogueAnswer({...p,interested_countries:['Australia','Canada']},{async searchUniversityPrograms(query){
    assert.deepEqual([query.country,query.degree,query.q],[country,degree,subject]);
    return {rows:[{...row,id:'wrong',program_name:'Bioinformatics'},{...row,id:'level',degree:'PhD'},
      ...(country?[{...row,id:'away',country:'Other'}]:[]),row]};
  }},question,namedDestinations(question));
  assert.deepEqual(result.sources,['real']);
  assert.doesNotMatch(result.reply,/95%|10th|12th/);
});
