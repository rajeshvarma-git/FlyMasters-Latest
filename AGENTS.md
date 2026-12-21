# FlyMasters delivery continuity

> New session? Read docs/delivery/MASTER-TRACKER.md (status, plan, pending, decisions) then docs/delivery/HANDOFF.md.
> Update MASTER-TRACKER.md in every batch: batch row, pending list, decisions and deviations.

For FlyMasters implementation and QA batches, read [the delivery record](docs/delivery/README.md) first. Follow the current user request and the existing student sequence. Keep unrelated enhancements in the backlog.

- Record the starting branch, revision, comparison base and existing work. Preserve concurrent changes.
- Keep S01–S28 and T01–T14 stable. Update the affected diagrams, scope rows, student progress and cross-portal checklist when behavior or evidence changes.
- Append the date, implementation SHA, linked PR if known, affected portals and data, verification, unresolved risks and next pass condition in docs/delivery/evidence.md. Use measured effort only. Keep previous failures and fixes traceable.
- Distinguish local tests, skipped checks, browser QA, external delivery and owner acceptance. Never infer deployment from a commit or build.
- At the end of every batch, update the [Admin features status tracker](docs/delivery/admin-features-guide.md#status-tracker) with the date, reviewed revision and affected feature rows. Record built, tested, browser-verified and client-approved separately. Link evidence, preserve pending checks and note when the batch changes no feature status.
- For an authorized development push, refresh the history index after the implementation commit using scripts/delivery-history.py, review the documentation diff and verify the remote branch after pushing. If publishing is outside the task, keep the updates local and report their state.
- Keep credentials, personal data, raw sessions, private client documents and real test messages out of the repository. This guide grants no deployment or production permission.
