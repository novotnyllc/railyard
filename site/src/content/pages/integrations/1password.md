---
layout: default
title: 1Password
parent: Integrations
nav_order: 3
---

# 1Password integration

Use 1Password for credentials and [Fleet Auth](/skills/fleet-auth/) to check whether the target machine can use them. Keep values out of chat, logs and Git.

## Try it

```text
Check the configured auth prerequisites for this build on the
selected host. Return only presence, verification status and any
needed sign-in. No credential values, installs or changes.
```

## The run

A file can be present after access expires. Confirm the configured check succeeded for the correct account. If interactive sign-in is required, use the approved client on the target, then repeat the check.

## What it adds

The [Roundhouse store](/roundhouse/store/) can describe a secret reference, portability, file permissions, verification and reauthentication. A reference alone grants no access. Some credentials must be established separately on each machine.

## What to verify

Match the machine, account and verification result to the requested build. Keep blocked credentials out of the build until the approved check succeeds.

## Next

[Check job readiness](/skills/fleet-readiness/) or [compare integrations](/integrations/).
