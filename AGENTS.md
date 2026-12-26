# Rules for every person and AI working on Fly Masters

Read [the tracker](docs/delivery/MASTER-TRACKER.md) first, then [the architecture](docs/ARCHITECTURE.md).

## Building

- One step per branch, started from the latest `main`. One pull request for it.
- Do only what the task lists. Report anything else you find in the pull request, under "Found, not fixed".
- Never merge, deploy, or change live data or settings. The Lead merges after Shiva's yes.
- Preserve other people's work. Never force-push a shared branch.
- Follow the rules in the architecture page. If the task needs a different design, stop and ask.

## Testing

- Reproduce the issue with a test that fails, then fix it.
- Test in two branches that are not Head Office, and as each role the change touches.
- Run the full suite on Node 20 with PostgreSQL, the type check and both builds. Zero skipped.
- Say plainly what was tested automatically, in a browser, on live, and what was not tested.

## Recording

- Put your results in the pull request text. The template asks for them.
- **Do not edit files in `docs/delivery`.** The Lead updates the tracker, issue list and test log after each merge. This replaces the earlier rule to update evidence, history, checklists and guides in every batch.
- Update a page outside `docs/delivery` only when your change makes it wrong.
- Never write credentials, personal data, private client documents or details of an access or security weakness in this repository. It is public. Tell the Lead in chat.
