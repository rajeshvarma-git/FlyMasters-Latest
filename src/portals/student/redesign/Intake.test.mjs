import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Intake,checkYourDetails} from './Intake.tsx';
const show=props=>renderToStaticMarkup(React.createElement(Intake,{busy:false,send(){},...props}));
for(const [field,expected] of Object.entries({
 home_city:'Where do you live?', country:'Canada', target_degree:'Not sure', budget:'budget a year', field:'Mechanical Engineering',
 intake:'Not decided', qualification:'Diploma', score:'Results pending', completion_year:'Which year', english_test:'Not taken', confirm:'Confirm my answers'
})){
 test('First question: '+field,()=>{
   const html=show({field});
   assert.ok(html.includes(expected));
   assert.equal(html.includes('Confirm my answers'),field==='confirm');
   assert.equal(html.includes('role="progressbar"'),field!=='confirm');
 });
}
test('The check screen shows the answers from the server without splitting custom values',()=>{
 const body='Check your answers · Please check your details:\n\ndestination: Canada\nfield: Other: Maths\n\nReply Confirm if correct.';
 const html=show({field:'confirm',messages:[{sender_role:'ai',body}]});
 assert.match(html,/Canada/);
 assert.match(html,/Other: Maths/);
 assert.equal(html.match(/aria-label="Change /g).length,2);
});
test('An answer the server cannot use shows its reason beside the question',()=>{
 const messages=[{sender_role:'student',body:'25'},{sender_role:'ai',body:'Enter a four-digit year or Not sure.'}];
 assert.match(show({field:'completion_year',messages}),/role="alert"[^>]*>Enter a four-digit year/);
 assert.doesNotMatch(show({field:'completion_year',messages:[{sender_role:'student',body:'7.8'},{sender_role:'ai',body:'What you finished · Which year did you complete your qualification?'}]}),/role="alert"/);
});
test('Typing instructions are left out of the message once the screen has buttons',()=>{
 assert.equal(checkYourDetails('Check · Please check your details:\n\nfield: Maths\n\nReply Confirm if correct. To change one answer, reply Edit followed by field.'),'Check · Please check your details:\n\nfield: Maths');
});
