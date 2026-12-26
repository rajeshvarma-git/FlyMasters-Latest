import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {AdvisorAnswer} from './AdvisorAnswer.tsx';
for(const source of ['catalogue','faq',null])test('Chat source '+source,()=>{
 const html=render(React.createElement(AdvisorAnswer,{body:'1. Computing\n2. Engineering',source}));
 assert.match(html,/AI advisor[\s\S]*Computing[\s\S]*Engineering/);
 assert.equal(html.includes('From our university catalogue'),source==='catalogue');
 assert.equal(html.includes('From Fly Masters FAQs'),source==='faq');
});
