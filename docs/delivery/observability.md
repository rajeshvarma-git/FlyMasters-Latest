# Release 1 observability

Shiva owns delivery and acknowledgement. The on-call developer investigates. Availability target is 99.5% per month. All hosted monitors, notifications and contacts need setup and a staging test before claiming coverage.

## Configure

1. Follow [Shiva's deployment order](environments.md). Use SENTRY_DSN_SERVER for Node, VITE_SENTRY_DSN_WEB for React and VITE_SENTRY_DSN_ANDROID for Capacitor and Android native crashes. Node dev and tests run without hosted reporting. Rebuild clients when changing projects. GitHub Actions uploads hidden source maps by commit with SENTRY_AUTH_TOKEN when available, skips PR uploads and removes maps before Android sync. The public Railway build generates no maps by default.
2. In project security and privacy settings enable server-side data scrubbing, default filters and IP removal. Add sensitive field rules for authorization, cookies, tokens, phone, email, name, OTP, files, profile and chat. Restrict access to operators. Do not enable replay, attachments or request body capture. Verify with synthetic canaries.
3. Add a production issue rule on first occurrence and regression for any error. Add recurring issue notifications for the signals below, including already-open issues. Route email to Shiva and the on-call developer. Allow one notification per issue per five minutes. Escalate persistent faults by WhatsApp with the signal and reference only. No automatic WhatsApp messages are configured.
4. Configure independent HTTPS monitors every minute for /health and /ready. Alert after two consecutive failures and on recovery. Count unavailable readiness minutes against the monthly target. Configure a separate backup heartbeat. Test the routing with synthetic staging failures and record delivery times.

## Signals

| Signal | Trigger | First check |
|---|---|---|
| runtime_error, api_failure, Android runtime failure | New exception or HTTP 5xx | Release and reference |
| error_rate | More than 2% 5xx over a five-minute window | Deployment and dependency health |
| slow_api | More than 5% over three seconds, equivalent to nearest-rank p95 above three seconds | Query timings |
| otp_failure | Failed OTP send request | Meta test configuration, response status |
| upload_failure | Failed storage or upload mutation | Size limits, Postgres and capacity |
| application_failure | Failed application mutation including status changes | Permission and document gate |
| branch_denials | Five or more 403s with a branch denial indication in five minutes | Membership and route policy |
| overdue_deletion, deletion_monitor_failed | At startup and every 24 hours, overdue open request or query failure | Super Admin queue |
| Nightly backup | Job fails or no recent copy | [Backup procedure](backup-recovery.md) |

Counters use fixed, non-overlapping windows in one process. Restarts reset them. Health checks and preflight are excluded. Mutation signals include expected 4xx refusals. Branch detection depends on the error classification and cannot catch unlabelled refusals. Sentry issue alerts require a working DSN. Railway captures JSON stdout independently.

## Data boundary

Pino records server-generated FM references, route templates or fixed endpoint names, status, elapsed milliseconds, validated role, branch ID, keyed user hash, app version and revision. Unknown identities have null fields. Optional PERF_LOG=1 adds query counts, durations and statement hashes. Only authorized operators should access logs. Application calls use a module-scoped Pino logger. It preserves severity and scrubs operational messages. Third-party console calls are untouched and do not create Sentry alerts.

Never send raw URLs, request parameters, headers, cookies, IPs, student or staff names, emails, phone numbers, credentials, OTPs, paths, uploaded filenames, document bytes or conversation text in monitoring events. Server and browser rebuild events with a short allowlist. Both exclude session integrations and filter outbound envelopes to error and transaction events. Server and browser retain scrubbed exception messages, types, code-frame basenames, functions and coordinates. API transactions carry method and route template, status, request reference and scoped tags. The optional user ID is a keyed hash. Sampling is 10% for performance, independent of error capture. WebView handles JS and navigation. MainActivity initializes Sentry Android with native crash handling enabled. The Capacitor bridge uses React without initializing the native SDK again. Android exception values are removed and code frames retained. Validate native crash ingestion on a test device. Only 5xx and network failures get a shared popup. A network-only reference is local to the client. Audit and business data remain in Postgres.
