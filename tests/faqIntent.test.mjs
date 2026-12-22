import test from 'node:test';
import assert from 'node:assert/strict';
import {faqIntent} from '../server/lib/catalog/advisor.mjs';
test('D15 country and level do not divert document and process questions to catalogue',()=>{
  assert.equal(faqIntent('What documents are needed for UK Masters?'),true);
  assert.equal(faqIntent('How do I apply for UK Masters?'),true);
  assert.equal(faqIntent('List UK Masters universities for Computer Science'),false);
});
