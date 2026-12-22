import test from 'node:test';
import assert from 'node:assert/strict';
import {documentRows} from './documentRows.mjs';

const item={document_type:'Passport',country:'Canada',is_required:true};
const request={id:'one',document_type:' passport ',is_mandatory:true};
test('D3 request and checklist merge with one upload target',()=>{
  const {rows,total}=documentRows([item],[request],[]);
  assert.equal(total,1);
  assert.equal(rows[0].request_id,'one');
});
test('D3 only approved and waived required rows count, including request files',()=>{
  const items=[item,{...item,document_type:'IELTS',status:'not_required'},
    {...item,document_type:'Photo',is_required:false,status:'accepted'}];
  const result=documentRows(items,[request,{...request,id:'two',document_type:'Proof'}],
    [{document_type:'Passport',status:'approved',request_id:'one'},{document_type:'Proof',status:'uploaded'}]);
  assert.deepEqual([result.done,result.total,result.percent],[2,3,67]);
});
test('D3 all-country items come first, before scoped requirements',()=>{
  const {sections}=documentRows([item,{...item,country:null,document_type:'Photo'}],[],[]);
  assert.deepEqual([...sections.keys()],['Needed for every country','Canada only']);
});
test('D3 reused document is already with us',()=>{
  const {rows}=documentRows([{...item,already_available:true,status:'not_required'}],[],[]);
  assert.equal(rows[0].label,'Already with us');
  assert.equal(rows[0].complete,true);
});
test('D3 approved files stay read-only even alongside stale request status',()=>{
  assert.ok(documentRows([item],[request],[{document_type:'Passport',status:'approved'}]).rows[0].complete);
});

test('Approved before activation shows Accepted once across countries without changing the API records',()=>{
  const file=Object.freeze({document_type:'passport',status:'approved'});
  const checklist=[item,{...item,country:'UK',document_type:' Passport '}].map(row=>Object.freeze({...row,status:'accepted'}));
  const {rows,done}=documentRows(checklist,[request],[file]);
  assert.equal(rows.length,1);
  assert.equal(rows[0].label,'Accepted');
  assert.equal(done,1);
  assert.equal(rows[0].complete,true);
});
test('Rejected checklist keeps the API reason and requires a correction even without file metadata',()=>{
  const {rows}=documentRows([{...item,status:'resubmit',rejection_reason:'Missing page'}],[],[]);
  assert.equal(rows[0].needsFix,true);
  assert.equal(rows[0].rejection_reason,'Missing page');
  assert.equal(rows[0].complete,false);
});
