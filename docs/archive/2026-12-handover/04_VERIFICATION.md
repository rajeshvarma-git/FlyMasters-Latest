# Verification and provenance — 11 December 2026

## Rechecked in this handover
- git fetch origin main succeeded; main remains cfd1a3a52c3ec007db656ddc06179a58e93fe286.
- Implementation HEAD: 50dc3b3, with preceding local change 11b8de0. Both are unpublished.
- npm test rerun: 895 total, 659 passed, 236 skipped, 0 failed.
- npm run typecheck rerun: passed.
- npm run build rerun: passed, with large-chunk warning.
- Architecture workbook formula/style checks passed in the preceding work; completion requires development, QA, evidence and acceptance. Current baseline: 28 tasks, 1 closed, 27 remaining; release HOLD.

## Evidence boundaries
No live OTP delivery, PostgreSQL-backed acceptance, browser acceptance, deployed commit match, production performance, provider billing/configuration or all-role isolation was certified. Skipped tests must be inspected before release; they do not count as passes. Source inspection confirms route and module existence, not correct live behavior.

## Primary sources used
package.json; server/index.mjs; server/lib/db.mjs; server/routes/core.mjs and cases.mjs; src/portals; docs/student-architecture-baseline.md; local git history and diff; current owner requirements. Route inventory is generated from literal route declarations at implementation HEAD; dynamic declarations may be absent.

## Historical references not included as current truth
Drive search found Fly Masters — Daily Development Control (last metadata update September 2026), Beginner Architecture & Feature Flow (September 2026), and flymasters testing sheet (November 2026). Their historical statuses were not revalidated, so no completion claims were imported. Repository PARTNERS.md contradicts the current presence of a partner portal. Old deployment/migration plans are not production runbooks for this handover.

## Integrity
SHA256 checksums below cover the handover files and supplied local patch. Source repository stays the canonical code store. No secrets, private database records or full source archive were added.

- 00_START_HERE.md: 09fa28ef4cd5ae234b34b82582012a638555d64093fc820fbf7cb0bc03bb0f64
- 01_ENGINEERING_GUIDE.md: 5b4358428e398f48b786f391f34c61d15434762a3ec3dd868c1e633dce597f33
- 02_REQUIREMENTS_AND_GAPS.md: ce7c405854a115adb1ed997f8459ba86d08736237b7d1f51beffd5bc5a7814b9
- 03_STUDENT_ARCHITECTURE.md: 18e79360dd940eab5ae0d1be1255a9b4b1a2ae24be8c18ed6c2c49a956deb91e
- 05_ROUTE_INVENTORY.csv: fc7f71e94723c42f5f82a76212688c02a2b10076df1924f570c0191f5fd06665
- local-onboarding-changes.patch: 75c7a9b3ebcdad547cb7064a690223e5debd5fdbb30e7d80a17c0541cbbeb863
