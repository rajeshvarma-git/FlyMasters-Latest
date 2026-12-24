# Resolution plan

24 Dec 2026 · production `8ad3760` · **HOLD: not ready to launch**

This is the working order for every open bug. It replaces Batch 1 and 2 in [UAT-23DEC.md](../UAT-23DEC.md) and earlier bug orders. [MASTER-TRACKER.md](../MASTER-TRACKER.md) stays the source for overall status.

| Read | For |
|---|---|
| [BUGS.md](BUGS.md) | Every bug, cause, fix and pass condition, by step |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Why the bugs repeat, and the shared parts that stop them |
| [MONITORING.md](MONITORING.md) | What is recorded today, what is missing, and the design |
| [phone-layout.patch](phone-layout.patch) | Tested fix for BUG-95 |

## Order

Each Codex chat works on one step at a time. The two chats run side by side.

| Main Dev | UI |
|---|---|
| 0 Monitoring | 3 Public website |
| 1 Branches and dates | 10 Student screens on phones |
| 2 Sign-in and sign-up | 5 Applications and journey (screens) |
| 4 Documents and checklists | 6 Universities |
| 5 Applications and journey (server, staff) | 7 Notifications and chat (screens) |
| 7 Notifications and chat (server, staff) | 2 Sign-in and sign-up (screens) |
| 8 Leads and calls | 9 One student page (BUG-45) |
| 9 Staff admin and HR | |

BUG-25 is shared: Main Dev builds its server part in step 2, before UI finishes step 3.

```mermaid
flowchart LR
  A[Reproduce with a failing test] --> B[Fix: Blocker, High, Medium]
  B --> C[Search for the same mistake]
  C --> D[PR: one step]
  D --> E{Claude review}
  E -- change --> B
  E -- ok --> F{Shiva: yes to merge}
  F --> G[QA on the live site]
  G -- fail --> B
  G -- pass --> H[Next step]
```

## A step is finished when

1. Each bug has a test that failed before the fix and passes after it.
2. Allowed and refused cases pass in two branches that are not Head Office.
3. The receiving person sees the right result after a reload.
4. The full suite, typecheck and both builds pass.
5. QA passes it on the live site. Merged is not finished.

Low items wait until the last step of each chat.

## Launch gate

- No open Blocker or High
- Backup taken and one restore tested
- Privacy and Terms approved by Fly Masters
- Real document lists for the launch countries
- A test alert reached a named person from server, web and Android
- New Android build tested on two phones

## Data changes

Repairs of old records are a separate job: verified backup, dry run, Shiva's written yes, then run. Do not delete the quoted USA university rows. They hold 55,341 bachelor's courses and must be merged.

## After launch

Automatic checklists, laptop layout, email service, one ranked list, accept an offer in the app, fit ratings, Play Store and iOS.
