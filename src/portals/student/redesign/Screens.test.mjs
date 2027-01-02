import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const {StaticRouter}=createRequire(import.meta.url)('react-router-dom');

// Bundle the same JSX as Vite, without starting a browser or connecting to a backend.
// Effects do not run under SSR. Seed the post-load state for data-backed screens.
const screens=['StudentDashboard','UniversityInfoView','StudentNotifications','StudentApplications','StudentDocuments','StudentUniversities','UniversityShortlists'];
const entry=screens.map(name=>'export {'+name+'} from "../components/dashboard/student/'+name+'";').join('\n');
const result=await build({
  stdin:{resolveDir:fileURLToPath(new URL('.',import.meta.url)),contents:entry+`
    export {SummaryContext,journeyStages} from './summary';
    export {QuickButton,StudentNavigation,clearOf} from './StudentNavigation';
    export {default as ReferralLanding} from '../../../shared/ReferralLanding';
    export {BranchChange} from './BranchChange';
    export {VerifiedStudentCaseChat,ChatHeading,CallReceipt} from '../components/dashboard/student/StudentCaseChat';
    export {Intake} from './Intake';
    export {Me,Connectivity} from './Me';
    export {ContactForm,CodeBoxes,planRows,markRows} from './profile';
    export {AdvisorAnswer} from './AdvisorAnswer';
    export {default as Auth,DeletionReceipt} from '../pages/Auth';
    export {DeleteAccount} from '../components/StoreInfo';
    export {default as Composer} from '../components/chat/ChatInput';
    export {LoadFailure} from '../../../shared/ScreenState';
  `},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},
  external:['react','react-dom','react-router-dom','lucide-react','date-fns','@radix-ui/*'],
  define:{'import.meta.env':'{}'},
  plugins:[{name:'student-fixtures',setup(b){
    b.onResolve({filter:/^@student\/(hooks\/useAuth|integrations\/supabase\/client)$/},()=>({path:'session',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:"export const useAuth=()=>({user:null,userProfile:{first_name:'Anika',last_name:'Rao',phone:'+910000000000'}}); export const supabase={}; export const universityPage=()=>{};"}));
    b.onLoad({filter:/\.tsx$/},async({path})=>{
      if(!screens.some(name=>path.endsWith(name+'.tsx')) && !path.endsWith('StudentCaseChat.tsx'))return;
      let source=await readFile(path,'utf8');
      // Each replacement must still be found. Otherwise a test would quietly check the loading state.
      const put=(from,to)=>{assert.ok(source.includes(from),path+' has no '+from);source=source.replace(from,to);};
      if(/\[loading, ?setLoading\]/.test(source))source=source.replace(/(\[loading, ?setLoading\] ?= ?)useState\(true\)/,'$1useState(false)');
      if(path.endsWith('StudentApplications.tsx'))put('useState<Application[]>([])',"useState<Application[]>([{id:'app1',status:'offer_received',university_name:'Example College',course_name:'Engineering',reply_by:'2099-02-15'},{id:'app2',status:'submitted_to_university',university_name:'Second College',course_name:'Robotics',submitted_at:'2026-12-09'}])");
      if(path.endsWith('UniversityInfoView.tsx'))put("{ loading: Boolean(universityId), error: '', data: null }","{loading:false,error:'',data:{info:{basic:{name:'Example College'},fees:{currency:'USD'},programs:[{name:'Engineering',courses:'Mechanics'}]}}}");
      if(path.endsWith('StudentDocuments.tsx')){
        put('useState<Document[]>([])',"useState<Document[]>([{id:'d1',document_type:'Passport',status:'approved',file_name:'p.pdf',file_path:'',created_at:'2026-12-04'},{id:'d2',document_type:'Transcripts',status:'rejected',admin_comments:'Page 3 is blurred',file_name:'t.pdf',file_path:'',created_at:'2026-12-04'}])");
        put('useState<DocumentRequest[]>([])',"useState<DocumentRequest[]>(['Passport','Transcripts','Bank statement','Test score'].map((document_type,i)=>({id:'r'+i,document_type,description:'',is_mandatory:true,max_file_size_mb:20,allowed_file_types:['pdf','jpg'],status:'pending'})))");
      }
      if(path.endsWith('StudentUniversities.tsx')){
        put('[ready,setReady]=useState(false)','[ready,setReady]=useState(true)');
        put('useState<PublicUniversity[]>([])',"useState<PublicUniversity[]>([{ids:['u1'],name:'Example College',city:'Toronto',country:'Canada',programs_total:3,programs:[{id:'c1',name:'MSc Robotics',fee_text:'CAD 28400',ielts:'6.5'}]}])");
      }
      if(path.endsWith('UniversityShortlists.tsx')){
        put('useState<ShortlistRow[]>([])',"useState<ShortlistRow[]>([{id:'s1',source:'counselor',status:'recommended',university_name:'Suggested College',course_name:'Data'}])");
        put('useState<SavedUniversity[]>([])',"useState<SavedUniversity[]>([{id:'u1',name:'First College',country:'Canada',city:null,website_url:null,course_name:'Robotics'},{id:'u2',name:'Second College',country:'Canada',city:null,website_url:null}])");
        put('useState<string[]>([]);\n  /** Every saved',"useState<string[]>([]);\n  /** Every saved");
        put('[order, setOrder] = useState<string[]>([])',"[order, setOrder] = useState<string[]>(['u2','u1'])");
      }
      return {loader:'tsx',contents:source};
    });
  }}],
});
const mod={exports:{}};
new Function('module','exports','require',result.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
const summary={step:{title:'Upload Transcripts',detail:'Due Wed 30 Dec',action:'Open documents',to:'/student/documents'},apps:[{id:'a',status:'submitted_to_university'},{id:'b',status:'in_progress'}],
  choices:2,suggestions:1,toUpload:1,required:3,approved:2,planReady:true,counselor:'Priya Sharma'};
const draw=(component,props,location='/student')=>renderToStaticMarkup(React.createElement(StaticRouter,{location},
  React.createElement(mod.exports.SummaryContext.Provider,{value:{summary,failed:false,reload(){},inbox:[{id:'n',title:'Passport approved',created_at:'2026-12-04',is_read:false}]}},React.createElement(mod.exports[component],props))));
function screen(name,component,props,expected,{location,never=[]}={}){
  test(name,()=>{
    const html=draw(component,props,location);
    for(const text of expected)assert.ok(html.includes(text),name+' missing '+text);
    for(const text of never)assert.ok(!html.includes(text),name+' still shows '+text);
  });
}
screen('Sign in','Auth',{},['Sign in','signin-password','Phone, email or student login','Forgot password?','Create an account'],{never:['Country calling code']});
screen('Create account','Auth',{},['Create account','signup-password','WhatsApp number','Country calling code','I have a referral code','as it is on your passport'],{location:'/auth?mode=signup'});
screen('Forgot password','Auth',{},['Forgot password?','Checking reset options'],{location:'/auth?mode=reset',never:['reset-email']});
screen('Enter the code','CodeBoxes',{value:'407',onChange(){}},['one-time-code','<span aria-hidden="true">4</span>']);
screen('Home','StudentDashboard',{},[', Anika','Do this next','Upload Transcripts','Your journey','2 choices, 1 new suggestion','1 to upload','1 waiting, 1 being prepared','Opens after your first offer','Passport approved']);
screen('Search all courses','StudentUniversities',{},['Courses','My list (2)','MSc Robotics','Example College','CAD 28,400','2 more courses here','Save to my list','Ask Priya'],{location:'/student/universities?all=1',never:['Safe','Stretch','Good fit']});
screen('Courses for you','StudentUniversities',{},['Courses','For you','Search all','My list (2)','Finding your courses'],{never:['MSc Robotics','guaranteed']});
screen('My list','UniversityShortlists',{},['My list','Favourite first. Your counselor applies in this order.','Priya suggests','Add to my list','No, thanks','Ask Priya to apply','This gives Priya permission to apply for you.']);
screen('Documents','StudentDocuments',{},['1 of 4 approved','Send again','Page 3 is blurred','Upload again','To upload','Bank statement','Also needed','Approved files are locked. Ask Priya','PDF or photo, up to 20 MB.']);
screen('Applications','StudentApplications',{},['Applications','Example College','Offer received','See my offer','Waiting for a decision','Sent to the university','9 December']);
screen('Offer','StudentApplications',{},['Example College has offered you a place','Reply by','15 February 2099','Talk to Priya'],{location:'/student/applications#app1'});
screen('Updates','StudentNotifications',{},['Updates','No updates yet']);
screen('Chat','VerifiedStudentCaseChat',{},['Write a message','AI advisor','Your counselor reads this chat','Send a document']);
screen('Me','Me',{},['Anika Rao','My study plan','Passport and marks','Contact details','My branch','Talk to Fly Masters','WhatsApp','Call','Sign out','Delete my account','/privacy','/terms']);
screen('Contact details','ContactForm',{profile:{first_name:'Anika',last_name:'Rao',phone:'+910000000000'},state:{user:{email:'student@example.test'},saving:false}},['student@example.test','Offer letters go to this email.','Save changes','We send a code to check a new number.']);
screen('My branch','BranchChange',{},['My branch','works on your plan']);
screen('Delete my account','DeleteAccount',{expanded:true},['We delete','We keep','Type DELETE','disabled','Cancel']);
screen('Deletion requested','DeletionReceipt',{receipt:'Request received.'},['Deletion requested','Request received.']);
screen('University information','UniversityInfoView',{universityId:'u1'},['Example College','Engineering','Mechanics','Costs and dates'],{never:['Tuition:']});
screen('Offline','Connectivity',{initiallyOffline:true},['Reconnect']);
screen('Load failure','LoadFailure',{message:'Unable to load'},['role="alert"','Unable to load','Retry']);
screen('Referral link','ReferralLanding',{},['Checking your link']);
screen('Call requested','CallReceipt',{},['Your call request']);

test('The phone has one quick menu button and no bottom bar',()=>{
  const html=draw('StudentNavigation',{unread:0,chats:2});
  assert.equal(html.match(/aria-label="Quick menu"/g)?.length,1);
  assert.doesNotMatch(html,/fm-tabs/);
  assert.match(draw('StudentNavigation',{unread:1,chats:0}),/aria-label="Updates, 1 unread"/);
  // Search, updates and me are at the top, so the menu does not repeat them.
  for(const name of ['Search','Updates','Me'])assert.match(html,new RegExp('class="st-top"[\\s\\S]*aria-label="'+name+'"'));
  // First time: bottom right. After that it is wherever the student left it.
  assert.match(draw('QuickButton',{badge:3}),/--x:1;--y:1[\s\S]*>3</);
});
test('The quick menu button steps aside for a control, by the shortest way, inside the screen',()=>{
  const {clearOf}=mod.exports,box=(left,top,width,height)=>({left,top,right:left+width,bottom:top+height});
  const button=box(320,774,58,58);
  assert.equal(clearOf(button,[box(20,780,200,48)],12,774),0,'beside it is no clash');
  const by=clearOf(button,[box(200,768,170,48)],12,774);
  assert.ok(by<0&&button.bottom+by<=764,'moves up, because down is off the screen');
  assert.equal(clearOf(button,[box(0,0,400,900)],12,774),0,'stays when nothing near is free');
});
test('The laptop menu marks each page and shows what is waiting',()=>{
  for(const [path,label] of [['documents','Documents'],['shortlists','My list'],['applications','Applications'],['notifications','Updates']]){
    const side=draw('StudentNavigation',{unread:4,chats:0},'/student/'+path).split('</aside>')[0];
    assert.match(side,new RegExp('aria-current="page"[^>]*>(?:(?!</a>).)*'+label));
  }
  assert.match(draw('StudentNavigation',{unread:0,chats:0}),/1 new/);
});
test('Study plan and passport rows show each answer, and say when one is missing',()=>{
  const profile={highest_qualification:'B.Tech',bachelors_score:'7.8 CGPA',target_degree:'Masters',course_preferences:'Robotics',interested_countries:['Canada'],preferred_intake:'',study_budget:'',test_scores:[{type:'IELTS',score:'7'},{type:'GRE',score:'310'}],english:'',score:'',date_of_birth:'2004-05-14'};
  const plan=Object.fromEntries(mod.exports.planRows(profile).map(row=>[row.label,row.value]));
  assert.deepEqual([plan.Marks,plan.Country,plan['English test'],plan.Start],['7.8 CGPA','Canada','IELTS 7','']);
  const note=mod.exports.planRows({...profile,student_notes:'I want a paid internship'}).at(-1);
  assert.deepEqual([note.label,note.value,note.field,note.kind],['Note for counselor','I want a paid internship','student_notes','long']);
  const marks=Object.fromEntries(mod.exports.markRows(profile).map(row=>[row.label,row.value]));
  assert.deepEqual([marks['Date of birth'],marks['Other tests'],'Masters' in marks],['14 May 2004','GRE 310',false]);
});
test('Labels that must stay on one line are set not to break',async()=>{
  const css=await readFile(new URL('./student.css',import.meta.url),'utf8');
  assert.match(css,/\.st-chip,\.fm-chip\)\{[^}]*white-space:nowrap/);
  assert.doesNotMatch(css,/overflow-wrap:anywhere|word-break:break-all/);
});
test('Chat names the assigned counselor',()=>{
  const html=renderToStaticMarkup(React.createElement(mod.exports.ChatHeading,{owner:{role:'counselor',name:'Ananya'}}));
  assert.match(html,/Ananya[\s\S]*Your counselor/);
});
test('Greeting never derives a name from email',async()=>{
  const {studentFirstName}=await import('../components/dashboard/student/studentIdentity.ts');
  const user={email:'qa.shot@example.org'};
  assert.equal(studentFirstName(user,null),'');
  assert.equal(studentFirstName(user,{full_name:'Asha Kumar'}),'Asha');
  assert.equal(studentFirstName(user,{first_name:'Anika',full_name:'qa.shot'}),'Anika');
});
