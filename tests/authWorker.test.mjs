import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('worker leaves /auth and private requests to the network',()=>{
 const handlers={};
 vm.runInNewContext(readFileSync('public/sw.js','utf8'),{self:{location:{origin:'https://qa.test'},addEventListener:(name,fn)=>handlers[name]=fn},URL,fetch:()=>Promise.resolve({ok:false})});
 for(const path of ['/auth','/api/state','/__auth','/student/profile']){
   handlers.fetch({request:{url:'https://qa.test'+path,method:'GET'},respondWith:()=>assert.fail(path)});
 }
});

test('auth skips registration and worker updates bypass the asset cache',()=>{
 const app=readFileSync('src/portals/student/App.tsx','utf8');
 assert.match(app,/if \(authScreen .*return;/);
 assert.match(app,/removeEventListener\('load', register/);
 const server=readFileSync('server/index.mjs','utf8');
 assert.ok(server.includes("path.basename(file)==='sw.js'") && server.includes("res.set('Cache-Control','no-cache')"));
});
