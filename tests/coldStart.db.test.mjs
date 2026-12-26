import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/k6/fixture.mjs';
import {databaseBusy,prepareConnections,warmPools} from '../server/lib/dbCapacity.mjs';

test('cold dashboard returns a safe retry when a required read waits too long',async()=>fixture(async({teams,pool,call})=>{
 const original=pool.query;
 pool.query=function(sql,...args){
   if(typeof sql==='string' && /FROM notifications/i.test(sql))return Promise.reject(Error('Connection terminated due to connection timeout'));
   return original.call(this,sql,...args);
 };
 try{
   for(const team of teams){
     const reply=await call(team.tokens.admin,'/api/state?view=dashboard');
     assert.equal(reply.status,503);
     assert.doesNotMatch(reply.text,/timeout/i);
   }
 }finally{pool.query=original}
}));
test('wrapped capacity errors remain retryable but ordinary failures do not',()=>{
 assert.equal(databaseBusy(new Error('Read failed',{cause:new Error('Connection terminated due to connection timeout')})),true);
 assert.equal(databaseBusy(new Error('Read failed',{cause:new Error('bad column')})),false);
});


test('warm-up respects smaller pool limits and releases every client even on failure', async () => {
  let opened = 0, released = 0;
  const pool = (max, fail = false) => ({
    options: {max},
    async connect() {
      opened++;
      return {
        async query() { if (fail) throw Error('offline'); },
        release() { released++; },
      };
    },
  });
  await warmPools(pool(3), pool(1));
  assert.equal(opened, 4);
  assert.equal(released, opened);
  await assert.rejects(warmPools(pool(1), pool(2, true)), /offline/);
  assert.equal(released, opened);
});

test('a failed warm-up is tried three times and then never stops the server from starting', async () => {
  let tries = 0;
  const warnings = [], waits = [];
  const busy = {options:{max:1},async connect(){tries++;throw Error('sorry, too many clients already')}};
  const options = {warn:message=>warnings.push(message),wait:async ms=>waits.push(ms)};
  assert.equal(await prepareConnections(busy,busy,options),false);
  assert.deepEqual([tries,warnings.length,waits],[3,3,[1000,2000]]);
  const fine = {options:{max:1},async connect(){return {async query(){},release(){}}}};
  assert.equal(await prepareConnections(fine,fine,options),true);
});
