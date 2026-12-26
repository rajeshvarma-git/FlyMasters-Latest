import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cardPlace,isNewStudent,stops} from './Guide.tsx';
import {moveTo,TIMES} from '../../../shared/lib/opening.ts';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');

test('the guide says what and why for every page in the menu',()=>{
  assert.equal(new Set(stops.map(stop=>stop.id)).size,stops.length);
  for(const stop of stops){
    assert.ok(stop.title&&stop.what&&stop.why,stop.id);
    assert.ok(stop.what.length<=120&&stop.why.length<=120,stop.id+' is short enough to read');
  }
  const menu=[...read('./StudentNavigation.tsx').matchAll(/\['([^']+)','([a-z]+)',\w+,/g)].map(found=>found[1]);
  for(const page of ['Courses','My list','Documents','Applications','Chat']){assert.ok(menu.includes(page));assert.ok(stops.some(stop=>stop.title===page&&stop.menu),page);}
});
test('only a new student gets the guide without asking; anyone can open it from Me',()=>{
  assert.equal(isNewStudent({apps:[],choices:0,approved:0}),true);
  for(const old of [{apps:[{}],choices:0,approved:0},{apps:[],choices:1,approved:0},{apps:[],choices:0,approved:2}])assert.equal(isNewStudent(old),false);
  assert.match(read('./Me.tsx'),/to="\/student\?guide=1"/);
});
test('the card stays off the lit part',()=>{
  assert.equal(cardPlace(null,800,300),'middle');
  assert.equal(cardPlace({left:0,top:80,width:300,height:160},800,300),'bottom');
  assert.equal(cardPlace({left:280,top:690,width:70,height:70},800,300),'top');
});
test('the logo opening is about three seconds and ends exactly on the page logo',()=>{
  assert.ok(TIMES.leave+TIMES.move<=3000);
  assert.ok(TIMES.give_up<=6000);
  assert.deepEqual(moveTo({left:50,top:300,width:300},{left:20,top:12,width:150}),{x:-30,y:-288,scale:.5});
  assert.match(read('../../../student-native.tsx'),/void playOpening\(\);\s*void initNative\(\);/);
  assert.doesNotMatch(read('../../../main.tsx'),/playOpening/,'the website opens at once');
});
