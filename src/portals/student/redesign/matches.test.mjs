import test from 'node:test';
import assert from 'node:assert/strict';
import {bandFor,bands} from './matches.mjs';
test('D6 groups explicit fit labels and keeps unrated catalogue results',()=>{
  assert.deepEqual(['safe','good_fit','stretch'].map(fit_band=>bandFor({fit_band})),bands);
  assert.equal(bandFor({country:'Canada',ranking:1}),'Unrated');
});
