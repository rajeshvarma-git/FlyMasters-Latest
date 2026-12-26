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
test('Going back from an offer requires a reason; moving forward does not',()=>{
  for(const [from,to] of [['offer_accepted','rejected'],['offer_received','rejected'],['offer_accepted','offer_received'],['offer_accepted','withdrawn'],['offer_received','waitlisted']]){
    const app={status:from,submitted_at:'2026-01-01'};
    assert.match(applyApplicationStatus(app,to,{comments:' '}).error,/reason/i,from+' to '+to);
    assert.equal(applyApplicationStatus(app,to,{comments:'University wrote again'}).next.status,to);
  }
  for(const [from,to] of [['submitted_to_university','offer_received'],['offer_received','offer_accepted'],['submitted_to_university','rejected'],['offer_accepted','offer_accepted']])
    assert.equal(journey.decisionNeedsReason(from,to),false,from+' to '+to);
});
test('Offer dates use India calendar labels',()=>{
  assert.equal(dates.replyLabel('2027-01-08','2027-01-07'),'Reply by Fri 8 Jan');
  assert.equal(dates.replyLabel('2027-01-08','2027-01-10'),'2 days late');
  assert.equal(dates.replyLabel(null),'');
});
