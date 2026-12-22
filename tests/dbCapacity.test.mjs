import test from 'node:test';
import assert from 'node:assert/strict';
import {databaseBusy,busyResponse} from '../server/lib/dbCapacity.mjs';

test('database capacity returns a retryable 503 without driver details',()=>{
  assert.ok(databaseBusy({code:'53300'}));
  assert.ok(databaseBusy(new Error('timeout exceeded when trying to connect')));
  assert.equal(databaseBusy(new Error('invalid data')),false);
  const res={setHeader(key,value){this[key]=value},end(body){this.body=JSON.parse(body)}};
  busyResponse(res);
  assert.equal(res.statusCode,503);
  assert.equal(res['Retry-After'],'5');
  assert.match(res.body.error,/retry/i);
});
