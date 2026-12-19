import test from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../server/lib/db.mjs';
import { knownProfile, saveAnswer, saveStudentProfile, validateStep } from '../server/routes/cases.mjs';

function simulate(t, fail = false) {
  const calls = [];
  const writes = {};
  const client = {
    async query(sql, args) {
      calls.push(sql.trim().split(/\s+/)[0]);
      if (sql.includes('SELECT normalized_phone')) return {rows:[{normalized_phone:null}]};
      if (sql.includes('FOR UPDATE')) return { rows: [
        { table_name: 'profiles', id: 'p', data: { user_id: 'u' } },
        { table_name: 'student_leads', id: 'l', data: { user_id: 'u', preferences: { referral: 'original' } } },
      ] };
      if (sql.includes('INSERT INTO')) {
        const [id, name, data] = args;
        if (fail && name === 'student_leads') throw new Error('lead write failed');
        writes[name] = JSON.parse(data);
        return { rows: [{ id, data: writes[name] }] };
      }
    },
    release() { calls.push('release'); },
  };
  t.mock.method(pool, 'connect', async () => client);
  return { calls, writes };
}

test('second write failure rolls back and leaves the in-memory lead unchanged', async t => {
  const { calls } = simulate(t, true);
  const lead = { id: 'l' };
  await assert.rejects(saveAnswer('u', lead, 'country', 'UK', {}), /lead write failed/);
  assert.deepEqual(calls.slice(-2), ['ROLLBACK', 'release']);
  assert.deepEqual(lead, { id: 'l' });
});

test('multiple destinations survive reload and preserve fresh lead preferences', async t => {
  const { calls, writes } = simulate(t);
  const answer = validateStep('country', 'UK, Canada and United Kingdom');
  await saveAnswer('u', { id: 'l' }, 'country', answer.value, {});
  assert.deepEqual(writes.student_leads.preferred_countries, ['UK', 'Canada']);
  assert.equal(writes.student_leads.preferences.referral, 'original');
  assert.equal(knownProfile(writes.profiles, null).country, 'UK, Canada');
  assert.deepEqual(calls.slice(-2), ['COMMIT', 'release']);
  assert.ok(validateStep('country', 'UK, UnknownLand').error);
});

test('home address and past degree cannot answer future study questions', () => {
  const facts = knownProfile({country:'India', bachelors_degree:'BTech'}, null);
  assert.equal(facts.country, '');
  assert.equal(facts.field, '');
  assert.ok(validateStep('target_degree', 'Results pending').error);
});

test('profile endpoint uses session identity and does not overwrite staff or referral data', async t => {
  const { writes } = simulate(t);
  const blank = Object.fromEntries(('tenth_grade_score twelfth_grade_score bachelors_degree bachelors_institution masters_degree masters_score masters_institution backlogs_history course_preferences preferred_intake study_budget student_notes first_name last_name phone country passport_number date_of_birth').split(' ').map(k => [k,null]));
  await saveStudentProfile({id:'u'}, {...blank, expected_updated_at:null, id:'foreign', user_id:'foreign', lead_source:'fake',
    assigned_counselor_id:'fake', whatsapp_verified:true, highest_qualification:'BTech', target_degree:'Masters',
    interested_countries:['UK'], test_scores:[], bachelors_score:'85%'});
  assert.equal(writes.profiles.id,'p');
  assert.equal(writes.profiles.user_id,'u');
  assert.equal(writes.profiles.whatsapp_verified,undefined);
  assert.equal(writes.student_leads.assigned_counselor_id,undefined);
  assert.equal(writes.student_leads.lead_source,undefined);
  assert.equal(writes.student_leads.preferences.referral,'original');
  assert.equal(writes.student_leads.academic_score,'85%');
  assert.equal(writes.student_leads.qualification_level,'Bachelors');
  assert.equal(writes.student_leads.preferences.target_degree,'Masters');
});

import { studentOtpPhone } from '../src/shared/studentOtpPhone.ts';

test('OTP preserves calling codes and refuses ambiguous or truncated input', () => {
  assert.equal(studentOtpPhone('9876543210'), '919876543210');
  assert.equal(studentOtpPhone('+91 98765 43210'), '919876543210');
  assert.equal(studentOtpPhone('+1 (416) 555-0123'), '14165550123');
  assert.equal(studentOtpPhone('+44 7700 900123'), '447700900123');
  for (const bad of ['+91 1234567890', '+1234567890123456', '++447700900123', '+6198765432', 'abc9876543210'])
    assert.equal(studentOtpPhone(bad), null);
});
