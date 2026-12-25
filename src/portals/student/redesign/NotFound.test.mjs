import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const {StaticRouter,Routes,Route}=createRequire(import.meta.url)('react-router-dom');

// BUG-45. Bundle the real StudentLayout with a signed-in student and mount it the way
// student/App.tsx does. Lazy screens stay on their loading state under SSR, so each
// known address shows loading and only an unknown address can show the not-found page.
const result=await build({
  stdin:{resolveDir:fileURLToPath(new URL('.',import.meta.url)),
    contents:'export {StudentLayout} from "../components/dashboard/student/StudentLayout";'},
  bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',loader:{'.css':'empty'},
  external:['react','react-dom','react-router-dom','lucide-react','date-fns','@radix-ui/*'],
  define:{'import.meta.env':'{}'},
  plugins:[{name:'student-session',setup(b){
    b.onResolve({filter:/^@student\/(hooks\/useAuth|integrations\/supabase\/client)$/},()=>({path:'session',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:
      "export const useAuth=()=>({user:{id:'student-1',email:''},userProfile:{first_name:'Anika'},loading:false,roleLoading:false,isStudent:true}); export const supabase={}; export const universityPage=()=>{};"}));
  }}],
});
const mod={exports:{}};
new Function('module','exports','require',result.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));

function open(location,mount='/student/*'){
  return renderToStaticMarkup(React.createElement(StaticRouter,{location},
    React.createElement(Routes,null,React.createElement(Route,{path:mount,element:React.createElement(mod.exports.StudentLayout)}))));
}
const known=['','profile','profile?view=me','universities','shortlists','documents','applications','messages','notifications','visa','enrolled','whatsapp-updates'];

test('BUG-45 an unknown student address shows Page not found with a Home link',()=>{
  for(const path of ['nope','applications/123','documents/extra/deep','Profile%20x']){
    const html=open('/student/'+path);
    assert.match(html,/<h1[^>]*>Page not found<\/h1>/,path+' has no heading');
    assert.match(html,/<a[^>]*href="\/student"[^>]*>Home<\/a>/,path+' has no Home link');
    assert.match(html,/fm-shell/,path+' lost the student shell');
  }
});

test('BUG-45 known student addresses never show Page not found',()=>{
  for(const path of known)assert.doesNotMatch(open('/student/'+path),/Page not found/,path||'home');
  assert.doesNotMatch(open('/student'),/Page not found/,'/student');
});

test('BUG-45 the same rule holds when the layout is mounted at /dashboard',()=>{
  assert.match(open('/dashboard/nope','/dashboard/*'),/Page not found/);
  assert.doesNotMatch(open('/dashboard','/dashboard/*'),/Page not found/);
});
