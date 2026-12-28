---
layout: default
title: Tailscale SSH
parent: Integrations
nav_order: 5
---

# Tailscale SSH integration

A machine may be reachable over Tailscale while the account, checkout or build tools are wrong. Check each separately before assigning work.

## Try it

```text
Check the approved SSH route over Tailscale. Verify the target
machine, login account and shell. Stop before starting a job or
changing the network. Report mismatches.
```

## The run

Use the configured destination and compare its identity with the enrolled machine. If the address or identity differs from the one expected, stop and [diagnose the connection](/skills/ssh-doctor/).

## What it adds

Tailscale provides a network path. [Fleet readiness](/skills/fleet-readiness/) still checks the actual job requirements. An established SSH session carries no additional authority to deploy or sync.

## What to verify

Record the target and transport alongside the job. If a connection drops, reconnect to the existing [remote session](/skills/remote-mac/) before considering another run.

## Next

[Administer remotely](/what-it-does/administer-remotely/) or [return to integrations](/integrations/).
