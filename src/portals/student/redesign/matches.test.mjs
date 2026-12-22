import test from 'node:test';
import assert from 'node:assert/strict';
import {bandFor,bands} from './matches.mjs';
test('D6 groups explicit fit labels and keeps unrated catalogue results',()=>{
  assert.deepEqual(['safe','good_fit','stretch'].map(fit_band=>bandFor({fit_band})),bands);
  assert.equal(bandFor({country:'Canada',ranking:1}),'Unrated');
});

import {suits} from './matches.mjs';
test('D7 filters only known level and intake values',()=>{
  const info={programs:[{degree_level:'Masters'}],intakes:[{period:'September 2027'}]};
  assert.ok(suits({},info,'Masters','Sep'));
  assert.ok(!suits({},info,'Bachelors','Sep'));
  assert.ok(!suits({},info,'Masters','Jan'));
  assert.ok(!suits({},null,'Masters',''));
  assert.ok(suits({},null,'',''));
});
