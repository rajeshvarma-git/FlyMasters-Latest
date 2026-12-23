import test from 'node:test';
import assert from 'node:assert/strict';
import {staffEngaged} from '../server/lib/staffEngaged.mjs';
test('BUG-13 active staff or an actual reply suppresses automated handoff',()=>{
 const now=Date.now(),at=new Date(now-2000).toISOString();
 assert.equal(staffEngaged([{sender_role:'student'},{sender_role:'counselor',sent_at:at}],null,now),true);
 assert.equal(staffEngaged([],at,now),true);
 assert.equal(staffEngaged([{sender_role:'ai'}],new Date(now-3600000).toISOString(),now),false);
});
