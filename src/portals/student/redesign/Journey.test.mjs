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
