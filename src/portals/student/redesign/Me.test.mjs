import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {MemoryRouter} from 'react-router-dom';
import {Me,Connectivity} from './Me.tsx';
test('Me links to profile, deletion and privacy',()=>{
 const html=render(React.createElement(MemoryRouter,{initialEntries:['/student/profile?view=me']},React.createElement(Me)));
 for(const target of ['/student/profile','?section=delete','/privacy','/terms'])assert.ok(html.includes(target));
});
test('Offline banner',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 try{
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false}});
 assert.match(render(React.createElement(Connectivity)),/offline/);
 }finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator}
});
