---
layout: default
title: Fleet auth
parent: Skills
nav_order: 15
---

# Fleet auth

Treat credentials as custody-bound capabilities: verify presence, health, and recovery metadata while their values remain inside the system entrusted with them. Readiness becomes visible while secret custody stays intact.

## What it adds

Fleet auth verifies metadata, paths, file modes, native stores, encrypted references, and reauthentication commands on the selected machine.

## How it works

Each artifact declares a strategy, portability class, verification command, and optional reauthentication path. The resulting readiness report distinguishes healthy, missing, stale, and held artifacts for operations.

```text
Check the configured auth artifacts for host-a and show presence without revealing values.
```

Illustrative result

```plaintext
artifact=github-cli strategy=reference state=present mode=0600
artifact=codex-session strategy=native-store state=healthy
artifact=package-feed strategy=reference state=held reason=reauthentication
secrets=withheld
```

## Scope

Fleet auth owns artifact metadata and verification. Secret values remain with the configured custody system.

## Source

Ships in the `roundhouse` plugin.

## What to verify

```plaintext
host=host-a artifact=github-cli
presence=present mode=0600 verification=passed
value=withheld custody=operator
result=ready
```
