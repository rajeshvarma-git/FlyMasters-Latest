import test from 'node:test';
import assert from 'node:assert/strict';
import { namedDestinations, matchDestinations, knownProfile, nextMissing, validateStep, intakeSummary, summaryKey } from '../server/routes/cases.mjs';

test('BTech completed and Masters intended remain distinct across profile and lead reads', () => {
  const profile = { highest_qualification: 'BTech', target_degree: 'Masters', degree_level: 'Masters' };
  const known = knownProfile(profile, { current_qualification: 'BTech' });
  assert.equal(known.qualification, 'BTech');
  assert.equal(known.target_degree, 'Masters');
  const leadOnly = knownProfile(null, { current_qualification: 'BTech', preferences: { target_degree: 'Masters' } });
  assert.equal(leadOnly.target_degree, 'Masters');
  assert.match(intakeSummary(known), /qualification: BTech/);
  assert.match(intakeSummary(known), /intended degree: Masters/);
});
test('ambiguous historical degree does not silently become a future preference', () => {
  const known = knownProfile({ degree_level: 'Bachelors' }, { qualification_level: 'Bachelors', current_qualification: 'BTech' });
  assert.equal(known.target_degree, '');
  assert.equal(nextMissing(known).key, 'target_degree');
});
test('the agreed sequence resumes from saved facts and excludes phone', () => {
  const known = {};
  const answers = { qualification: 'BTech', target_degree: 'Masters', country: 'UK', field: 'Computing', score: '80%', intake: 'September 2027', budget: 'INR 20 lakhs' };
  for (const [key, value] of Object.entries(answers)) {
    assert.equal(nextMissing(known).key, key);
    known[key] = value;
  }
  assert.equal(nextMissing(known), null);
  assert.equal(nextMissing({ ...known, intake: '' }).key, 'intake');
});
test('unknown study plans and pending results are answers, but invalid target levels are rejected', () => {
  for (const [key, value] of [['country','Not sure'],['score','Results pending'],['intake','Not decided'],['budget','Need guidance']]) {
    assert.equal(validateStep(key, value).value, value);
  }
  assert.equal(validateStep('target_degree', 'masters').value, 'Masters');
  assert.ok(validateStep('target_degree', '12th').error);
  assert.ok(validateStep('intake', 'September').error);
});
test('confirmation fingerprint changes when the intended degree or intake is edited', () => {
  const known = { qualification: 'BTech', target_degree: 'Masters', intake: 'September 2027' };
  assert.equal(summaryKey(known), summaryKey({ ...known }));
  assert.notEqual(summaryKey(known), summaryKey({ ...known, target_degree: 'Diploma' }));
  assert.notEqual(summaryKey(known), summaryKey({ ...known, intake: 'January 2028' }));
});

test('profile recommendations keep custom destinations without accepting unknown onboarding input', () => {
  const profile = { interested_countries: ['UK', 'United Kingdom', 'Portugal', 'Not sure'] };
  const lead = { preferred_countries: ['Canada'] };
  assert.deepEqual(matchDestinations(knownProfile(profile, lead), profile, lead), ['UK', 'Portugal']);
  assert.deepEqual(matchDestinations({country:'Not sure'}), []);
  assert.ok(validateStep('country', 'UnknownLand').error);
});

test('advisor recognizes complete country names and does not treat the pronoun us as USA', () => {
  assert.deepEqual(namedDestinations('Show us universities in the United Kingdom and New Zealand'), ['UK', 'New Zealand']);
  assert.deepEqual(namedDestinations('Compare US and Canada'), ['USA', 'Canada']);
});
