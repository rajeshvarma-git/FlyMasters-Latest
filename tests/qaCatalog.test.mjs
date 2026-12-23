import test from 'node:test';
import assert from 'node:assert/strict';
import {mergePlan} from '../scripts/usa-catalog-preview.mjs';
test('BUG-06 blank names are separate and quoted duplicates prefer the referenced school',()=>{
 const result=mergePlan([{id:'QA1',name:'"QA College"',student_count:0},{id:'QA2',name:' QA College ',student_count:3},{id:'QA3',name:"''",student_count:0}]);
 assert.equal(result.blanks[0].id,'QA3');
 assert.equal(result.groups[0].keep,'QA2');
 assert.deepEqual(result.groups[0].rows.map(r=>r.student_count),[3,0]);
});
