# Engineering guide — source checked 11 December 2026

## Runtime and structure
package.json specifies Node >=20, React 18, TypeScript, Vite 5, Express 4 and pg/PostgreSQL. This checkout is not a Next.js or Python backend. Capacitor dependencies exist; mobile runtime acceptance is pending.
server/index.mjs mounts one API process and serves the built frontend. src/App.tsx selects portals. Portal directories: admin, counselor, telecaller, student, partner.

| Area | Source | Responsibility |
|---|---|---|
| Bootstrap | server/index.mjs | Router mounting, health/version, startup jobs, static build |
| Identity/access | server/lib/auth.mjs; server/routes/student.mjs | Shared access helpers and student auth/session APIs |
| Data | server/lib/db.mjs; server/migrations | PostgreSQL pool, JSONB app_records compatibility, relational user_roles, migrations |
| Staff/WhatsApp | server/routes/core.mjs | Admin and telecaller operations, overlapping WhatsApp routes |
| Active WhatsApp | server/student/httpApi.ts and server/student/whatsapp.ts | Student router handles WhatsApp before core.mjs |
| Counseling | server/routes/counselor.mjs | Counselor workflows |
| Unified case | server/routes/cases.mjs | Student intake, messages, shortlist and application actions, staff inbox |
| Documents | server/routes/documentSetup.mjs | Document setup routes; reconcile with counselor/student readers |
| Partners | server/routes/partner.mjs; src/portals/partner | Partner features; referral journey still needs acceptance |
| Other mounted modules | finance, config, superControls, comms, universityInfo, knowledge routes | Existing capabilities; existence does not certify business behavior |
| New verification guard | server/lib/studentChatVerification.mjs | Server-side verified identity requirement for web intake |
| New student UI work | src/portals/student/pages/Auth.tsx; components/dashboard/student/StudentProfileForm.tsx | Signup redirect and distinct education/intake fields |

## Core data contracts
Use stable account/lead/case IDs. Completed education is highest_qualification; intended study is target_degree. Do not infer a future degree from historical degree_level. Lead current_qualification and preference target_degree must remain consistent with the profile. app_records stores many legacy domain records as JSONB, while user_roles is relational; do not assume every domain name is a physical SQL table. Consult migrations and db helpers before writing queries.
Onboarding completion, CRM conversion, staff ownership and application progress are separate states. Retry safety, transactional profile/lead writes and downstream reader reconciliation remain required work.

## Local setup
Clone the repository and fetch main. Compare its SHA to the handover baseline before applying the patch.
Use Node >=20 and the repository lockfile: npm ci.
Copy .env.example to a local .env, then configure a dedicated development PostgreSQL DATABASE_URL and JWT_SECRET. Obtain provider credentials separately; never put them in source or this folder.
npm run dev starts API/web; README identifies default ports 8788/8080. npm run migrate runs migrations; startup also calls migration code. Review migrations before connecting to any database. Do not point development at production.
Commands confirmed in package.json: npm test; npm run typecheck; npm run build; npm start; npm run start:prod.

## Applying unpublished work
From a clean, isolated branch based on cfd1a3a, run git apply --check local-onboarding-changes.patch before applying it. If main advanced, inspect the changes and integrate deliberately instead of forcing a patch. Then rerun tests/typecheck/build and all acceptance scenarios. The patch is reviewed local work, not release approval.

## API navigation
Source-derived route inventory accompanies this guide; it lists literal route declarations and source lines, not a complete OpenAPI contract. Mounted modules were verified in server/index.mjs. Read middleware, request validators and response handling at each route before using it.
Key student calls: /__auth; /api/whatsapp/verification-status; /api/whatsapp/send-otp; /api/whatsapp/verify-otp; /api/case/me; /api/case/me/messages; /api/case/me/recommendations.
Staff enter through /staff with role-directed navigation. Actual authorization must be enforced server-side; UI hiding is not authorization.

## Release runbook
1. Capture current GitHub SHA and deployed /api/version; record differences.
2. Review migrations and test backup/restore and rollback in staging.
3. Complete workbook tasks with evidence, not assumed status.
4. Run unit/integration checks and investigate skipped tests; run database-backed cases.
5. Execute all 14 workbook acceptance scenarios with two-branch and multi-role accounts.
6. Check live OTP, referral preservation, refresh/retry behavior, notifications, document visibility, mobile layouts and save latency.
7. Obtain owner acceptance; deploy the reviewed release candidate; verify version, health and smoke tests. Roll back using the tested plan if checks fail.
No production deployment configuration or credentials were validated for this handover. Historical DEPLOY.md contains migration-era instructions and must not be followed blindly.
