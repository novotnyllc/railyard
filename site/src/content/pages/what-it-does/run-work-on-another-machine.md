---
layout: default
title: Run work on another machine
parent: Practices
nav_order: 8
---

# Run work on another machine

A delivery needs a native Apple build, while some lint and tests are portable. Orchestrate can place only the Apple stage on an authorized Mac with the required Xcode and SDK. Other stages can run on any eligible platform with the right toolchain and access. Explicit local-only requests stay local.

## Try it

```text
Use Roundhouse to check whether the selected Mac can run the iOS
simulator test on my exact change. Compare both commit SHAs, staged
and unstaged changes, and untracked files. Check Xcode, the simulator,
access and load. Report ready, not ready or unknown. No build or edits.
```

Check [the two working trees](/skills/fleet-readiness/#decide-whether-the-task-can-run). A clean Mac at the right SHA will still miss an uncommitted change on the laptop. Request a plan for moving the exact inputs without disturbing either checkout. If anything is unknown, stop.

## The run

Only when the target is ready and approved, continue in the same conversation.

```text
Use Railyard to run only the iOS simulator stage on the verified Mac.
Keep the portable checks here. Report the tested revision, local
changes, test output and any failures. No publication or deployment.
```

## What happens

The assigned worker rechecks the target and capacity, runs the approved command and reports the result to the delivery owner. Environments sharing a physical machine also share capacity. If authorization or the checkout changes, recheck before continuing.

## What to verify

For a long job, record the host, checkout, job ID, reconnect command, and remote log and exit-status locations before launch. Reconnect to the same job before retrying and collect its final status and artifacts. The [fleet-readiness reference](/skills/fleet-readiness/) describes host eligibility.

## Next

[Administer a remote machine](/what-it-does/administer-remotely/) or [read the fleet readiness reference](/skills/fleet-readiness/).
