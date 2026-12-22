# First response

1. Shiva acknowledges the alert and records UTC time, environment, release, route, reference and affected portal. Ask for the FM reference only. Keep personal information out of incident notes.
2. Check /health for process availability and /ready for database and migration readiness. If both fail inspect Railway service status, last deployment and environment marker. If only readiness fails inspect database connectivity, connection pool, volume space and migration ledger. Never mark a failed migration applied by hand.
3. In Railway logs search the exact requestId. Compare the route, status, role, branch and hashed actor across nearby events. For latency inspect PERF_LOG metrics in a controlled window. Restore normal logging afterwards.
4. For branch refusals verify expected membership and transfer history before changing access. For failed uploads inspect storage and file limits. For workflow failures inspect checklist and consent gates. For OTP inspect provider health without requesting codes. For overdue deletion escalate to Super Admin, never erase automatically.
5. If availability or integrity is threatened, stop affected writes with owner approval and preserve evidence. Use [recovery instructions](backup-recovery.md) for data loss. Obtain owner approval before switching environments, replacing data, reverting a release or deploying.
6. Confirm readiness, alert recovery and the affected journey with synthetic records. Record impact, cause, corrective commit and verification. Timed restore and detailed rollback exercises belong to OPS-B.

[Environment setup](environments.md) · [Monitoring and contacts](observability.md)

### Catalogue display cleanup after migrations 026 and 027

Run `node scripts/catalog-normalize.mjs` with DATABASE_URL explicitly set for the selected database. The default is a read-only count. Review counts and backup readiness with Shiva. Only after explicit approval run `node scripts/catalog-normalize.mjs --apply` in a quiet window. It holds the catalogue settings lock for one transaction, processes 2,000 rows per batch and audits the database role, run ID and counts as catalog.normalize. Only university name, city and program name change on catalogue records. IDs, matching keys and provenance remain unchanged. Check a second dry run for zero remaining changes. No production run was performed in development.

## LAUNCH-A database connection budget

Each server process defaults to 10 staff connections and 5 student connections. Both pools allow five seconds to acquire a connection. Reserve additional slots for database administration, background work and overlapping deploys. Check SHOW max_connections and SHOW superuser_reserved_connections against the number of simultaneous processes before setting PG_POOL_MAX or STUDENT_PG_POOL_MAX. One instance with these defaults uses at most 15 slots across these two pools. A staff pool setting of 10 does not describe the PostgreSQL server ceiling.

If a read returns 503 with Retry-After, wait before retrying. Check pool pressure and database connection counts. Do not automatically replay a write. Follow the [Admin rollout](HANDOFF.md) before enabling scoped Admin access.

### Pool sizing for one Railway instance

Production ceiling and usable capacity **to confirm**. Run SHOW max_connections and SHOW superuser_reserved_connections. Require (PG_POOL_MAX + STUDENT_PG_POOL_MAX) × peak concurrent instances + other clients + maintenance headroom ≤ max_connections − reserved slots. Budget for overlap during replacement. Defaults 10 + 5 = 15 per instance. The 100-connection benchmark setting is local only. With NODE_ENV=test and PERF_LOG=1, poolWaitMs sums acquisitions and dbMs sums physical queries per request. Parallel spans overlap. Neither sum is wall time.
