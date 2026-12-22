import test from 'node:test';
import assert from 'node:assert/strict';
import {reloadOnce,conversionConflict} from '../src/shared/leadRecovery';
test('BUG-11 conversion conflict refreshes a stale lead and broken chunk reloads once',()=>{
 assert.equal(conversionConflict(409,'This student is already converted.'),true);
 assert.equal(conversionConflict(403,'Forbidden'),false);
 const memory=new Map<string,string>();
 const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v)};
 assert.equal(reloadOnce(storage,'/admin/leads/QA1'),true);
 assert.equal(reloadOnce(storage,'/admin/leads/QA1'),false);
});
