---
layout: default
title: Tart Xcode Runner
parent: Integrations
nav_order: 2
---

# Tart Xcode Runner

[Tart Xcode Runner](https://github.com/novotnyllc/tart-xcode-runner) is an optional way to run Xcode builds and UI tests in a disposable macOS VM. Use it when a test needs its own screen or a clean environment.

## Try it

```text
Check whether our Tart runner supports this Xcode version and
simulator runtime. Show how the VM would receive my exact change
and where the result bundle would be saved. Plan only.
```

## The run

Confirm the image, scheme, dependencies, signing requirements and tests before launching. A VM built from committed sources may omit uncommitted changes. Compare the test input with the change under review.

## What it adds

After you approve the [app validation](/what-it-does/ios-and-mac-apps/), the runner supplies a separate desktop. The delivery owner retains responsibility for review, repairs and any authorized release.

## What to verify

Keep the tested revision, image, build status and executed test cases with the result bundle. Report unavailable or skipped tests separately. Testing in a simulator leaves physical device behavior unverified.

## Next

[Read the runner setup](https://github.com/novotnyllc/tart-xcode-runner) or [return to integrations](/integrations/).
