> This is the target, not what runs today. Backups and the off-site copy are not set up yet. What runs today: [architecture](../ARCHITECTURE.md).

# Release 1 production architecture

Target configuration, pending owner setup and verification. One API instance. PostgreSQL owns sessions, workflow state, catalogue, audit history and base64 documents. Future rate limits use Postgres.

```mermaid
flowchart TD
  W[All web portals] --> API[Railway Node 20 API]
  A[Student Android WebView] --> API
  API --> DB[(Postgres including app_storage)]
  API --> L[Railway JSON logs]
  API --> S[Sentry]
  W --> S
  A --> S
  DB --> V[Railway daily and weekly backups plus PITR]
  DB --> J[Nightly compressed pg_dump and age encryption]
  J --> B[Private off-site S3 bucket]
  J -->|Failure webhook| O[Shiva and on-call email]
  S --> O
  U[External uptime monitor] -->|health and ready| API
  U --> O
```

[Staging](environments.md) uses an independent database and test keys. [Operations](operations-runbook.md) covers incident response. [Backup recovery](backup-recovery.md) covers all three restoration paths.
