import test from 'node:test';
import assert from 'node:assert/strict';
import {choiceGroup} from '../src/portals/student/lib/choiceGroup.mjs';
test('AI suggestions stay distinct until accepted, legacy saves stay neutral',()=>{
 assert.equal(choiceGroup('saved','ai','pending'),'suggested');
 assert.equal(choiceGroup('shortlist','ai','pending'),'suggested');
 assert.equal(choiceGroup('shortlist','ai','accepted'),'mine');
 assert.equal(choiceGroup('saved',null,'pending'),'saved');
 assert.equal(choiceGroup('saved','student','pending'),'mine');
});
