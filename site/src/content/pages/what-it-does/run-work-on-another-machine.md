---
layout: default
title: Run work on another machine
parent: Practices
nav_order: 8
---

# Run work on another machine

A delivery needs a native Apple build, while some lint and tests are portable. Orchestrate can place only the Apple stage on an authorized Mac with the required Xcode and SDK. Other stages can run on any eligible platform with the right toolchain and access. Explicit local-only requests stay local.

## Easy path

```text
> Build and test this change, including the iOS simulator check.
```

Orchestrate uses `roundhouse:fleet-readiness` when the placement is authorized. It checks the eligible Mac before assigning the stage. The worker can run a bounded build or test over approved SSH.

## The run

Roundhouse verifies relevant readiness. Railyard checks current load when capacity matters. Eligible environments on the same physical host share capacity. One delivery owner handles PR review and CI while the delivery owner integrates results and verifies the authorized endpoint.

## What happens

Pick a separate worker for independent reasoning or a needed account. A new user-visible task needs a destination the owner permits. Keep optional work local when there is no gain. Surface a required stage without a verified compatible host.

## Proof point

For a long job, record the host, checkout, job ID, reconnect command, and remote log and exit-status locations before launch. Reconnect to the same job before retrying and collect its final status and artifacts. The [fleet-readiness reference](/skills/fleet-readiness/) describes host eligibility.

## Next

[Administer a remote machine](/what-it-does/administer-remotely/) or [read the fleet readiness reference](/skills/fleet-readiness/).
