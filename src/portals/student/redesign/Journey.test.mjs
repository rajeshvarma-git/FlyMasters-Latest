import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {ActionCard,Journey,nextStep} from './Journey.tsx';
const docs=(enabled,status='pending')=>({checklists:[{items:[{document_type:'Passport',upload_allowed:enabled,is_required:true,status,rejection_reason:'Cut off'}]}]});
for(const [label,args,match] of [
 ['Waiting',[null,[],false,true],/Finding your counselor/],
 ['Home',[docs(false),[],false],/Build your shortlist/],
 ['Consent',[docs(true),[],true],/Review your shortlist/],
 ['Upload',[docs(true),[],false],/Passport/],
 ['Needs a fix',[docs(true,'resubmit'),[],false],/Cut off/],
 ['Application',[null,['submitted'],false],/Track your applications/],
 ['Offer',[null,['offer_accepted'],false],/Offer accepted/]
])test(label,()=>assert.match(render(React.createElement(ActionCard,{step:nextStep(...args)})),match));
test('A received offer takes priority over outstanding shortlist consent',()=>{
  assert.equal(nextStep(null,['offer_received'],true).to,'/student/applications');
});
test('Journey retains all stages including unavailable visa',()=>{
 const html=render(React.createElement(Journey,{statuses:['offer_received']}));
 assert.match(html,/Step 4 of 5/);assert.match(html,/Coming soon/);
});

test('Offers never hide missing or returned work. Urgent, dated and undated documents sort in that order',()=>{
  const data=docs(true);
  const items=data.checklists[0].items;
  const item=(document_type,due_date,status='pending')=>({...items[0],document_type,due_date,status});
  items.push(item('Transcript','2099-02-01'),item('English','2099-01-01'),item('ID','2000-01-01'));
  for(const status of ['offer_received','offer_accepted']){
    const step=nextStep(data,[status],false);
    assert.equal(step.to,'/student/documents');
    assert.match(step.detail,/ID.*English.*Transcript.*Passport/);
  }
  items.push(item('Photo',null,'resubmit'));
  assert.match(nextStep(data,['offer_received'],false).title,/Photo/);
});

test('A dated offer and an undated document are both visible, soonest deadline first',()=>{
  const step=nextStep(docs(true),['offer_received'],false,false,[{status:'offer_received',reply_by:'2099-01-08',university_name:'QA College'}]);
  assert.match(step.detail,/QA College.*Reply by.*Passport/);
});

test('Locked requests remain visible with offers without prompting an upload',()=>{
  const step=nextStep(docs(false),['offer_accepted'],false);
  assert.match(step.detail,/Passport.*Waiting for upload access/);
  assert.doesNotMatch(step.title,/upload/i);
});
test('An overdue document precedes a future offer and an overdue offer precedes an undated task',()=>{
  const data=docs(true);
  const step=date=>nextStep(data,['offer_received'],false,false,[{status:'offer_received',reply_by:date,university_name:'QA College'}]);
  assert.equal(step('2000-01-01').to,'/student/applications');
  data.checklists[0].items[0].due_date='2000-01-01';
  assert.match(step('2099-01-01').detail,/Passport.*QA College/);
  assert.equal(step('2099-01-01').to,'/student/documents');
});
