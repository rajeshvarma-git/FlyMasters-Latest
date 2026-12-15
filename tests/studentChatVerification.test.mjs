import test from 'node:test';
import assert from 'node:assert/strict';
import { hasVerifiedChatPhone, studentPortalAccess } from '../server/lib/studentChatVerification.mjs';

test('portal checks self-signups across source changes and fails closed on missing records', async () => {
  const check = async (...rows) => (await studentPortalAccess({ query: async () => ({ rows }) }, 'one')).required;
  const lead = source => ({ table_name: 'student_leads', data: { lead_source: source } });
  const profile = { table_name: 'profiles', data: { student_self_signup: true } };
  assert.equal(await check(), true);
  assert.equal(await check(lead('student_site')), true);
  assert.equal(await check(profile, lead('referral')), true);
  assert.equal(await check(lead('admin_created')), false);
  assert.equal(await check(profile, lead('student_site'), { table_name: 'profiles',
    data: { whatsapp_verified: true, whatsapp_number: '919876543210' } }, { table_name: 'case_conversations', data: { intake_complete: true } }), true);
});

test('a collected number does not substitute for WhatsApp verification', () => {
  assert.equal(hasVerifiedChatPhone({ phone: '9876543210', whatsapp_number: '919876543210' }, null), false);
  assert.equal(hasVerifiedChatPhone(null, null), false);
});

test('verified profile or linked lead permits returning students without another phone question', () => {
  const verified = { whatsapp_verified: true, whatsapp_number: '+91 98765 43210' };
  assert.equal(hasVerifiedChatPhone(verified, null), true);
  assert.equal(hasVerifiedChatPhone({ phone: '1111111111' }, verified), true);
});

test('verification cannot be borrowed from another record or a malformed number', () => {
  assert.equal(hasVerifiedChatPhone({ whatsapp_verified: true }, { whatsapp_number: '919876543210' }), false);
  assert.equal(hasVerifiedChatPhone({ whatsapp_verified: 'true', whatsapp_number: '919876543210' }, null), false);
  assert.equal(hasVerifiedChatPhone({ whatsapp_verified: true, whatsapp_number: '123' }, null), false);
});

// Exercise the actual intake selector used by chat, rather than a copied question list.
const { nextMissing } = await import('../server/routes/cases.mjs');

test('academic intake finishes without collecting a second phone number', () => {
  const answers = { country: 'UK', qualification: 'BTech', field: 'Computing', score: '80%', budget: '20 lakhs', target_degree: 'Masters', intake: 'September 2027' };
  assert.equal(nextMissing(answers), null);
  assert.equal(nextMissing({ ...answers, budget: '' }).key, 'budget');
  assert.equal(nextMissing({}).key, 'qualification');
});
