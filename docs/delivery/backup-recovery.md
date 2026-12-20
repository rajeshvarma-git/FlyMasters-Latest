# Backups and recovery

Shiva owns configuration. Get approval for production changes, including PITR activation, restore, traffic changes and external storage. All steps below are pending. PostgreSQL contains application data and base64 document versions in app_storage. Treat every copy as sensitive.

## Railway

1. Open the project, select production, select the **Postgres** service and open **Backups**. Set both **Daily** and **Weekly** schedules. Verify both schedules and the next successful timestamps. Current retention is six and 27 days respectively. Take a manual backup before enabling PITR.
2. Schedule downtime. In that tab choose **Enable PITR**, confirm, and monitor the database redeploy. Wait for the first full backup and an available restore range. Verify /ready and inspect archive health. Keep both schedules.
3. For either scheduled backup, locate the last good timestamp. Prefer **⋮ → Restore into new service → Confirm**. Inspect the staged service and variables, remove any public exposure, then **Deploy**. For an approved in-place recovery only, stop writers, select the backup's **Restore** button, review the volume change and click **Deploy**. Preserve the previous volume.
4. For PITR, choose a time inside the available window immediately before the incident. Check the timezone. Select **Restore to this moment**, confirm the target and wait for the new database service to finish recovery. Keep writers disconnected from the copy.
5. On a restricted connection compare schema_migrations, application counts, document version counts and a sample file checksum with known-good evidence. Reapply subsequent account erasures and revoke restored sessions before allowing traffic. Verify the environment marker. With approval, pause writers, point the application and backup service DATABASE_URL references at the recovered service, redeploy and check /ready, then test a designated account. Preserve the old database isolated for rollback. Record timestamp, gap, owner and results.

Railway references for [scheduled backups](https://docs.railway.com/volumes/backups) and [point-in-time recovery](https://docs.railway.com/volumes/point-in-time-recovery).

## Nightly external copy

1. On a trusted offline machine run `age-keygen -o flymasters.agekey`. Escrow two protected copies of the private key separately from Railway. Give the job only the age1 public recipient.
2. Create a dedicated private R2 bucket. Grant a bucket-scoped key list, read, write and delete. Set a lifecycle rule expiring objects under flymasters/nightly/ after 30 days as a backstop. Keep version retention consistent. Verify residency and client permission.
3. Add a separate Railway service from this repository, root directory /, no public domain. Under Settings → Config as Code set the config file to /ops/backup/railway.toml before the first deployment. Confirm the backup Dockerfile is selected and no web start command or healthcheck is inherited. In Variables set DATABASE_URL referencing this environment's Postgres, BACKUP_S3_ENDPOINT (HTTPS account endpoint), BACKUP_S3_REGION (auto for R2), BACKUP_S3_BUCKET, BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY, BACKUP_S3_AGE_RECIPIENT and BACKUP_S3_ALERT_URL (private HTTPS webhook accepting a JSON text field routed to Shiva's email). Keep these credentials off the web service. Require TLS on Postgres. Reserve temporary disk for a complete encrypted dump.
4. Under Settings → Cron Schedule verify `15 20 * * *` UTC (01:45 IST). Set restart policy Never. Without settings the job exits disabled. Partial configuration fails. Test on staging first. Verify object size, a simulated failure email and an independent missing-run alarm if no new object appears in 26 hours. A broken webhook, missed start or terminated process cannot alert itself.
5. The job streams compressed pg_dump into age, uploads only ciphertext, checks size and prunes only its own dated keys older than 30 days after verification. Size alone does not prove recoverability.
6. Download one object onto an isolated recovery machine. With an empty, private database selected using a restricted PGSERVICE and no application workers, run the following in Bash. Use a compatible PostgreSQL client and ensure required extensions are available.

```bash
set -eo pipefail
age -d -i flymasters.agekey archive.dump.age | pg_restore --exit-on-error --no-owner --no-privileges -d service=isolated_restore
```

Check restored grants and the environment marker separately. Apply step 5 above. Never use a production dump for ordinary staging QA. A timed restore rehearsal is OPS-B.
