import test from 'node:test';
import assert from 'node:assert/strict';
import {courseFacts,firstSubject,levelFor,levelName,meetsEnglish} from './courses.mjs';
test('A course shows only the facts it has',()=>{
  assert.deepEqual(courseFacts({fee_text:'CAD 28400',intakes:['January','September'],ielts:'6.5'}).map(f=>f.value),['CAD 28,400','January, September','IELTS 6.5']);
  assert.deepEqual(courseFacts({fee_text:null,intakes:null}),[]);
});
test('Fees keep their period and read well',async()=>{
  const {feeFact}=await import('./courses.mjs');
  const show=text=>{const fact=feeFact(text);return fact&&fact.label+': '+fact.value;};
  assert.equal(show('$24400 (Annual cost)'),'Fee a year: $24,400');
  assert.equal(show('$2470 (Per semester)'),'Fee: $2,470 per semester');
  assert.equal(show('AU$ 17500.00'),'Fee: AU$17,500');
  assert.equal(show("'$81500'"),'Fee: $81,500');
  assert.equal(show('CAD 28400'),'Fee: CAD 28,400');
  assert.equal(show("''"),null);
  assert.deepEqual(courseFacts({duration:'1 Years',intakes:['Mar/Aug']}).map(f=>f.value),['1 year','March, August']);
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
