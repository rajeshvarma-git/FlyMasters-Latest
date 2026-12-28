> Kept for history. Not current. Use the [client guide](../../delivery/client-guide.md) and the [architecture](../../ARCHITECTURE.md).

# Student architecture baseline v1.0

Agreed scope: student acquisition through applications and documents, including scoped staff handoff.
Source baseline: main cfd1a3a. Changes are developed on fix/chat-verification-first.

## Release policy

Develop and verify incremental commits on the branch. Do not deploy partial changes. Release one reviewed candidate only after the complete agreed acceptance suite, database checks, browser checks and owner acceptance. A defect discovered during development is fixed immediately with regression coverage. A scope or architecture change needs a recorded reason, affected contracts, data impact, test impact and decision. Do not silently change this baseline.

## Journey

Entry/referral -> signup -> shared chat -> WhatsApp verification -> guided discovery -> editable summary confirmation -> catalogue/preferences -> manually assigned staff -> applications -> document completion and submission tracking.

Returning users retain verified identity and resume saved progress. Account onboarding, CRM conversion and individual application status are separate state machines. A saved university is never a submitted application.

## Ownership

- Identity: verified WhatsApp number, stable account ID, referral attribution.
- Onboarding: server-owned question order, current field and confirmed summary signature.
- Profile: highest_qualification records completed education; target_degree records intended study. degree_level is a compatibility display field only after explicit target selection. Never infer a target from legacy mixed degree fields.
- Preferences: destination(s), subject, score with scale, intake and yearly budget with currency. Unknown answers are explicit, not missing data.
- Case conversation: one persisted thread for AI and assigned staff, web and WhatsApp. Messages use stable retry IDs.
- Applications: university/course/intake cases with controlled transitions.
- Documents: published applicability rules, activation, uploads, reviews and corrections.
- Notifications: per-recipient read/dismiss/snooze/resolved state, one count definition.

## Existing API boundaries

- POST /__auth: student authentication/signup implementation. New signup redirects to /chat.
- GET /api/whatsapp/verification-status: server verification status.
- POST /api/whatsapp/send-otp and /verify-otp: separate identity verification, not an academic chat answer.
- GET /api/case/me and POST /api/case/me/messages: shared case intake and conversation. Verified web identity required.
- GET /api/case/me/recommendations: currently country catalogue candidates, not proven course eligibility.
- Student profile currently uses the generic profiles and student_leads data API. Consolidation into a transactional backend profile write remains open.
- Existing shortlist/application/document APIs must be audited against the same permissions and lifecycle rules before release.

## Question order

1. Highest completed qualification.
2. Intended next qualification.
3. Destination.
4. Field of interest.
5. Score with percentage or GPA scale, or results pending.
6. Intake month/year, or not decided.
7. Annual tuition plus living budget with currency, or guidance requested.
8. Editable confirmation summary before catalogue output.

## Data and compatibility

Preserve historical data; do not bulk-map ambiguous old degree values to new targets. Request confirmation. Keep referrals and unrelated preferences when editing profile. Profile and lead writes must become atomic or have explicit reconciliation before acceptance. Revalidate all staff readers and document matchers; current work does not certify those paths.

## Release evidence

Run the workbook's 14 acceptance scenarios. Direct and referred signup, OTP failures, BTech/Masters separation, refresh at every step, summary edits, save failure/retry, two-branch manual assignment, preference/application separation, country checklist, notifications across devices, data isolation/deletion, mobile/performance, old-record migration and release rollback are required.

## Local implementation checkpoint

Verification-first commit: 11b8de0. Next checkpoint adds separated study fields, ordered questions, intake, confirmation/edit handling, removal of false resume wording, signup redirect and profile preference/source preservation.

Tests on 10 December 2026: 659 passed, 236 skipped, zero failures; production build passed with bundle-size warning. No live OTP, PostgreSQL-backed acceptance, browser acceptance or deployment has been certified. Release status HOLD.

## 13 December 2026 · implementation checkpoint

Release remains on hold. No acceptance ticks changed. Main was cfd1a3a at the start of this branch.

- S07 and S09 partial. Home country and past degree no longer answer destination and interest. Confirmation checks the displayed summary signature. Recheck historic completed conversations and cross-channel resume.
- S08 local implementation. POST /api/case/me/profile saves the signed-in student's allowed fields and lead in a transaction. Chat answer writes use the same transaction helper. Conversation advancement and external messages remain separate. Verify failure/retry and concurrent edits on PostgreSQL before acceptance.
- S11 partial. Chat parses multiple supported destinations, removes duplicate aliases and filters catalogue rows across the set. Check custom destinations and downstream document matching.
- S12 partial. The signup gate and active OTP handler accept Indian national numbers and explicit international prefixes with 11–15 digits. Shorter international numbers still need disambiguation from legacy Indian numbers. Test provider delivery and the other verification surfaces.
- S27 local run. 664 passed, 236 skipped, zero failed. Typecheck and build passed with a bundle size warning. Rollback tests use a simulated client. No live database, provider or browser acceptance.
- Next checks are T01–T06 with a disposable database and test WhatsApp recipient, then S10 staff readers and S13 referral handoff. S14–S26 still require review and implementation where missing. S28 remains blocked.

## 13 December 2026 · staff handoff checkpoint

| Item | Development evidence | Remaining acceptance |
| --- | --- | --- |
| S09 / S10 | Staff see completed education and intended study separately. The assigned caller can edit contact details, destinations and field from either calling workspace. Both use a scoped transaction. | Run tests/counselorCalling.db.test.mjs with TEST_DATABASE_URL. Verify student reload, reassignment during editing and denial across branches. |
| S13 | Admin can distinguish a submitted code, an attributed partner and an unavailable lookup. Lead updates without a branch change preserve the owning branch. | Repeat referral signup, OTP, conversion and partner dashboard checks with two branches. |
| S19 / S20 | Degree-specific checklist rules use explicit intended study. Unknown degree no longer defaults to Masters. | Verify UK template publication, activation, upload and correction in all three portals. |
| S27 | 671 passed, 236 skipped, zero failed. Typecheck and build passed with large chunks. See tests/studentHandoff.test.mjs for the simulated transaction checks. | Database, live OTP, browser and performance checks remain open. |

Release remains on hold. This checkpoint records development progress only.
