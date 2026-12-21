import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Intake} from './Intake.tsx';
for(const [field,expected] of Object.entries({
 home_city:'About you', qualification:'Your studies', target_degree:'Your goals',
 country:'Canada', field:'Mechanical Engineering', score:'Marks or CGPA',
 intake:'Not decided', budget:'annual budget', confirm:'Confirm my answers'
})){
 test('Advisor renders '+field,()=>{
   const html=renderToStaticMarkup(React.createElement(Intake,{field,busy:false,send:()=>{}}));
   assert.ok(html.includes(expected));
   assert.equal(html.includes('Confirm my answers'),field==='confirm');
 });
}
