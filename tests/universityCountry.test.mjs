import test from 'node:test';
import assert from 'node:assert/strict';
import {review} from '../scripts/university-country-review.mjs';
test('country review flags disagreements without guessing from names',()=>{
 const rows=[{name:'American College Dublin',country:'UK',country_code:'GB'},{name:'QA University',country:'UK',country_code:'CA'},{name:'QA University',country:'UK',country_code:'GB'}];
 assert.deepEqual(review(rows).map(row=>row.expected),['IE','CA']);
});
