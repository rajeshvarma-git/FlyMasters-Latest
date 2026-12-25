import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('Checklist activation explains missing and already active lists',()=>{
  const panel=read('shared/components/StudentChecklistPanel.tsx');
  assert.match(panel,/No published checklist matches/);
  assert.match(panel,/Super Admin to publish/);
  assert.match(panel,/already activated/);
});
test('Checklist builder uses catalogue country options',()=>{
  const form=read('portals/admin/admin/ChecklistBuilder.tsx');
  assert.match(form,/university-catalog\/countries/);
  assert.match(form,/<select[^>]*value=\{form.country\}/);
  assert.doesNotMatch(form,/<Input value=\{form.country\}/);
});
test('Student and staff use the same document labels',async()=>{
  const {documentRows}=await import('../src/portals/student/redesign/documentRows.mjs');
  for(const file of ['shared/components/StudentChecklistPanel.tsx','portals/admin/admin/Studentdetail.tsx','portals/admin/admin/Counselordetail.tsx','portals/counselor/counselor/MyStudents.tsx','portals/admin/admin/Documents.tsx','portals/counselor/counselor/Documents.tsx'])
    assert.ok(read(file).includes('documentStatusLabel('),file);
  const {documentStatusLabel}=await import('../src/shared/documentStatus.mjs');
  for(const [file,code] of [['approved','accepted'],['rejected','resubmit'],['uploaded','uploaded']]){
    const item={document_type:'QA Transcript',status:code,is_required:true};
    const row=documentRows([item],[],[{...item,status:file}]).rows[0];
    assert.equal(documentStatusLabel(code),row.label);
    assert.equal(documentStatusLabel(file),row.label);
  }
});

test('QA scoped requests are distinguished from general upload permission',()=>{
 const page=read('portals/counselor/counselor/MyStudents.tsx');
 assert.equal(page.includes('the student cannot upload documents'),false);
 assert.ok(page.includes('Individual requests'));
});
