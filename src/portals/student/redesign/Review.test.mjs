import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup as render} from 'react-dom/server';
import {DocumentCard,fileRule,forCountry} from './Review.tsx';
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
  assert.doesNotMatch(html,/<button|type="file"/);assert.match(html,/Your counselor opens this upload/);
});
test('File rules and countries read as plain words',()=>{
  assert.equal(fileRule({allowed_file_types:['pdf','.jpg','jpeg','png'],max_file_size_mb:5}),'PDF or photo, up to 5 MB.');
  assert.equal(fileRule({allowed_file_types:['doc','docx']}),'Word, up to 20 MB.');
  assert.equal(forCountry('Canada, UK'),'For Canada and UK');
  assert.equal(forCountry('All countries'),'');
});
