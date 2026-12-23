import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const {StaticRouter}=createRequire(import.meta.url)('react-router-dom');

// Bundle the same JSX as Vite, without starting a browser or connecting to a backend.
// Effects do not run under SSR. Seed the post-load state for data-backed screens.
const screens=['StudentDashboard','UniversityInfoView','StudentCaseChat','StudentNotifications','StudentApplications','StudentProfileForm','StudentDocuments','StudentUniversities','UniversityShortlists'];
const entry=screens.filter(name=>name!=='StudentCaseChat').map(name=>'export {'+name+'} from "../components/dashboard/student/'+name+'";').join('\n');
const result=await build({
  stdin:{resolveDir:fileURLToPath(new URL('.',import.meta.url)),contents:entry+`
    export {StudentTabs} from './StudentNavigation';
    export {default as ReferralLanding} from '../../../shared/ReferralLanding';
    export {BranchChange} from './BranchChange';
    export {StudentNavigation} from './StudentNavigation';
    export {VerifiedStudentCaseChat,ChatHeading,CallReceipt} from '../components/dashboard/student/StudentCaseChat';
    export {Intake} from './Intake';
    export {Me,Connectivity,EmailDetails} from './Me';
    export {AdvisorAnswer} from './AdvisorAnswer';
    export {FileGuidance} from './Review';
    export {default as Auth,DeletionReceipt} from '../pages/Auth';
    export {DeleteAccount} from '../components/StoreInfo';
    export {default as Code} from '../components/chat/ChatInput';
    export {LoadFailure} from '../../../shared/ScreenState';
  `},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},
  external:['react','react-dom','react-router-dom','lucide-react','date-fns','@radix-ui/*'],
  define:{'import.meta.env':'{}'},
  plugins:[{name:'student-fixtures',setup(b){
    b.onResolve({filter:/^@student\/(hooks\/useAuth|integrations\/supabase\/client)$/},()=>({path:'session',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:"export const useAuth=()=>({user:null,userProfile:{first_name:'Anika'}}); export const supabase={}; export const universityPage=()=>{};"}));
    b.onLoad({filter:/\.tsx$/},async({path})=>{
      if(!screens.some(name=>path.endsWith(name+'.tsx')))return;
      const source=await readFile(path,'utf8');
      return {loader:'tsx',contents:source.replace('[loading, setLoading] = useState(true)','[loading, setLoading] = useState(false)')
        .replace('useState<Counts | null>(null)', "useState({statuses:[],step:nextStep(null,[],false,true),saved:0,documents:0,applications:0})")
        .replace('useState<Application[]>([])', "useState<Application[]>([{id:'app1',status:'offer_received',university_name:'Example College',course_name:'Engineering'}])")
        .replace("{ loading: Boolean(universityId), error: '', data: null }", "{loading:false,error:'',data:{info:{basic:{name:'Example College'},fees:{currency:'USD'},programs:[{name:'Engineering',courses:'Mechanics'}]}}}")
      };
    });
  }}],
});
const mod={exports:{}};
new Function('module','exports','require',result.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
const covered=[];
function screen(name,component,props,...expected){
  covered.push(name);
  test(name,()=>{
    const html=renderToStaticMarkup(React.createElement(StaticRouter,{location:name==='SignUp'?'/auth?mode=signup':name==='ResetPassword'?'/auth?mode=reset':'/student'},React.createElement(mod.exports[component],props)));
    if(name==='ResetPassword')assert.doesNotMatch(html,/reset-email|WhatsApp code|Email reset link/);
    if(component==='UniversityInfoView')assert.doesNotMatch(html,/Tuition:/);
    for(const text of expected)assert.ok(html.includes(text),name+' missing '+text);
  });
}
screen('SignIn','Auth',{},'Sign In','signin-password','Phone, email or student login');
screen('Otp','Code',{otpMode:true,phoneNumber:'***1234',isLoading:false},'1234','one-time-code','grid-cols-6','Verify code');
screen('Notifications','StudentNotifications',{},'Updates','No notifications yet');
screen('Applications','StudentApplications',{},'My Applications','Example College','Your counselor applies for you. You see every step here.');
screen('Application','StudentApplications',{},'Application progress','Engineering');
screen('Offer','StudentApplications',{},'You have an offer','Coming soon');
screen('Main','StudentDashboard',{},'Anika','Do this next','bg-[#0F1B2D]','text-white','fm-action','Recommended for you');
screen('University','UniversityInfoView',{universityId:'u1'},'Example College','Engineering');
screen('Program','UniversityInfoView',{universityId:'u1'},'Mechanics');
screen('Chat','VerifiedStudentCaseChat',{},'Send message','Fly Masters assistant','Your counselor reads this chat');
screen('EditProfile','StudentProfileForm',{},'Full name (as on passport)','WhatsApp number','Save changes');
screen('Documents','StudentDocuments',{},'My documents');
screen('Matches','StudentUniversities',{},'Matches','My list');
screen('Search','StudentUniversities',{},'Search universities','Filters');
screen('Waiting','StudentDashboard',{},'Finding your counselor');
screen('Journey','StudentDashboard',{},'Your journey','Coming soon');
screen('MyList','UniversityShortlists',{},'My list','Put your favourite first. Your counselor applies in this order.');
screen('DeleteAccount','DeleteAccount',{expanded:true},'We delete','We keep','Type DELETE','disabled','Cancel');
screen('DeleteDone','DeletionReceipt',{receipt:'Request received.'},'Deletion requested','Request received.');
screen('LoadError','LoadFailure',{message:'Unable to load'},'role="alert"','Unable to load','Retry');
screen('AboutYou','Intake',{field:'home_city'},'Where do you live?');
screen('Welcome','Intake',{field:'target_degree'},'Your goals','Not sure');
screen('Studies','Intake',{field:'qualification'},'What have you finished?','Diploma');
screen('Summary','Intake',{field:'confirm'},'Edit an answer','Confirm my answers');
screen('ChatCatalogue','AdvisorAnswer',{source:'catalogue',body:'Example College'},'From our university catalogue','Example College');
screen('DocsLocked','FileGuidance',{enabled:false},'Uploads locked');
screen('Upload','FileGuidance',{enabled:true},'Ready to upload');
screen('DocRejected','FileGuidance',{enabled:true,reason:'Missing page'},'Missing page','corrected file');
screen('Me','Me',{},'Edit profile','Delete my account');
screen('Offline','Connectivity',{initiallyOffline:true},'Reconnect');
screen('VerifyEmail','EmailDetails',{email:'student@example.test'},'student@example.test','verification by code is unavailable');
screen('ReferralLanding','ReferralLanding',{},'Checking your link');
screen('SignUp','Auth',{},'Create account','signup-password','WhatsApp number');
screen('ResetPassword','Auth',{},'Forgot password','Checking reset options');
screen('UniversityDetails','UniversityInfoView',{universityId:'u1'},'Costs &amp; intake','All programmes');
screen('ConsentList','UniversityShortlists',{},'Review consent');
screen('CallRequested','CallReceipt',{},'Your call request');
screen('BranchPicker','BranchChange',{},'Your branch','Ask your counselor to change it');
screen('SearchAll','StudentNavigation',{unread:0,chats:0},'Search everything','Updates');
test('Release 1 screen map',async()=>{
  const names=await readdir(new URL('../../../../docs/design/student-redesign/',import.meta.url));
  const pending=['CountryGuide','Landing','NotFound','PublicChat','PublicDelete',
    'PublicInfo','PublicUniversities','ServiceDetail','Travel'];
  assert.equal(covered.length,39);
  assert.deepEqual([...covered,...pending,'DesignSystem'].map(name=>name+'.dc.html').sort(),
    names.filter(n=>n.endsWith('.dc.html')).sort());
});

for(const [path,label] of Object.entries({documents:'Me',notifications:'Me',applications:'Me',shortlists:'Matches',universities:'Matches',messages:'Chat'})){
  test(path+' highlights '+label,()=>{
    const html=renderToStaticMarkup(React.createElement(StaticRouter,{location:'/student/'+path},
      React.createElement(mod.exports.StudentTabs,{pathname:'/student/'+path,chats:0})));
    assert.equal(html.match(/aria-current="page"/g)?.length,1);
    assert.equal(html.match(/aria-current="page"[^>]*>.*?<span>([^<]+)/)?.[1],label);
  });
}
test('Chat names the assigned counselor',()=>{
  const html=renderToStaticMarkup(React.createElement(mod.exports.ChatHeading,{owner:{role:'counselor',name:'Ananya'}}));
  assert.match(html,/Ananya.*Your counselor/);
});
test('Greeting never derives a name from email',async()=>{
  const {studentFirstName}=await import('../components/dashboard/student/studentIdentity.ts');
  const user={email:'qa.shot@example.org'};
  assert.equal(studentFirstName(user,null),'');
  assert.equal(studentFirstName(user,{full_name:'Asha Kumar'}),'Asha');
  assert.equal(studentFirstName(user,{first_name:'Anika',full_name:'qa.shot'}),'Anika');
});
