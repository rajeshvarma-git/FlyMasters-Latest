import test from 'node:test';
import assert from 'node:assert/strict';
import {courseFacts,firstSubject,levelFor,levelName,meetsEnglish} from './courses.mjs';
test('A course shows only the facts it has',()=>{
  assert.deepEqual(courseFacts({fee_text:'CAD 28400',intakes:['January','September'],ielts:'6.5'}).map(f=>f.value),['CAD 28,400','January, September','IELTS 6.5']);
  assert.deepEqual(courseFacts({fee_text:null,intakes:null}),[]);
});
test('Badly quoted level names read well and still filter',()=>{
  assert.equal(levelName("'bachelors'"),'Bachelors');
  assert.equal(levelFor('Bachelors',['masters',"'bachelors'"]),"'bachelors'");
  assert.equal(levelFor('Not sure',['masters']),'');
});
test('The search starts from the first subject only',()=>{
  assert.equal(firstSubject('Computer Science, Data Science'),'Computer Science');
  assert.equal(firstSubject('Not sure'),'');
  assert.equal(firstSubject('Other: Maths'),'Maths');
});
test('English is compared only between IELTS scores',()=>{
  assert.equal(meetsEnglish('6.5 (6.0 each)',[{type:'IELTS',score:'7'}]).meets,true);
  assert.equal(meetsEnglish('7',[{type:'IELTS',score:'6.5'}]).meets,false);
  assert.equal(meetsEnglish('6.5',[{type:'TOEFL',score:'100'}]),null);
  assert.equal(meetsEnglish('6.5',[],'IELTS 7').meets,true);
  assert.equal(meetsEnglish('6.5',[],'TOEFL 90'),null);
  assert.equal(meetsEnglish('',[{type:'IELTS',score:'7'}]),null);
});
