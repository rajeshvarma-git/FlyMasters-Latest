# FlyMasters student journey

**31 December 2026 · All 12 stages reviewed. Release on hold.** [Development 8b2855f](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/8b2855fa9b90fa6497f579ff272fa8031afa82c5) was 289 commits behind [main 6b1e372](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6b1e372aff67023e07fc9ca0808d8e74866b52ed). Development has only tracker changes since the common ancestor. All eight named implementation ticks stand.

- [x] Isolated suites · Development passed 1,138/1,138. Main passed 10/10 targeted signup, verification, switch and erasure tests. Zero skips. Node 20.20.2, disposable PostgreSQL 16.12 and simulated WhatsApp.
- [ ] Separate API checks · Four of eight routing cases failed on development. Both caller roles failed when Super Admin created the lead. Main passed eight of eight. See 08 for assignment and retry results.
- [ ] **Next · 08 routing** · Retest Super Admin creation in Hyderabad and Vizag with a telecaller and a counselor acting as caller. Pass when both stored branch IDs match the selection, unrelated callers are denied and retrying conversion leaves one student, one conversion event and no assigned counselor.
- [ ] Release · Main now allows test signup without a code. See 02 and 12. No live QA was performed. Client approval is pending. The manual register still shows 205 unrun checks per branch.

**30 December 2026 · All 12 stages reviewed. Release on hold.** [Development 746a856](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/746a856eed0c910703fde3ee749d9d2ea4f56b4a) was 287 commits behind [main 478cd41](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/478cd41c6412cafcc41a587f43a4cdda736e7309). Only this tracker changed on development since the common ancestor. Eight green ticks retain their named scope. Additional failures affect 06, 08, 10 and 11.

- [x] Local suites · Development passed 1,138/1,138. Main passed 10/10 across clientFeedback, staffQa27Dec.db and studentOtpFlow.db. Neither suite skipped tests. All comparisons used synthetic data and disposable PostgreSQL 16.12 with simulated OTP.
- [ ] Separate comparisons · Both Hyderabad and Vizag failed the same three [staff checks](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/478cd41c6412cafcc41a587f43a4cdda736e7309/tests/staffQa27Dec.db.test.mjs#L111-L160) on development. The original legacy-file test stopped because development lacks migration 029. The adapted checks omitted the absent trigger’s setup and teardown and retained the null-branch fixture and visibility assertions. Main passed all three in both branches.
- [ ] **Next · 08 routing** · Repeat Super Admin lead creation with an explicit branch and local caller in both cities. Pass when both stored records agree on the selected branch, the assigned caller can convert, an unrelated caller is denied, and a retry leaves one student awaiting manual counselor assignment.
- [ ] Live QA · [Main’s issue list](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/478cd41c6412cafcc41a587f43a4cdda736e7309/docs/delivery/ISSUES.md#L246-L260) reports #123 and #124 live. Its [master tracker](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/478cd41c6412cafcc41a587f43a4cdda736e7309/docs/delivery/MASTER-TRACKER.md) names #123. No live build, device or provider check here. Verified restore and client approval remain outstanding.

**29 December 2026 · All 12 stages reviewed. Release on hold.** [Development 7c356b3](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/7c356b3f178c97f0984566b7cc709ecd5d36f0d8) was 280 commits behind [main cb28dba](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/cb28dba780ccb664b9983bee228143fffee21b3e). Only this tracker differed on the development side. Eight green ticks retain their named scope. New amber findings affect 01, 04 and 05.

- [x] Isolated tests · Development passed 1,138/1,138 on PostgreSQL 16.12. Main passed 40/40 in studentOtpFlow.db and leadAssignmentAuthz.db. Neither run skipped tests. Additional API checks used synthetic students and simulated OTP.
- [ ] **Next · Converted signup** · In Hyderabad and Vizag, repeat first signup in a browser on one isolated candidate with and without a counselor. Pass when OTP verifies ownership, both “2025” and “Not sure” work in separate cases, and the dashboard reloads with one account, the original case, chat and unchanged assignment.
- [ ] BUG-116 remains open. [Development still expects former callers to receive chat](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/7c356b3f178c97f0984566b7cc709ecd5d36f0d8/tests/leadAssignmentAuthz.db.test.mjs#L707). No new live QA. Real OTP, device checks and verified restore remain pending. Client approval is separate and outstanding.

**28 December 2026 · All 12 stages reviewed.** Development [95b4df3](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/95b4df36b8f098e8dac13baa671ca16bee23f36d) was 276 commits behind main [4458ecd](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/4458ecd06061d1b9e24f3f2cd7cb05137a36805d). Only the tracker differed from the shared ancestor on development. All eight named implementation ticks stand. Stages 04 and 11 have additional failures against [PR #121](https://github.com/rajeshvarma-git/FlyMasters-Latest/pull/121).

- [x] Branch suite · 1,138 passed, zero failed or skipped on Node 20.20.2 and isolated PostgreSQL 16.12. GitHub checks passed for [development](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/52051241163) and [main](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/52085550264).
- [ ] Separate local checks · Reproduced BUG-158, BUG-33, BUG-96 and all three BUG-116 handoff failures. See 04 and 11 for the new comparisons. No external messages sent.
- [ ] **Next · BUG-116** · Recheck all three handoff paths in Hyderabad and Vizag on the same isolated candidate. Pass when former callers retain only the permitted summary and their own call history, cannot read or send student chat, and the assigned counselor retains the conversation.
- [ ] Release on hold · [Main’s test log](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/4458ecd06061d1b9e24f3f2cd7cb05137a36805d/docs/delivery/TEST-LOG.md) records a two-branch BUG-96 pass at eae0e3d. That result applies to a different build. Live OTP, device checks, a verified restore and client approval remain open. No new live QA in this review.

**27 December 2026 · All 12 stages reviewed.** Development [6914f28](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6914f28a4deb0d10291a41a30ba8d90c05ff5d81) was 273 commits behind main [eae0e3d](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/eae0e3dc2b466e79ee09ee7b3044569c90da55a4). Its only unique commit updated this tracker. Eight green ticks still cover their named operations. New amber findings affect 03, 04 and 10. Post-handoff access failed in 08 and 11. Release remains on hold.

- [x] Branch suite · 1,138/1,138 passed locally with zero skips on Node 20.20.2 and disposable PostgreSQL 16.12. Installed pgcrypto before starting two workers. GitHub checks passed on [development](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51890801902) and [main](https://github.com/rajeshvarma-git/FlyMasters-Latest/actions/runs/51969656205).
- [ ] Additional checks · The branch tests expect the older handoff behavior. Adding [main’s privacy assertions](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/tests/leadAssignmentAuthz.db.test.mjs) to the isolated branch test produced 36 passes and three failures. These results and the other comparisons below are separate from the branch suite.
- [ ] **Next · BUG-116** · Repeat the handoff on one isolated candidate in Hyderabad and Vizag. Pass when the former caller sees only permitted history and summary, cannot read or send student chat, and the assigned counselor retains the conversation. Cover a telecaller, a counselor calling and exceptional conversion.
- [ ] Live QA · [Reported checks on other revisions](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/docs/delivery/TEST-LOG.md) do not establish acceptance here. The manual register still has 205 unrun checks per branch. Converted-lead signup with real OTP, phone tests and cross-device alerts remain open. [Release blockers](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/docs/delivery/ISSUES.md) include unverified recovery, legacy records without a branch, duplicate US universities, missing country checklists and pending client privacy and terms approval. Client sign-off is separate.

**26 December 2026 · All 12 stages reviewed.** Before this tracker edit, development [a0c0a24](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/a0c0a247469cc7bff5690010ac38888dd9b288d2) was 179 commits behind main [648c4b6](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/648c4b6e6250cf3a50cab9abc0b3826b4b9bd881) with no unique commits. Eight named implementation ticks remain green. Stages 02, 08, 11 and 12 remain partial.

- [x] Development only · Node 20.20.2 and isolated PostgreSQL 16.12 passed 1,138/1,138 with no skips using `scripts/test.mjs` and pgcrypto installed before the two workers started. Typecheck and both builds passed with Vite import warnings. GitHub returned no push or pull request runs for this development SHA. The successful Code checks run was on main.
- [ ] Live QA · The [manual register](https://docs.google.com/spreadsheets/d/14R-5D2cFen2Tw8jNMDJ_lUcOFdkrj13FY5jSxQh0hP4/edit?usp=drivesdk) still shows 205 unrun checks per branch. Real OTP, browser handoff, cross-device alerts and the earlier profile timeout under load need verification. No client sign-off recorded.
- [ ] Next · The [release checklist on main](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/648c4b6e6250cf3a50cab9abc0b3826b4b9bd881/docs/delivery/GO-NO-GO.md) puts recovery first. Pass when a dated backup with a recorded ID restores in isolation and both student records and their linked files in `app_storage` reconcile. Keep release on hold.

**Admin rollout · LAUNCH-A.** Admin access defaults to assigned branches. Super Admin stays global. Before deploying to an environment with global Admin access, set `ADMIN_ALL_BRANCHES=true` on the application service to preserve that access temporarily. Leave it off in already scoped environments. In Super Admin → Users → Admin branch coverage, review every account, assign explicit memberships and confirm zero missing with the owner. After approval remove the override, restart and verify both branches. An unassigned scoped Admin can lose access. The former enforcement setting has no effect.


**21 Dec 2026 · LAUNCH-A (development only).** Branch access, reminders, staff mobile and APK workflow changes. Local Node 20 suite passed 1,134/1,134. Visual 360 px QA, signed artifact and live timings pending. [Evidence](delivery/evidence.md#launch-a).

**21 December 2026 · JOURNEY-2b CSP · 4585afd.** Counselor document preview, Finance invoices and public video embeds built. Node 20 focused checks passed 20/20. Visible browser, production reporting and owner approval pending.

**21 December 2026 · JOURNEY-2 review and 2b · 51a530e, b4e26ed, a8a0d41.** Node 20 and PostgreSQL passed 1,127/1,127. Search took 332 ms on 190,000 synthetic rows. Shared connections, login credit, import cleanup, advisor filters, session headers, CSP, university pagination and profile scroll changes built on dev. Browser, device and owner acceptance pending.

**21 December 2026 · JOURNEY-2 · 49afb43.** Phone and email sign-in, WhatsApp verification, guided resume, referral continuity and device sign-out tested locally with synthetic accounts. Super Admin diagnostics and catalogue maintenance built in 69cb6b7, 94ba5b8 and d2cbd98. Real phones, hosted Sentry and client acceptance remain pending.

**21 December 2026 · All 12 stages reviewed at [6f92e37](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/6f92e374ea8c3cca475fabde331eb2f79c58858e) against main [200b2f4](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/200b2f469c75a85c6a984e8f7eb35b391dcc7e60).** Development was four commits ahead and none behind. Eight implementation ticks unchanged. Stages 02, 08, 11 and 12 remain partial.

- [x] Local verification · Node 20.20.2 and disposable PostgreSQL 16.12 passed 1,099/1,099 with zero skips. Two workers ran after pgcrypto was installed once. Typecheck, web and student builds passed with Vite import warnings. Five separate backup tests passed with mocks.
- [ ] Acceptance · GitHub returned no push or pull request runs for either head. The manual register still lists 205 unrun checks per branch. No new live QA or client approval. The earlier local walkthrough and owner-reported catalogue verification have separate scopes.
- [ ] Next · Verify [OPS-A on isolated staging](delivery/environments.md) before JOURNEY-2. Pass when the reviewed build reports healthy and ready against the staging database, refuses a second recipient and records a simulated fault with a matching reference and no personal data.

**21 December 2026 · OPS-A review · fb062f1.** Production accepts missing markers with a warning. Staging and previews require a staging marker. Separate reporting projects, scrubbed errors, endpoint traces and 5xx/network references built. Hosted and device checks pending. [Deployment order](delivery/environments.md)

**21 December 2026 · OPS-A · 7617468.** All portals and student Android. Request references, restricted monitoring, readiness, staging checks and encrypted backup job built. Hosted configuration, restore rehearsal, browser/device QA and owner sign-off pending. JOURNEY-3 verified in production per owner report. [Evidence](delivery/evidence.md#ops-a)

**20 December 2026 · STORE-1 deletion · 9a9d2ae.** Profile confirmation, public phone OTP, session revocation, Super Admin queue and erasure built and locally tested in both branches. [QA evidence](delivery/evidence.md#student-erasure). Browser, device, provider delivery and client acceptance pending. Retention wording review is non-blocking.

**20 December 2026 · AI-1 and STORE-1 · 08fbafe.** Catalogue answers, case chat refresh, Nexus folder filtering, counselor document labels, reviewer demo and deletion requests built and locally tested. [Evidence and release holds](delivery/evidence.md#ai-1-and-store-1). Signing secrets, erasure policy, client copy, browser, device and client acceptance pending.

**20 December 2026 · JOURNEY-1 edge checks · 3ed53c0.** [50/50 focused tests](delivery/evidence.md#journey-1-edge-checks) passed with Hyderabad and Vizag fixtures. Visible profile and remaining browser checks still open.

**20 December 2026 · JOURNEY-1 browser · 3c8944f.** Hyderabad and Vizag reached offer accepted with one shared document at 100%. Branch employee visibility fixed and retested. Profile retry and full acceptance pending. [Browser evidence](delivery/evidence.md#journey-1-browser)

**20 December 2026 · JOURNEY-1 · ece48d7.** Catalogue, Documents setup, Checklist builder, Shortlists and Applications updated. Local checks passed. Browser and client checks pending. [Evidence](delivery/evidence.md#journey-1)

**20 December 2026 · HIST10–11 · 0af3317.** Case chat, student records and staff history — acting roles and Messages totals built and tested locally in both branches. Browser verification and client approval pending. [Evidence](delivery/evidence.md#case-message-roles)

**20 December 2026 · HIST7–9 · fa326f3.** Counselor conversion archive and rate, calling alerts and notification cleanup built and tested locally. Browser and client checks pending. [Evidence](delivery/evidence.md#conversion-archive)

**20 December 2026 · HIST1–6 · de21b39.** Leads, Students, Telecallers and Counselors — actor timelines, caller archive, conversion credit and case chat totals built and tested locally. Browser verification and client approval pending. [Evidence](delivery/evidence.md#lead-history)


**20 December 2026 · CAT7 · Development 4ab48dd.** [Local read benchmarks and workbook checks](delivery/evidence.md#cat7). Pending full 707-file reconciliation on a local copy, visible browser verification and client approval. Hold production imports.

**20 December 2026 · Catalogue v2 · Development 231f2e9.** Historical import checklist superseded by the 21 December JOURNEY-3 verification.

**20 December 2026 · FIX-C1–C5 · Development only.** [Node 20 and chat regression evidence](delivery/evidence.md#counselor-and-chat-fixes). Retest counselor state, consecutive questions, one open callback within 24 hours and Admin labels after review. Browser and client acceptance pending.


**20 December 2026 · All 12 stages reviewed at [b93be96](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/b93be96277261b3ca1aa46e5c9be4b4eb0ba5d57).** Both branches pointed to this revision before the tracker edit. The older handoff note about keeping AUTH off main is stale. Branch parity does not establish deployment.

- [x] Local PostgreSQL 16.12 · The documented two-worker run and a separate serial run each passed 990/990 with zero skips. Typecheck and web build passed. GitHub returned no push or pull request runs for this SHA.
- [ ] Test setup · A separate four-worker run on an empty database hit a concurrent pgcrypto installation conflict in 001_baseline.sql before counselorConversationScope.db could run. With pgcrypto installed once before workers started, all 990 passed at four workers with zero skips. The failed run stopped that test file at setup. It recorded 968 passes and one file failure.
- [ ] Acceptance · The [manual register](https://docs.google.com/spreadsheets/d/14R-5D2cFen2Tw8jNMDJ_lUcOFdkrj13FY5jSxQh0hP4/edit) shows 205 unrun checks per branch. The earlier 38/38 headless run covers cb68cc7 only. No new live QA, device or owner sign-off.
- [ ] Next · T01, T02 and T04 on an approved isolated candidate. Pass when direct and referred signup each produce one linked case, wrong and expired codes keep the dashboard locked, a valid resend has a signed delivery receipt, and refresh resumes the same thread with the correct referral state.

**19 December 2026 · Tabs and student mobile follow-up.** [T1–T2 and M1–M7](delivery/evidence.md#tabs-and-mobile) on development. Staff logins are independent per tab. Local a2ffbe5 passed 990/990, typecheck and build. Debug APK signature verified. Android retest, authenticated browser verification and client sign-off remain pending.


**19 December 2026 · AUTH A1–A13 on development.** [Identity and access evidence](delivery/evidence.md#auth-validation) covers registration, contact ownership, sign-in limits and staff name visibility. Local PostgreSQL 986/986, typecheck and build passed at implementation 3f13dee. Browser verification, real delivery and client acceptance remain pending.


**19 December 2026 · R4 development through 3e90c40.** Local regression 980/980, typecheck and web build passed. Student Android debug package built. Visible phone, cross-tab and live Android journeys pending. Release on hold. See [R4 evidence](delivery/evidence.md#r4-local-checks).


- [ ] 19 December 2026 · F1–F3 and D1 · Verify partner name and permitted stage only, library activation, picker identity and the student journey after cleanup in both branches. Visible acceptance pending.

- [ ] S1–S7 · Verify the simplified menus, legacy staff redirects, cold-lead alert removal, conversion names and currency display in both branches. [Status report](delivery/feature-status.md).

- [ ] 18 December 2026 · cdc7aca · Check saved academics, required document totals, one initial state request, single-click tabs and [role badges](delivery/feature-status.md) with HR on and off. No browser sign-off yet.

- [ ] 18 December 2026 · R3 items 5–21 · dc93db5 · [Development evidence](delivery/evidence.md). Run visible T08–T10 in Hyderabad and Vizag. Compare scoped rosters, document review, dashboard actions, reminders and OTP-only delivery.

- [ ] 18 December 2026 · R3 development 9b48421 · Verify T08/T09 visibly in both branches after counselor-only approval, audited waivers, unified progress and academic edits. Confirm Railway timings separately.
- [ ] 18 December 2026 · R2 fb20f80 · S18 · Three ranked choices, consent, one application start, document checks, staff withdrawal and tracking through offer acceptance verified locally in Hyderabad and Vizag fixtures. Ready for visible browser check. Acceptance pending.
- [ ] 18 December 2026 · R1 e83f162 · S19–S20 · UK Masters targeting, locked requirements, replacement history and approved progress verified in isolated Hyderabad and Vizag tests. Ready for visible browser check. Acceptance pending.
**18 December 2026 · Visible development verification blocked at e3f7bae**

- [x] Local build and fixture checks passed for Hyderabad and Vizag with 19 synthetic accounts and 30 leads. App and database stopped after the attempt.
- [ ] Browser permissions denied the loopback origin before login. Zero visible portal sessions verified. Repeat role routing, profile refresh, notification counts and cross-branch checks after access is allowed. Prior automated evidence remains separate.

**18 December 2026 | [Dashboard read safety](delivery/evidence.md#dashboard-read-safety) | [1dd5204](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/1dd5204) | Development only**

- [x] Two concurrent counselors kept their own student records and alerts. Refreshing the tested dashboards left the shared chat profile, accounts, shortlists and WhatsApp routing unchanged.
- [x] A student received one alert per counselor message or shortlist addition. Two concurrent messages to one counselor produced one unread alert with a count of two. Marking alerts read left the other recipient’s alerts unchanged.
- [x] Synthetic Ameerpet and Kompally handler checks and Hyderabad and Vizag regressions passed. The full local suite passed 966/966 with zero skips. Typecheck and build passed.
- [x] A promoted counselor kept the same login. A partial edit retained the phone number. Ambiguous profile links rolled back the edit.
- [ ] Keep live counselor testing on hold. Verify prior shared profile values against a trusted snapshot and repeat simultaneous refresh, edit and dismissal in isolated visible browsers. Admin branch enforcement remains unchanged.

**17 December 2026 | [Production audit](delivery/evidence.md#production-audit) | ee34431 | Release on hold**

- [x] Visible Chrome ran 22 read-only checks. 21 passed, including 12 signed-out redirects. LIVE-22 failed on staff sign-in contrast.
- [x] UX-01 corrected in development at b317a0a. Prompt contrast improved from 3.88:1 to 7.19:1. Seven focused tests passed.
- [ ] Retest the deployed prompt at 390 × 844 and 1280 × 800 with keyboard focus after an authorized release.
- [ ] ENV-01 and AUTH-01 blocked 164 checks (38 original, 120 extended, six persona). Verify isolation and role sessions before any live workflow run.
- [ ] The later read-only review confirmed three [QA174a59 assignments](delivery/qa-account-register.md). Five logins verified on 18 December. Still check AmeNext retry history and duplicate counts, KomLead sign-in warning and source labels.

**17 December 2026 | [Isolated browser evidence](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/fix/student-atomic-intake/docs/delivery/browser-qa-cb68cc7.md) | 38/38 passed in one headless desktop run**

- [x] Staff 6/6, handoff 6/6, documents 7/7, signup 6/6, conversion 6/6 and access removal 7/7. Simulated OTP. No failures, blocks or skips in the completed run.
- [ ] Repeat visibly and on mobile. Complete the full Vizag lifecycle, direct Admin creation, transfer UI, partner referrals, multi-branch Admin and counselor calling combinations.
- [ ] Review the post-logout access token window. Verify real OTP delivery separately. Production workflow QA and client acceptance remain open.

**17 December 2026 | Phase 3 | Stages 05 and 06 | [c8748c2](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c8748c2)**

- [x] Hyderabad and Vizag, three synthetic journeys each. The active UK and Canadian Masters programs matching the chosen subject appeared ahead of a country-only suggestion. Excluded an inactive school, an unrelated country and a partial country name. Inactive, wrong-level and wrong-country courses did not qualify as subject matches.
- [x] Simultaneous saves returned one favorite. Rank three, reload, reject stale and duplicate orders, remove and save again. No application or counselor shortlist was created by ranking.
- [x] Home Admin, multi-branch Admin, Super Admin, home Branch Head and assigned caller read the student order. Out-of-scope staff were denied. After conversion the current counselor retained access and the former caller lost it unless also assigned as counselor.
- [ ] Repeat in a visible browser. Confirm eligibility, affordability and intake against verified course information. T08 application starts remain separate. No production changes.

**17 December 2026 | Phase 2 | Stage 04 | [c20a3a3](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/c20a3a3)**

- [x] T06 in Hyderabad and Vizag. Each branch exercised a telecaller and counselors making calls, a stale student form, two competing saves, two identical retries, a failed second write and recovery. The student and home Admin saw the winning choice. The other branch's ordinary Admin could not see the case.
- [x] Direct and partner journeys retained one profile and lead per student. Repeated destination entries collapsed to UK and Canada. Completed BTech and intended Masters remained separate. Profile retries added no chat messages.
- [ ] Verify mobile and desktop conflict messages and recovery after an actual lost response. Repeat staff and student refresh on the same candidate. T13 remains open for historical counts, old links and restore rehearsal. No production data was used.

**17 December 2026 | Phase 1 | [4c93048](https://github.com/rajeshvarma-git/FlyMasters-Latest/commit/4c93048)**

- [x] Hyderabad and Vizag each passed two direct signups and one partner signup through conversion via local HTTP. Case-insensitive signup retries were rejected. Each journey retained one profile and lead, the same conversation and the expected referral visibility.
- [x] Simulated WhatsApp delivery, failed send, wrong and expired codes, resend and verification retries. Protected student data stayed locked before verification and during intake. Both referred students signed back in at each question, edited UK to Canada and confirmed only the revised summary.
- [x] Admin source label tests preserve manual origin after account linking. Partner checks found one captured referral per referred case and none for direct signup. The unrelated partner saw none of these cases.
- [ ] T01-T05 acceptance remains open. Use an approved test browser and provider to check direct links, interrupted OTP, mobile refresh, two tabs, manual labels across screens and a signed receipt for one real test code. No production or live delivery in this run.

[Current work order](delivery/README.md) · [Shared portal diagrams](delivery/client-guide.md) · [Scope and acceptance scenarios](delivery/requirements.md) · [Dated verification](delivery/evidence.md)

Blue shows the plan. Green ticks cover only the named implementation. Amber means partial work. Grey means review pending. No tick grants release approval.

```mermaid
flowchart TD
  A0["01 · Entry and signup"]:::plan --> B0["✓ Direct and referred entry"]:::done
  B0 --> Check01["Converted student signup fails before OTP"]:::partial --> A1
  A1["02 · WhatsApp"]:::plan --> B1["Development requires OTP · live check pending"]:::partial
  B1 --> A2
  A2["03 · Guided chat"]:::plan --> B2["✓ Separate degrees and latest summary"]:::done
  B2 --> Check03["English test validation failed"]:::partial --> A3
  A3["04 · Profile and CRM"]:::plan --> B3["✓ Atomic save and stale edit protection"]:::done
  B3 --> Check04["Budget and note display failed · marks require a country"]:::partial --> A4
  A4["05 · Course matches"]:::plan --> B4["✓ Destination, degree and subject"]:::done
  B4 --> Check05["Advisor treats Not sure as a country"]:::partial --> A5
  A5["06 · My preferences"]:::plan --> B5["✓ Save once, rank and share"]:::done
  B5 --> Caller["08a · Manager assigns a telecaller or a counselor as caller"]:::partial
  Caller --> Check08["Super Admin lead saved to the wrong branch"]:::partial --> A6
  A6["07 · Conversion"]:::plan --> B6["✓ Conversion and rollback"]:::done
  B6 --> A7
  B5 -. Super Admin exception .-> Exception["Direct conversion or preselection · acceptance pending"]:::partial
  Exception --> A7
  A7["08b · Assign one counselor"]:::plan --> B7["Assignment passed · former caller access failed"]:::partial
  B7 -. Suggestions .-> Check06["Counselor course suggestions duplicated"]:::partial
  B7 --> A8
  A8["09 · Applications"]:::plan --> B8["✓ Consent and atomic start"]:::done
  B8 --> A9
  A9["10 · Documents"]:::plan --> B9["✓ Scoped review, replacement history and former-owner denial"]:::done
  B9 --> Check10["Group request missing · older file hidden from Branch Head"]:::partial --> A10
  A10["11 · Tracking"]:::plan --> B10["Chat privacy, reminders and quiet hours failed"]:::partial
  B10 --> A11
  A11["12 · Release"]:::plan --> B11["Hold · recovery, QA and approval pending"]:::partial
  classDef plan fill:#1460cb,color:#fff,stroke:#104ea1
  classDef done fill:#dcfce7,color:#14532d,stroke:#16a34a
  classDef partial fill:#fff1ce,color:#78350f,stroke:#d97706
  classDef review fill:#f1f5f9,color:#334155,stroke:#94a3b8
  linkStyle default stroke:#2563eb,stroke-width:3px
```

## 17 December 2026 · Scope review

The source workbook confirms 28 tasks and 14 acceptance scenarios. The owner allows exceptional direct conversion and preselection. Verify the alert and audit separately before acceptance. Keep the existing implementation colors. Next run T01, T02 and T04 on a single approved test candidate. The later T07 walkthrough remains open. See the [ordered plan](delivery/README.md) and [cross-portal checklist](delivery/cross-portal-checklist.md).

## How to confirm a change

1. Compare the branch with main. List the changed screen, API, storage and every portal using them.
2. Test one successful action, one denied action and a retry. Check both the sending and receiving portal after refresh. For shared alerts, check Admin, Telecaller and Counselor together.
3. Run the existing suite on disposable PostgreSQL 16, typecheck and build. Record failures and skips. Keep browser, provider and owner approval separate.

## Next verification · 02

On 13 December 2026 the Railway production service reported main cfd1a3a and a successful database health check. Its WhatsApp status reported outbound settings present, appSecretSet false and webhookReady false. The credentials flag only checks configuration. The production handler rejects unsigned or unverifiable callbacks. No live OTP was sent in this check.

Verify the intended environment and revision. Have the operator configure WHATSAPP_APP_SECRET securely, check the webhook verify token and confirm Meta subscribes to messages at /api/whatsapp/webhook. On a test deployment of the student branch, use an approved test account and number. Pass when one real code arrives, the matching provider ID gets a signed delivered or read receipt, verification opens chat once, and refresh retains verification and answers. Measure phone arrival separately from API response time. Check a staff reply in both directions.

## Local timing check · 02–03

Run tests/studentOtpFlow.db.test.mjs with TEST_DATABASE_URL pointing at disposable PostgreSQL 16 and FM_OTP_BENCH=1000. The test uses HTTP and simulated Meta responses. It seeds 1,000 unrelated rows each for profiles, leads and verifications. One warm-up journey is excluded. Median milliseconds over 12 sequential signups compared with 6c7c9e6 follow.

| Request | Before | After |
|---|---:|---:|
| Signup |36.9|38.2|
| Verification status |6.5|2.9|
| Request code |8.9|4.1|
| Verify code |27.7|11.1|
| Chat load or reload |8.2|7.9|
| Chat answer or confirmation |10.7|11.3|

The improvement is concentrated in OTP processing. The sample excludes browser rendering, network and provider latency, concurrent load and real catalogue data. Signup and chat improvements remain unproven. The build still warns about a large App bundle.

### Branch isolation and access review · S16–S17 · ef5954f

- [x] Reproduced the other-branch identity leak before the fix. Scoped staff reads now use actual leads and restrict student directory entries to the visible cases. Global access retains legacy signup recovery. Signup and branch choice invalidate the local staff cache.
- [x] Disposable PostgreSQL, signed-in HTTP journeys with simulated WhatsApp in Hyderabad and Vizag. Telecaller to A, A to A and A to B passed in both directions with cache disabled and with a four-second cache, including expiry. Checked user ID and email, one app case, no extra SQL case, one conversion audit on retry, one owner, preserved chat, denied other-branch assignment and stale retry. Super Admin and a two-branch Admin retained access. Verified removal and restoration using the same Admin session and two audit entries.
- [x] Final PostgreSQL suite 955 passed, zero skipped. Typecheck and build passed with the existing chunk warning.
- [ ] Browser sign-off and production configuration remain unverified. No production reads, backfill, merge or deletion of existing duplicates. Review suspected existing duplicates separately by identity, branch, activity and canonical record before approving any repairs.

**Current controls.** Admins are scoped by default. ADMIN_ALL_BRANCHES=true explicitly grants global branch visibility. Super Admin remains global. Branch Head, Counselor, Telecaller and Accountant are always branch-limited with separate role and ownership checks. Student and partner access use their own identity and referral rules. Super Admin manages Admin and Branch Head memberships. Admin can manage ordinary staff only within permitted scope. Branch Heads cannot change memberships through the staff branch endpoint. Creation records user.create and changes record user.branches in Controls & activity. Continuous monitoring of every read was not established.

**Membership controls and future work**

- [x] Super Admin membership editor (development d39fd7f). Users supports creation, primary branch selection, multi-branch changes and removal with at least one active branch retained. Edits require a reason and record before/after membership in Branch history. Includes enforcement and coverage warnings. Synthetic Hyderabad and Vizag checks passed for Super Admin, Admin, Branch Head, Counselor, Telecaller and Accountant, including conflicting edits and audit rollback. Full suite 956/956, typecheck and build passed.
- [ ] Verify the editor, branch history and role restrictions in a visible browser for both branches. Review Admin coverage before enabling enforcement. Review existing assignments separately because membership changes do not transfer work.
- [x] Development b8617e5 · Leads → Cross-branch search. Branch-scoped Admins can check exact phone, email or student ID outside assigned branches. One masked result, branch and status only. Ambiguous matches require review. Ten valid lookups per minute per account. No case creation or edit. Global users keep ordinary access.
- [x] Case-specific read access with a reason and Super Admin decision. Approval lasts 24 hours, revocable. Only masked identity, stage, status and study preferences are returned. No notes, contact details, documents or reassignment. Audit records lookups, decisions, reads and expiry (recorded on next access check). One inbox entry per affected manager per decision or request. Synthetic Hyderabad and Vizag database checks passed including retries, revocation and expiry.
- [ ] Visible browser acceptance for both branches, including inbox delivery, masked results, approval, denial, expiry and revocation. Review the 24-hour and 10/minute defaults before rollout.
- [x] Formal Admin transfer requests · development d5686fb. Use Transfer work or the employee panel, select one source branch, cases, destination and eligible receiver, and give a reason. Super Admin reviews in Controls → Approvals. Leads go to an active caller (including a counselor calling), students to one active counselor. Existing Super Admin direct authority remains. Decline and resubmit older requests missing explicit branch details.
- [x] Synthetic Hyderabad ↔ Vizag HTTP and database tests cover both directions for leads and students. Checked Admin, multi-branch Admin, Super Admin, Branch Head, Telecaller, Counselor, Student checklist access, Accountant payments and Partner referrals. Checked conflicting approvals, pending duplicates, suspended receivers, audit rollback, linked records and distinct inbox recipients. Full suite 958/958. After final reversal and alert changes, 31/31 focused checks passed including reversal and repeated undo. Typecheck and build passed. No production changes.
- [ ] Visible browser acceptance on both branches for the transfer page, staff panel, approval decisions, history, inbox counts, linked chat and document access, and stale pages after refresh. Verify formal reversal and legacy requests in the UI.
- [x] Temporary branch coverage · development a79c60e. Branch coverage lets an Admin or Branch Head request a same-role substitute. Super Admin can grant, approve, deny or revoke. One non-overlapping period per participant, reason required, maximum 30 days. Admin coverage requires ADMIN_ALL_BRANCHES=false. Coverage applies to dashboard cases, individual lead edits, student checklist reads, documents and applications. Permanent membership, case ownership, HR, finance and formal transfer permissions stay unchanged.
- [x] Controls & activity → Branch coverage records decisions, expiry, covered operation attempts and dashboard access grouped into five-minute windows. Access is checked per request. Expiry processing runs every minute. Synthetic Hyderabad ↔ Vizag tests covered both management roles, other portal denials, concurrent approvals, inactive accounts, expiry and revocation on existing sessions, payment isolation, audit rollback and one notification per recipient per event. Full suite 959/959, focused recheck 44/44, typecheck and build passed.
- [ ] Visible browser acceptance in both branches. Check scheduled start, access banner, expiry while idle, manual revocation, activity filter, notification counts and links across portals. Review the 30-day maximum and same-role coverage rules before rollout.

### Step 5 · S16–S17 · 17 December 2026 · Browser acceptance pending

- [x] Compared main and fix/student-atomic-intake at 4036752. In server/routes/core.mjs a single assignment could enter both alert_queue and notifications. Three strengthened PostgreSQL cases reproduced two deliveries each before the fix.
- [x] bdbe9ec uses the queued alert when available and keeps the inbox fallback. Super Admin conversion keeps the transactional counselor notice and separate manager notices. No historical records changed.
- [x] tests/leadAssignmentAuthz.db.test.mjs counts both stores for telecaller transfers, counselor calling, regular assignment and same/different counselor preselection. The two-branch tests also check scope, personal history, conversion credit, competing writes and retry. Full PostgreSQL 16 suite passed 952/952 with zero skips. Typecheck and build passed with a bundle size warning.
- [x] Rechecked development d274752 including bdbe9ec against main 4036752. The separate PostgreSQL run passed 952/952 with zero skips, including scope denial, personal caller history, both preselection paths, bulk retry and alert lifecycle. Typecheck, build and diff checks passed. The bundle warning remains.
- [x] Local fixture preparation only. Hyderabad and Vizag each have Admin, Branch Head, Telecaller, two counselors, two students with seeded chat history and two partners. One student per branch has referral attribution. One shared Super Admin brings the total to 19 accounts and 30 leads. Startup checked referral presence and student access state. No actual sign-in or provider delivery was tested here.
- [ ] Both branches still require visible checks for every role above, including badge counts, landing pages, transfers, conversation continuity and partner isolation. Chrome denied the local site before navigation without an approval prompt. The app and both PostgreSQL instances stopped.
- [x] Step 5 automated follow-up at f72a5c1. Hyderabad and Vizag each passed same and different counselor handoffs in leadAssignmentAuthz.db.test.mjs. Both directions checked foreign Admin visibility and denied assignment, a single conversion audit after retry, retained caller credit, picker eligibility, stale writes and recipient delivery across both stores. PostgreSQL 16 suite passed 955/955 with zero skips. Typecheck, build and diff checks passed. The browser denied access before login. All seven portal roles remain unverified on screen in both branches.
- [ ] T07 visible walkthrough. Browser permission denied the isolated site before navigation. No portal received browser sign-off. No live provider test or release approval in this run.

Next, use the patched build with Hyderabad and Vizag test accounts. Repeat with a Telecaller and a Counselor calling, then assign the same or another eligible counselor. Refresh Student, Admin, Branch Head, Super Admin and both staff views. Verify one conversion, one active counselor, one correct alert per recipient across both surfaces, preserved chat and credit, former caller history only and no cross-branch access. Repeat the Super Admin exception and check partner visibility on a referred case.

## Branch isolation regression · 08 · 17 December 2026

At 7c510a1, shared by main and development, 77 focused PostgreSQL tests passed without skips. A separate HTTP run used fresh sign-ins, simulated OTP, confirmed intake and branch selection with ADMIN_ALL_BRANCHES=false. Hyderabad and Vizag each passed the Telecaller, same-counselor and different-counselor handoffs on the original case. Conversion retry produced one audit event. The assigned caller and final counselor each received one stored assignment notice. Another branch could not assign the original case.

**Historical failure before ef5954f.** After cache expiry, the other branch's Admin view returned a second lead for the same student in 6/6 journeys. A branchless lead persisted alongside the original after conversion. Without that other-branch read, all six controls kept a single case. In server/routes/core.mjs, loadStateUncached compares the full student directory with scoped leads and persists apparent misses. The prepared cases in tests/leadAssignmentAuthz.db.test.mjs check the original lead ID and miss duplicates with a different ID. This was reproduced only on disposable PostgreSQL.

**Live Railway, 7c510a1.** Using the existing Super Admin session, five new QA staff logins and three manually entered test leads, verified the final owner in Admin and each recipient’s My Students list. Ameerpet passed counselor-as-caller to self and to another counselor. Kompally passed Telecaller to counselor. The different-counselor case required retry after an API error and a second assignment submission when the waiting queue cleared but student detail still showed no owner. Slow refreshes and incorrect Self sign-up labels were observed. This does not verify a scoped Admin, fresh live student signup, provider delivery or release approval.

**Next browser check** — repeat all six fresh signups with both scoped Admin views before and after conversion and cache expiry. Require one canonical case per student, no record in the other branch, denied out-of-scope writes, one conversion and one manual owner. Keep live OTP, full browser acceptance and owner approval separate.

## Next verification · 08

Run T07 in the browser with two branches. Pass when a scoped Admin can assign a counselor as the caller, the caller logs contact and converts once on retry, and Admin sees the student awaiting assignment after refresh. In separate runs, assign the same employee and another eligible counselor. Both paths must preserve conversion credit and the conversation, and another branch must have no access or writes.

The standard path keeps counselor assignment manual. The same revision introduces a Super Admin exception for explicit counselor preselection or direct conversion. An eligible preselection activates at conversion. If it becomes invalid, the student waits for manual assignment. The baseline and workbook specify manual handoff. The [owner decision](delivery/requirements.md) allows the exception. Demonstrate the distinct branch Admin alert and audit entry before acceptance.

## Checklist follow-up · 10

On 17 December 2026 at b1e50d4, a disposable PostgreSQL 16 check used a UK Masters transcript rule and a BTech graduate targeting Masters. The rule matched the intended degree and excluded Canada and Bachelors controls. In server/lib/countryDocumentApproval.mjs and server/lib/documentUploadAuthorization.mjs, activating country documents alone left uploads blocked. Authorizing Transcript allowed that type only. A second student stayed blocked. Repeated saves kept one row per permission and revocation closed both gates.

T09 remains open. Publish the UK checklist in the browser, enable country documents and then authorize the selected upload separately. Verify file storage, review, correction and status in all three portals. Confirm isolation across countries and branches.

## Staging checks · 08–09

On staging, reorder three universities and refresh staff views. Verify the accepted shortlist shows the same choices and confirm ADMIN_ALL_BRANCHES is absent or false for branch-limited Admin accounts. Test Open, Dismiss and Snooze across two browser sessions, including a failed save and refresh. Check inbox badges against actual unread rows. Use two branches and a counselor who also calls. Convert once, assign manually and reload both portals. Confirm only the assigned counselor has access and no resolved alert reappears. Accept a shortlist, double-click Start and confirm a single application and history event. Check withdrawal, submission and reassignment across all three portals.

## Staging checks · 05–07

Test a BTech graduate requesting a master's in Computer Science on staging. Confirm the chat and dashboard show the same active matches ahead of country-only options. Change the intended degree and check again. Confirm the completed degree stays unchanged. Then add three universities, reorder, reload and verify the same order on Shortlists. No application or staff alert should exist before a separate explicit request. Convert as the assigned caller, refresh both portals and verify one history event, one admin alert and no automatic counselor.

| Stage | Control | Evidence and remaining checks |
|---|---|---|
|01|S01 S03 S13|**Converted signup blocked.** [studentAuth.ts](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/7c356b3f178c97f0984566b7cc709ecd5d36f0d8/server/student/studentAuth.ts#L301-L311) rejects an existing student record even with matching email and phone and no login. All four first signup attempts across Hyderabad and Vizag returned 409 before OTP, with and without a counselor. Zero accounts persisted. server/student/studentAuth.ts and whatsapp.ts preserve referral input. studentOtpFlow.db and authIdentity.db cover direct and referred signup, ownership and duplicate handling. Verify partner views and real delivery separately. This branch accepts an initial chat choice through /__branch_choice. [Main’s compatibility handler](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/648c4b6e6250cf3a50cab9abc0b3826b4b9bd881/server/lib/studentBranchChoice.mjs) returns 403 after signup. Use the routing test for the exact build.|
|02|S02 S12|**31 Dec · T01/T04.** Development kept /api/case/me at 403 until simulated verification. On main, [student_signup_code defaults off for testing](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/6b1e372aff67023e07fc9ca0808d8e74866b52ed/server/lib/switches.mjs#L58-L66). For a new number, the [status check](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/6b1e372aff67023e07fc9ca0808d8e74866b52ed/server/student/whatsapp.ts#L827-L858) changed case access from 403 to 200 without sending a code. Both lead and profile recorded whatsapp_check_skipped. Enabling the switch required OTP for the next signup. The earlier account retained access after signing in again. [Known numbers still required verification](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/6b1e372aff67023e07fc9ca0808d8e74866b52ed/tests/signupWithoutCode.db.test.mjs#L65-L90). [Main’s six handoffs explicitly enable OTP](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/6b1e372aff67023e07fc9ca0808d8e74866b52ed/tests/studentOtpFlow.db.test.mjs#L33). server/student/whatsapp.ts and studentOtpFlow.db cover signed simulated receipts, duplicate sends, failures, retry, expiry, attempt limits, rollback and single consumption. Optional WhatsApp reset and signup email verification default off. studentOtpFlow.db covers disabled actions and missing email code. Successful enabled flows and live delivery remain unverified.|
|03|S04–06|**30 Dec · BUG-166 follow-up.** After staff saved academics before signup, [main’s OTP flow](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/478cd41c6412cafcc41a587f43a4cdda736e7309/tests/studentOtpFlow.db.test.mjs#L656-L752) used [oneProfile](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/478cd41c6412cafcc41a587f43a4cdda736e7309/server/lib/oneProfile.mjs) to consolidate profiles. Additional API checks on main confirmed one profile, one lead and retained chat and counselor after reload with “2025” in Hyderabad and “Not sure” in Vizag. With a branch Admin creating the lead, development still returned 409 before OTP in both cities, leaving no login. Browser acceptance remains open. **29 Dec · [BUG-166](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/cb28dba780ccb664b9983bee228143fffee21b3e/docs/delivery/ISSUES.md) · Study year.** Stage 01 blocked converted cases on development. All eight direct signups and signups for unconverted leads completed intake. Using [main’s converted case fixture](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/cb28dba780ccb664b9983bee228143fffee21b3e/tests/studentOtpFlow.db.test.mjs#L656), four additional API checks completed intake and persisted “2025” or “Not sure” in both branches. The reported browser failure remains unverified. server/routes/cases.mjs and studentIntake tests separate completed and intended degrees and bind confirmation to the latest summary. [BUG-158](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/tests/round2Faults.test.mjs) failed locally. validateStep accepted a subject or city as an English test. Self-signup starts with home city instead of the baseline’s qualification-first order. Confirm the intended sequence and verify edits and resume on mobile.|
|04|S07–11|**BUG-168.** All eight attempts to save marks without a destination returned 400. The same requests with UK returned 200. [Profile validation](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/7c356b3f178c97f0984566b7cc709ecd5d36f0d8/server/routes/cases.mjs#L1660-L1666) requires a country. Client decision on incomplete profiles pending. saveStudentProfile in server/routes/cases.mjs, studentAtomic and studentOtpFlow.db cover rollback and stale edits. [BUG-33](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/tests/round2Faults.test.mjs) failed locally. src/shared/annualBudget.ts displayed 20000 as “Not provided” instead of retaining the amount with currency unspecified. **BUG-79 · S10.** In Hyderabad and Vizag the student profile save returned 200 and stored the note in both profile and lead. The assigned counselor’s academic details returned 200 with the degree but no note. Both academicView in server/routes/cases.mjs and src/shared/AcademicDetails.tsx omit student_notes. The [local browser](delivery/evidence.md#journey-1-browser) timed out loading the profile under load. [Six concurrent reads per case and expired-session recovery](delivery/evidence.md#journey-1-edge-checks) passed locally. Cause unresolved. Repeat visibly in both branches and check historic records and concurrent writes on staging.|
|05|S14|**BUG-170.** For “Not sure” in both branches, the destination list stayed empty but the [advisor reply](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/7c356b3f178c97f0984566b7cc709ecd5d36f0d8/server/routes/cases.mjs#L749) said “I couldn't find matching universities for Not sure.” server/lib/studentMatches.mjs, studentMatches tests and isolated PGlite query passed for active MSc, inactive, wrong degree and near-match subject. Switching Masters to Bachelors returned MSc then BTech in an isolated database. The [owner verified production catalogue counts](delivery/evidence.md#journey-3-verified). Matching on staging, eligibility, budget and intake remain unverified.|
|06|S15|**BUG-173.** Three concurrent identical counselor suggestions returned 200 three times and created three shortlist rows per student in each branch. [The counselor route](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/746a856eed0c910703fde3ee749d9d2ea4f56b4a/server/routes/counselor.mjs#L991-L1044) generates a fresh ID per request. Main retained one row. The green tick covers [student favorites](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/746a856eed0c910703fde3ee749d9d2ea4f56b4a/tests/studentOtpFlow.db.test.mjs#L646-L668), which have separate duplicate protection. StudentUniversities Add saves a favorite. server/lib/studentRanking.mjs limits ranking to saved choices. studentRanking tests and isolated PGlite confirmed rank persistence, isolation and stale rejection. Read-only rankings connected to Admin lead/student details, caller and counselor views and accepted shortlist. staffPreferences.db verifies ordering, scoped access, conversion handoff and no application creation. Component checks covered late responses and on-demand loading. [Main’s older favorites test](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/tests/studentRankingOrder.db.test.mjs) also passed against this branch. Staging pending.|
|07|S17|Both caller screens use shared conversion checks. studentConversion covers stale owner, branch, required fields and retries. Ordinary conversion leaves counselor ownership open. server/lib/studentConversion.mjs requires a next degree. The owner allows exceptional Super Admin conversion or preselection. A separate PostgreSQL check at a0c0a24 ran convertOwnedLead inside withTransaction against temporary tables. Forcing the app_records update to fail after the student_leads write left both records unchanged. Verify staff history and alerts in the browser.|
|08|S16|**Super Admin lead routing failed in both branches.** POST /api/leads with branchId and either telecallerId or counselorId saved the correct caller but [left student_leads.branch_id null](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/746a856eed0c910703fde3ee749d9d2ea4f56b4a/server/routes/core.mjs#L3155-L3184). [app_records defaulted to Head Office](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/746a856eed0c910703fde3ee749d9d2ea4f56b4a/server/lib/db.mjs#L162-L170). **31 Dec · T07.** In Hyderabad and Vizag the assigned telecaller and the counselor acting as caller both received 403 on conversion and retry for Super Admin leads. All four branch Admin cases converted once and waited for manual assignment. Unrelated callers in the same and other branches received 403. In separate signed-in checks the branch Admin chose the same or a different counselor in each city. All four preserved caller credit and one conversion audit entry. Cross-branch assignment returned 403 and a stale retry returned 409. [Main](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/6b1e372aff67023e07fc9ca0808d8e74866b52ed/server/routes/core.mjs#L3241-L3246) passed both roles in both cities. Leadalerts separates the queues. scopeGuards verifies SQL-only caller assignment and branch denial. counselorOpenLead.db and leadAssignmentAuthz.db cover assigning a counselor as caller, conversion, same-person manual counselor assignment, conversion credit and denial outside a branch Admin’s scope. At b1e50d4, studentOtpFlow.db passed all six signed-in handoffs in both cache configurations (off and four seconds), including expiry, membership removal and restoration, and identity checks across branches. leadAssignmentAuthz.db also passed same and different counselor handoffs in both branches. At a0c0a24 the six simulated-provider handoffs and the same and different counselor paths passed locally in Hyderabad and Vizag. **T07 blocked by BUG-116.** Assignment and conversion credit passed. The former caller timeline in server/lib/leadActivity.mjs failed the newer access checks after reassignment. Visible T07 and the exceptional alert and audit demonstration remain open.|
|09|S18|applicationWrites.db verifies current counselor and branch, consent, retries, rollback, course and intake separation, mirrored summaries and stale writes. server/lib/applicationWrites.mjs and applicationWrites.db cover serialized starts and document rights in both branches. In the [local walkthrough](delivery/evidence.md#journey-1-browser) both branches reached Offer accepted after consent and counselor start. applicationWrites.db also verified that a status save can set intake_term and a later blank input preserves it. Repeat double start and withdrawal visibly for T08. Live transitions, legacy links and notification delivery still need acceptance.|
|10|S19–20|**BUG-171.** In each branch the Branch Head’s [state response](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/746a856eed0c910703fde3ee749d9d2ea4f56b4a/server/routes/core.mjs#L1537) omitted the local student’s legacy file when its branch was null. The other branch’s file and the unlinked file stayed hidden. Main returned only the local file. Screen totals remain unverified. server/lib/documentReview.mjs and tests/documentWorkflow.db.test.mjs passed UK Masters targeting, upload controls and replacement history in both branches. Competing reviews returned 200 and 409. After reassignment the former counselor received HTTP 403 and the new counselor could open the file. In the [local walkthrough](delivery/evidence.md#journey-1-browser) both branches returned, replaced and approved one shared Resume with history and 100% progress. documentWorkflow.db also verified that matching counselor evidence counts once and the student mutation policy protects approved files. **BUG-96 failed separately.** [All my students](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/eae0e3dc2b466e79ee09ee7b3044569c90da55a4/tests/allMyStudents.db.test.mjs) initially returned 404 because the local fixture omitted document setup. Using main’s fixture with the branch routes, both counselors received 200 but neither assigned student saw the request. server/routes/documentSetup.mjs expands all countries into a list that server/lib/studentRequirements.mjs gates on activation. T09 remains open for visible previous-file download, previews, oversize rejection and live cross-portal checks.|
|11|S18 S21–26|**BUG-180.** In each branch two repeat Resume requests returned 200 but chat contained only the initial request. [Development reuses the message key](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/746a856eed0c910703fde3ee749d9d2ea4f56b4a/server/routes/counselor.mjs#L1557). Main produced one request and one reminder on the same day. Admin, Telecaller and Counselor badges count inbox rows separately from pop-ups. React component checks reproduced and verified retry for failed Open, Dismiss and Snooze. alertLifecycle.db covers ownership, expiry, conversion and later assignment. server/routes/cases.mjs, server/routes/counselor.mjs and counselorConversationScope.db cover concurrent reads and recipient isolation. BUG-116 contradicts timeline privacy after handoff even when sending is denied. **BUG-164 · S22.** For 22:00–07:00 Indian quiet hours, server/lib/alerts.mjs and automation.mjs followed the host clock. A UTC host queued a normal application alert at 22:30 IST and suppressed it at 11:30 IST. All four time checks failed on UTC and passed on Asia/Kolkata. **BUG-165.** With synthetic assignments, the LeadTimeline and SuperControls formatters displayed raw IDs when names were absent. [Comparison tests](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/4458ecd06061d1b9e24f3f2cd7cb05137a36805d/tests/round4Faults.test.ts). Earlier converted records were not backfilled. [Local erasure checks](delivery/evidence.md#student-erasure) verified session revocation, Super Admin approval and scoped file removal. Verify logout across devices and restored data separately. Cross-device QA, submission history, shared chat, privacy, performance and mobile remain open.|
|12|S27–28|**31 Dec · T14.** [Main’s launch checklist](https://github.com/rajeshvarma-git/FlyMasters-Latest/blob/6b1e372aff67023e07fc9ca0808d8e74866b52ed/docs/delivery/GO-NO-GO.md#L22) requires enabling the WhatsApp signup code and verifying one real signup before launch. A skipped check is not proof of phone ownership. The deployed switch state remains unknown. tests/operations.test.mjs passed database marker, readiness, recipient restriction and error redaction checks locally. Hosted monitoring, actual backup and restore, browser and Android retests, live OTP and recovery delivery, migration and rollback rehearsal, and client approval remain open. Release on hold.|

### Prior verification

17 Dec 2026 · Record 6e1fb39, 959 isolated passes with zero skips and 44 focused passes. Typecheck and build passed with a bundle warning. Browser, provider and owner approval remain open. Earlier review at b1e50d4 against main 7c510a1. Disposable PostgreSQL 16.16 suite passed 956/956 with zero failures or skips. Typecheck and build passed with a large bundle warning. GitHub returned no push or pull request runs for either head. Live QA on the patched revision, real WhatsApp delivery and owner approval remain pending.

15 Dec 2026 reviewed fe73ae6, then the shared head of main and this branch. Local suite without PostgreSQL: 689 passed, 0 failed, 262 skipped. Full disposable PostgreSQL 16 suite with serial test files: 951 passed, 0 failed or skipped. The focused PostgreSQL run also passed all 41 checks across counselorOpenLead, leadAssignmentAuthz, staffPreferences, applicationWrites, studentOtpFlow and alertLifecycle. Typecheck and build passed with a large-chunk warning. No CI runs returned for the reviewed head. Live browser QA, real WhatsApp delivery and owner approval remain pending.

14 Dec 2026 focused local review at b372cb5 against main c69a7be (11 ahead, 2 behind). All 14 changed test files plus documentTargeting ran with locally installed dependencies. 54 passed, 0 failed, 6 PostgreSQL checks skipped without TEST_DATABASE_URL. No CI runs returned for either head. Full suite, typecheck and build were not repeated. Live QA and owner approval remain pending.

Earlier isolated PostgreSQL 16 run passed 917 with zero failures or skips, including studentOtpFlow.db, alertLifecycle.db and staffPreferences.db. Project typecheck, focused server typecheck for whatsapp.ts and build passed with bundle warning. Earlier PostgreSQL 16 local comparison on 13 Dec 2026 — main cfd1a3a passed 886, branch 774d23e passed 913, both zero failures and skips. Eight additional local assertions covered course matching, rank isolation, stale order, caller changes, conversion and retry. Typecheck and build passed with bundle warning. An exploratory PG19 run hit concurrent pgcrypto creation. Staging, browser, WhatsApp and owner approval pending.

[Architecture baseline](student-architecture-baseline.md) · Development branch fix/student-atomic-intake supersedes the historical branch reference for this review. Keep main unchanged until acceptance.

22 Dec 2026 - LAUNCH-A development. Local load gate passed at a9b2301. Server fixes through 73494bb passed 1,138 tests. Browser and device checks pending. [Server evidence](delivery/evidence.md#launch-a-server-fixes).
