import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {FileGuidance,Offer} from './Review.tsx';
for(const [enabled,reason,text] of [[false,null,'Uploads locked'],[true,null,'Ready to upload'],[true,'Blurred','corrected file'],[false,'Blurred','enable uploads']])
 test('Documents '+text,()=>{
 const html=render(React.createElement(FileGuidance,{enabled,reason}));
 assert.ok(html.includes(text));if(reason)assert.match(html,/Needs a fix.*Blurred/);
});
for(const status of ['submitted','offer_received','offer_accepted'])test('Application '+status,()=>{
 const html=render(React.createElement(Offer,{status}));
 if(status==='submitted')assert.equal(html,'');else assert.match(html,/Visa tracking · Coming soon/);
});
