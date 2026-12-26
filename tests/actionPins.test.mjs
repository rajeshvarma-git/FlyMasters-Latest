import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const file of ['ci','android-apk'])test(file+' pins actions to reviewed commits',()=>{
 const workflow=readFileSync('.github/workflows/'+file+'.yml','utf8');
 const refs=[...workflow.matchAll(/uses:\s+([^\s@]+)@(\S+)/g)];
 assert.ok(refs.length>=2);
 for(const [,name,ref] of refs)assert.match(ref,/^[a-f0-9]{40}$/,name);
});
