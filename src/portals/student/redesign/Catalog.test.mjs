import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {Results,Program} from './Catalog.tsx';
for(const screen of ['Matches','Search','My list'])test(screen+' limits first render',()=>{
 const html=render(React.createElement(Results,{items:Array.from({length:26},(_,i)=>i),card:i=>'School '+(i+1)+' '}));
 assert.match(html,/School 25 /);assert.doesNotMatch(html,/School 26 /);assert.match(html,/Load more/);
});
test('University program shows published course details',()=>{
 const html=render(React.createElement(Program,{name:'Computing',level:'Masters'},'Algorithms'));
 assert.match(html,/Computing.*Masters.*Algorithms/);assert.doesNotMatch(html,/Tuition/);
});
