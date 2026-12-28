# FlyMasters developer handover

**Historical snapshot.** Start new work with the [current delivery record](../../delivery/README.md). Compare the current source before using historical instructions.
Verified source snapshot: 11 December 2026. Release status: HOLD.

## What the product does
FlyMasters is an education consultancy CRM connecting student acquisition, study preferences, staff qualification and counseling, university applications, documents and partner referrals. Students, telecallers, counselors, branch managers, admins and partners work through a shared platform. The commercial objective is to turn inquiries into well-supported applications while preserving ownership, referral attribution and conversation history.

## Read in this order
1. This overview and version warning.
2. 01_ENGINEERING_GUIDE.md for code ownership, local setup and release procedure.
3. 02_REQUIREMENTS_AND_GAPS.md for the agreed journey and unresolved issues.
4. 03_STUDENT_ARCHITECTURE.md for student baseline v1.
5. FlyMasters_Student_Architecture_Control.xlsx: Architecture, Tasks, Acceptance, Changes, Control.
6. 04_VERIFICATION.md and route inventory for source evidence.
7. local-onboarding-changes.patch only after comparing GitHub HEAD.

## Exact code versions
Repository: https://github.com/rajeshvarma-git/FlyMasters-Latest
Remote main freshly fetched on 11 December: cfd1a3a52c3ec007db656ddc06179a58e93fe286.
Local branch: fix/chat-verification-first.
Local commits: 11b8de0 (verification before intake), 50dc3b3 (education separation and confirmed intake).
These two commits are NOT pushed or deployed. A developer cloning main will not receive them. The supplied patch contains only those two commits relative to cfd1a3a, including their tests and baseline document. Review/apply on an isolated branch; never overwrite newer work. Do not assume the production host matches either source snapshot; read /api/version.

## Why this work exists
Feature-by-feature UI development produced inconsistent values, repeated notifications, confusing role handoffs, slow saves and unclear onboarding. The current effort establishes one agreed student workflow, explicit data ownership, backend validation and evidence-based completion. The existing application is retained; a service rewrite is not part of this baseline.

## What is verified versus intended
Source-verified means paths, code or commits were inspected. Local-tested means commands ran against this checkout. Requirement means the owner requested it; it is not proof of implementation. Production-verified requires live evidence, which this package does not claim.
The workbook has 28 tasks and 14 acceptance scenarios. Only the baseline/source task is closed. Several onboarding changes are locally implemented but still need browser, database and live WhatsApp acceptance.

## Ownership and release rules
Develop and test small changes on branches. Record material architecture/scope changes before implementation. Fix defects as found. Release the agreed changes together after integration testing and owner acceptance; do not wait until the end to start testing. Preserve existing data and explicitly reconcile old mixed education fields.

## Curated contents and exclusions
This package contains reviewed handover documents, the current student tracker, a source-derived route inventory, local change patch and verification summary. It deliberately excludes generated previews, node_modules, environment secrets, database dumps, customer records and unrelated files.
Older Drive development/architecture sheets and old repository plans were not promoted to current truth. For example PARTNERS.md proposes no partner portal, while src/portals/partner and mounted partner routes now exist. README also describes four portals while five portal directories exist. Use the current source map here. This is a curated handover, not a claim that every historical project file has been audited.

## Access required from owner
Private repository read/write access, isolated staging URL and database, test accounts for two branches and each relevant role, approved WhatsApp test configuration, deployment/CI access and a named acceptance owner. Exchange secrets securely outside this folder. Folder access does not grant GitHub or staging access.
