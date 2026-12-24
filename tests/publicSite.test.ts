import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {filterUniversities,tidyUniversities} from '../src/portals/student/public/filterUniversities.ts';
import {destinations,destinationSlug,findDestination} from '../src/portals/student/public/facts.ts';

const rows=[
  {name:'Arizona State University',city:null,country:'USA'},
  {name:'University of Toronto',city:'Toronto',country:'Canada'},
  {name:'Universite de Montreal',city:'Montréal',country:'Canada'}
];
test('BUG-22 a university with no city never breaks the public search',()=>{
  assert.equal(filterUniversities(rows,'arizona','all').length,1);
  assert.doesNotThrow(()=>filterUniversities(rows,'d','all'));
  assert.equal(filterUniversities([{name:null,city:null,country:null}],'a','all').length,0);
});
test('public search accepts words in any order, accents and a country',()=>{
  assert.deepEqual(filterUniversities(rows,'toronto university','all').map(r=>r.name),['University of Toronto']);
  assert.deepEqual(filterUniversities(rows,'montreal','Canada').map(r=>r.name),['Universite de Montreal']);
  assert.equal(filterUniversities(rows,'toronto','USA').length,0);
});
test('quoted copies and blank names are shown once or not at all',()=>{
  const tidy=tidyUniversities([
    {name:"'Abilene Christian University'",city:"'Abilene, Texas'",country:'USA'},
    {name:'Abilene Christian University',city:'Abilene',country:'USA'},
    {name:"''",city:null,country:'USA'},{name:"Queen's University",city:'Kingston',country:'Canada'}]);
  assert.deepEqual(tidy.map(r=>r.name),['Abilene Christian University',"Queen's University"]);
});
test('BUG-19 every catalogue country has a working destination address',()=>{
  for(const country of destinations)assert.equal(findDestination(destinationSlug(country)),country);
  assert.equal(findDestination('united-states'),'USA');
  assert.equal(findDestination('uk'),'UK');
  assert.equal(findDestination('narnia'),undefined);
});
test('BUG-21, 23, 90, 94 public pages carry no debug panel, unsourced rank or wrong catalogue count',()=>{
  const S='src/portals/student/';
  assert.equal(existsSync(S+'components/AdminTestComponent.tsx'),false);
  const text=['pages/Index.tsx','pages/Universities.tsx','pages/Travel.tsx','components/Features.tsx','components/Enhanced3DFeatures.tsx','components/CompanyExperience.tsx'].map(f=>readFileSync(S+f,'utf8')).join('\n');
  assert.doesNotMatch(text,/Rank #|25\+ countries|30\+|Best Price Guarantee|Happy Travelers|Admin Access Debug|500\+/);
});
