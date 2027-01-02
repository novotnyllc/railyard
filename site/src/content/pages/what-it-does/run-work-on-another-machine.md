---
layout: default
title: Run work on another machine
parent: Practices
nav_order: 8
---

# Run work on another machine

A delivery may need a native Apple build on a Mac while portable lint and tests stay local. In T3 Code, use **linked environments** first; outside T3 Code, fall back to **Roundhouse and SSH**. Explicit local-only requests always stay local.

## In T3 Code: linked environments

1. **Link the target machine in T3 Code** so it appears in your linked environments.
2. **Ask your T3 Code captain to run that stage remotely.** The captain inspects linked environments, checks the target project and available models on that machine, and pushes the branch when needed.
3. **Review one combined result.** The captain delegates the remote stage directly to the linked machine (or hands off the thread when continuing there) and brings back the evidence alongside your local checks.

```text
Run the iOS simulator suite on my linked Mac against this branch.
Keep the portable tests local and report the tested SHA and results.
```

## Without T3 (SSH + Roundhouse)

When working outside T3 Code — or when you need machine inventory, package updates, or readiness checks — use [Roundhouse](/skills/fleet-readiness/) over SSH.

### Check readiness first

```text
Use Roundhouse to check whether the selected Mac can run the iOS
simulator test on my exact change. Compare both commit SHAs, staged
and unstaged changes, and untracked files. Check Xcode, the simulator,
access and load. Report ready, not ready or unknown. No build or edits.
```

Check [the two working trees](/skills/fleet-readiness/#decide-whether-the-task-can-run). A clean Mac at the right SHA will still miss an uncommitted change on the laptop. If anything is unknown, stop.

### Run the verified stage

Only when the target is ready and approved, continue in the same conversation.

```text
Use Railyard to run only the iOS simulator stage on the verified Mac.
Keep the portable checks here. Report the tested revision, local
changes, test output and any failures. No publication or deployment.
```

The assigned worker rechecks the target and capacity, runs the approved command over SSH (using a named tmux session for long jobs), and reports the result to the delivery owner. Environments sharing a physical machine share capacity.

## Next

[T3 Code captains](/teams/t3/), [Administer a remote machine](/what-it-does/administer-remotely/), or [read the fleet readiness reference](/skills/fleet-readiness/).
