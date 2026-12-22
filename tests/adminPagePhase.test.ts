import test from 'node:test';
import assert from 'node:assert/strict';
import {pagePhase} from '../src/portals/admin/lib/pagePhase';
test('Admin navigation waits for full state and only permits empty results after success',()=>{
  assert.equal(pagePhase(false,false,true,''),'loading');
  assert.equal(pagePhase(true,true,true,''),'ready');
  assert.equal(pagePhase(true,true,false,''),'loading');
  assert.equal(pagePhase(true,true,false,'offline'),'error');
  assert.equal(pagePhase(true,false,false,''),'ready');
});
