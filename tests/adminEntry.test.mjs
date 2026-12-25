import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const page of ['Users','Partners'])test('QA credential form hints '+page,()=>{
 const source=readFileSync(new URL('../src/portals/admin/admin/'+page+'.tsx',import.meta.url),'utf8');
 assert.equal(source.includes('window.prompt('),false);
 assert.match(source,page==='Users'?/autoFocus aria-label="New password"/:/Saved email · \{activating.email\}/);
 const forms=source.match(/<form\b[\s\S]*?<\/form>/g).filter(f=>f.includes('type="password"'));
 assert.equal(forms.length,page==='Users'?2:1);
 for(const form of forms){
  assert.match(form,/<form[^>]*autoComplete="off"/);
  for(const input of form.match(/<Input [^>]*type="password"[^>]*>/g))assert.match(input,/autoComplete="new-password"/);
 }
});
