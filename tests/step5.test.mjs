import test from 'node:test';
import assert from 'node:assert/strict';
import * as journey from '../src/shared/applicationJourney.ts';
import {applyApplicationStatus} from '../server/lib/applicationWorkflow.mjs';
import * as dates from '../src/shared/documentDue.mjs';
const sent = {status:'rejected', submitted_at:'2026-01-01'};
test('BUG-30 and BUG-65 default staff filters retain accepted offers and count only active rows',()=>{
  assert.deepEqual(['in_progress','offer_received','offer_accepted','rejected','withdrawn','enrolled'].filter(journey.activeApplication),
    ['in_progress','offer_received','offer_accepted']);
  assert.equal(journey.applicationFilter(null),'active');
  assert.equal(journey.applicationFilter('needs_review'),'needs_review');
  assert.equal(journey.applicationFilter('offer_received'),'offer_received');
});
test('BUG-81 reversing an unsuccessful outcome requires a fresh reason',()=>{
  assert.match(applyApplicationStatus(sent,'offer_received',{comments:'  '}).error,/reason/i);
  assert.equal(applyApplicationStatus(sent,'offer_received',{comments:'University corrected decision'}).next.status,'offer_received');
});
test('Offer dates use India calendar labels',()=>{
  assert.equal(dates.replyLabel('2027-01-08','2027-01-07'),'Reply by Fri 8 Jan');
  assert.equal(dates.replyLabel('2027-01-08','2027-01-10'),'2 days late');
  assert.equal(dates.replyLabel(null),'');
});
