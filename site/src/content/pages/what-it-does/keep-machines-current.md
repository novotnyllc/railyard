---
title: Keep machines current
nav_order: 3
---
# Keep machines current

One developer can use a new skill and another still gets the old instructions. Check which installation each client actually reads before updating anything.

## Try it

```text
Use Roundhouse to compare the selected machines. Show plugin versions,
source revisions, skill locations and the manager for each difference.
Plan only. Don't install, remove or sync anything.
```

## The run

Start with [fleet inventory](/skills/fleet-inventory/). A newer version label can coexist with an older source revision. Check the installed files and manager before approving an update.

## What happens

Ask [Fleet Update](/skills/fleet-update/) for the exact changes, target machines, approvals and a way to verify the result. Apply only the approved plan. Reopen each affected client and verify the skill or plugin is available in a fresh conversation.

## What to verify

A historical cross-platform setup exposed three sources of false confidence. Non-login SSH sessions missed user-installed tools. A newer version still pointed to an older marketplace revision. A successful WSL check left native Windows unverified. Compare the login environment, source revision and actual client separately. Record unresolved machines and why each is held.

## An update that looked successful

[Roundhouse #46](https://github.com/novotnyllc/roundhouse/pull/46) fixed a problem where package managers added after initial setup were ignored. The initial tests passed. The PR credits Railyard’s Thermos review with catching how to handle missing settings and when to announce a refresh. [The resulting code](https://github.com/novotnyllc/roundhouse/blob/828a169fa905d02505c399d1ad92c1af3a5eb75d/plugins/roundhouse/scripts/lib/fleet-run.sh#L4365-L4392) checks for a successful write first.

[The marketplace picked up the change](https://github.com/novotnyllc/marketplace/commit/f0f8a152f938cba0c60099ec837c14713420da1e). You’d still need to check the installed version and resulting settings on each machine before calling an update complete.

## Next

[Distribute a skill](/what-it-does/distribute-a-skill/), [compare client settings](/sync/state-alignment/) or [read about the Roundhouse store](/roundhouse/store/).
