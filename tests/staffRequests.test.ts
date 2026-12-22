import test from 'node:test';
import assert from 'node:assert/strict';
import {staffRequest} from '../src/shared/lib/staffRequests.ts';

test('simultaneous staff JSON saves share one write, users and retries remain independent', async () => {
  let writes=0;
  const save=(user:string)=>staffRequest('/api/leads',{method:'PATCH',body:'{}'},user,async()=>new Response(String(++writes)));
  const results=await Promise.all([save('a'),save('a'),save('b')]);
  assert.deepEqual(await Promise.all(results.map(r=>r.text())),['1','1','2']);
  assert.equal(await (await save('a')).text(),'3');
});
