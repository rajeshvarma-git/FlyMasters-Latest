import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {DocumentCard,howToFix,fileRule,forCountry} from './Review.tsx';
const item={document_type:'Transcripts',description:'Every page',is_required:true,allowed_file_types:['pdf','jpg'],max_file_size_mb:20};
const card=props=>render(React.createElement(DocumentCard,{item,enabled:true,onFile(){},...props}));
test('A document to upload has one label, one reason and one button',()=>{
  const html=card();
  assert.match(html,/>To upload</);assert.match(html,/Every page/);assert.equal(html.match(/<button/g).length,1);
});
test('A returned file says why and offers to upload again',()=>{
  const html=card({item:{...item,needsFix:true,rejection_reason:'Missing page'}});
  assert.match(html,/>Send again</);assert.match(html,/Missing page/);assert.match(html,/Upload again/);
});
test('A locked upload has no button',()=>{
  const html=card({enabled:false});
  assert.doesNotMatch(html,/<button|type="file"/);assert.match(html,/This upload opens when/);
});
test('File rules and countries read as plain words',()=>{
  assert.equal(fileRule({allowed_file_types:['pdf','.jpg','jpeg','png'],max_file_size_mb:5}),'PDF or photo, up to 5 MB.');
  assert.equal(fileRule({allowed_file_types:['doc','docx']}),'Word, up to 20 MB.');
  assert.equal(forCountry('Canada, UK'),'For Canada and UK');
  assert.equal(forCountry('All countries'),'');
});

test('A returned file says how to get it right, from the reason',()=>{
  assert.match(howToFix('The corner is cut off'),/four corners/);assert.match(howToFix('Too dark'),/window/);
  assert.match(howToFix('Page 2 is missing'),/every page/);assert.match(howToFix('Expired'),/newest/);
  assert.match(howToFix('The scan is blurred'),/still until it is sharp/);
  assert.equal(howToFix('The scan is blurred',false),'','no photo advice when only a file is taken');
  assert.match(card({item:{...item,needsFix:true,rejection_reason:'Blurred'}}),/How to fix it/);
  assert.doesNotMatch(card(),/How to fix it/);
});
