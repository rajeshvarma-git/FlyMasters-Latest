import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {ActionCard,Journey,nextStep} from './Journey.tsx';
const card=step=>render(React.createElement(MemoryRouter,null,React.createElement(ActionCard,{step})));
const docs=(enabled,status='pending')=>({checklists:[{items:[{document_type:'Passport',upload_allowed:enabled,is_required:true,status,rejection_reason:'Cut off'}]}]});
for(const [label,args,match] of [
 ['Waiting',[null,[],false,true],/Finding your counselor/],
 ['Home',[docs(false),[],false],/Save your first courses/],
 ['Consent',[docs(true),[],true],/Check your list/],
 ['Upload',[docs(true),[],false],/Passport/],
 ['Needs a fix',[docs(true,'resubmit'),[],false],/Cut off/],
 ['Application',[null,['submitted'],false],/Track your applications/],
 ['Offer',[null,['offer_accepted'],false],/Offer accepted/]
])test(label,()=>assert.match(card(nextStep(...args)),match));
test('A received offer takes priority over outstanding shortlist consent',()=>{
  assert.equal(nextStep(null,['offer_received'],true).to,'/student/applications');
});
test('The journey shows five parts with their state in words',()=>{
 const stages=['Profile','My list','Documents','Applications','Offer and visa'].map((title,i)=>({title,sub:'',state:i<2?'done':i===2?'now':'next',to:i<4?'/student':undefined}));
 const html=render(React.createElement(MemoryRouter,null,React.createElement(Journey,{stages})));
 assert.equal(html.match(/<li/g).length,5);
 assert.equal(html.match(/aria-label="Done"/g).length,2);
 assert.equal(html.match(/aria-current="step"/g).length,1);
 assert.equal(html.match(/<a /g).length,4);
});

test('One task only: late or returned, then soonest date, then undated',()=>{
  const data=docs(true);
  const items=data.checklists[0].items;
  const item=(document_type,due_date,status='pending')=>({...items[0],document_type,due_date,status});
  items.push(item('Transcript','2099-02-01'),item('English','2099-01-01'),item('ID','2000-01-01'));
  const task=()=>nextStep(data,['offer_accepted'],false);
  assert.equal(task().title,'Upload ID');
  assert.match(task().detail,/days late$/);
  assert.doesNotMatch(JSON.stringify(task()),/English|Passport|Transcript/);
  items.pop();
  items.push(item('Photo',null,'resubmit'));
  assert.equal(task().title,'Send again: Photo');
  assert.equal(task().detail,'Cut off');
  items.at(-1).rejection_reason='QA line\n'.repeat(30);
  assert.ok(task().detail.length<=160);
  assert.doesNotMatch(task().detail,/\n/);
  items.pop();
  assert.equal(task().title,'Upload English');
  items.pop();
  assert.equal(task().title,'Upload Transcript');
  items.pop();
  assert.equal(task().title,'Upload Passport');
});

test('A dated offer precedes an undated document. Only the selected task appears',()=>{
  const data=docs(true);
  const step=date=>nextStep(data,['offer_received'],false,false,[{status:'offer_received',reply_by:date,university_name:'QA College'}]);
  assert.match(step('2099-01-08').detail,/Reply by/);
  assert.doesNotMatch(JSON.stringify(step('2099-01-08')),/Passport/);
  assert.equal(step('2000-01-01').to,'/student/applications');
  data.checklists[0].items[0].due_date='2000-01-01';
  assert.equal(step('2099-01-01').title,'Upload Passport');
  assert.doesNotMatch(JSON.stringify(step('2099-01-01')),/QA College/);
});
test('Locked requests are omitted even with an offer',()=>{
  for(const status of ['offer_received','offer_accepted','in_progress'])
    assert.deepEqual(nextStep(docs(false,'resubmit'),[status],false),nextStep(null,[status],false));
});
test('An accepted offer cannot complete another open application',()=>{
  for(const status of ['draft','in_progress','waitlisted','submitted_to_university','offer_received']){
    const statuses=['offer_accepted',status];
    assert.doesNotMatch(nextStep(null,statuses,false).detail,/completed/);
  }
});
