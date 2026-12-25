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
    assert.ok(/documentStatusLabel\(|useDocumentWords\(/.test(read(file)),file);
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

test('QA built-in and custom document labels',async()=>{
  const {documentStatusLabel}=await import('../src/shared/documentStatus.mjs');
  assert.equal(documentStatusLabel('qa_custom',true,'QA Reviewed'),'QA Reviewed');
  assert.equal(documentStatusLabel('approved',true,'QA alternative'),'Accepted');
});
test('QA India calendar and due labels',async()=>{
  const {dueLabel,indiaDate,validDueDate}=await import('../src/shared/documentDue.mjs');
  assert.equal(indiaDate(new Date('2026-12-29T18:30:00Z')),'2026-12-30');
  assert.equal(dueLabel(null),'');
  assert.equal(dueLabel('2026-12-30','2026-12-29'),'Due Wed 30 Dec');
  assert.equal(dueLabel('2026-12-30','2026-12-31'),'1 day late');
  assert.equal(dueLabel('2026-12-30','2027-01-01'),'2 days late');
  assert.equal(validDueDate('2028-02-29','2028-02-29'),true);
  assert.equal(validDueDate('2027-02-29','2026-12-29'),false);
});
test('QA Android image labels',async()=>{
 const {matchesDocumentType}=await import('../server/lib/checklistFiles.mjs');
 for(const label of ['image/jpg','image/pjpeg']){
   assert.equal(await matchesDocumentType('jpg',Buffer.from('ffd8ffe0','hex'),label),true);
   assert.equal(await matchesDocumentType('jpg',Buffer.from('QA'),label),false);
 }
});

test('Word formats require their actual header, MIME and DOCX archive member',async()=>{
  const {matchesDocumentType}=await import('../server/lib/checklistFiles.mjs');
  const JSZip=(await import('jszip')).default;
  const archive=new JSZip();
  archive.file('other.txt','word/document.xml');
  const zip=await archive.generateAsync({type:'nodebuffer'});
  archive.file('word/document.xml','<document/>');
  const docx=await archive.generateAsync({type:'nodebuffer'});
  const doc=Buffer.from('d0cf11e0a1b11ae1','hex');
  for (const [ext,bytes,mime] of [['doc',doc,'application/msword'],['docx',docx,'application/vnd.openxmlformats-officedocument.wordprocessingml.document']]){
    for (const label of [mime,'application/octet-stream']) assert.equal(await matchesDocumentType(ext,bytes,label),true);
    assert.equal(await matchesDocumentType(ext,bytes,'image/png'),false);
    for(const bad of [zip,Buffer.from('%PDF-1.4'),ext==='doc'?docx:doc,Buffer.from('504b0304','hex')])
      assert.equal(await matchesDocumentType(ext,bad,mime),false);
  }
});
