---
layout: default
title: iOS and Mac apps
parent: Practices
nav_order: 7
---

# iOS and Mac apps

An XCUITest needs control of the screen while you keep working. If a compatible disposable Mac VM is available, put the UI test there.

## Try it

```text
Use the approved Tart runner for this app’s build and XCUITests.
Confirm the input revision, Xcode version and simulator first.
Report failed cases and where to inspect the test result bundle.
Keep the host display free. No deployment or fallback to my desktop.
```

## The run

Confirm the runner can see the exact change, including any approved uncommitted inputs. If a simulator runtime is missing, decide whether to use an approved image with that runtime or leave the check pending.

## What happens

The [Tart integration](/integrations/tart-xcode-runner/) handles the VM. [Deliver](/skills/deliver/) keeps track of which revision was tested and which checks remain.

## What to verify

Before accepting a pass, look for the specific UI test in the result bundle. A successful build with the test skipped leaves the behavior unverified. On a failure, repair the change and rerun that case on the new revision.

## Next

[Check a remote Mac](/what-it-does/run-work-on-another-machine/) or [ship a change](/what-it-does/ship-a-change/).
