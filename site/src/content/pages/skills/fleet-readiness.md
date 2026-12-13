---
layout: default
title: Fleet readiness
parent: Skills
nav_order: 11
---

# Fleet readiness

Use the Roundhouse skill to answer a specific question about a configured machine. For example, ask in chat with your actual host and project names.

```text
Can host-a run the iOS simulator tests for web-app?
Check the checkout, Xcode, simulator, and access.
Report blockers without starting a build or changing the host.
```

## Check prerequisites first

The CLI preflight checks tools, launcher availability, SSH naming, private remote verification, and the privilege lane. Replace `host-a` with a name from [your configuration](/roundhouse/configuration/).

```sh
roundhouse fleet-readiness host-a
```

A local machine with the tools installed but no verified store remote can report these rows.

```text
ok       host-a   tools            jj and yq present
FINDING  host-a   remote-posture   remote is not verified-private for the configured URL
roundhouse: fleet-readiness found 1 finding(s)
```

A finding makes the command exit nonzero. Check the URL and [verify the private remote](/start/fleet-bootstrap/) before relying on fleet sync. A `PENDING` privilege lane can leave ordinary work available while privileged maintenance waits. The CLI performs no repairs.

For an SSH target, check the actual remote and run `roundhouse fleet-verify-remote` there before syncing. The remote doctor can report `ok` even when no origin is configured. Codex remote-control hosts need separate [controller evidence](/integrations/codex-remote-control/).

## Decide whether the task can run

Even a clean preflight cannot establish that an iOS simulator is available. The skill combines [inventory](/skills/fleet-inventory/), [project](/skills/fleet-projects/), [agent](/skills/fleet-agents/), [authentication](/skills/fleet-auth/), and transport evidence for the requested job. Expect **ready**, **not ready**, or **unknown**, with the reason and next action for each host.

Railyard’s [Orchestrate](/skills/orchestrate/) uses that assessment to [place authorized work](/what-it-does/run-work-on-another-machine/). A reachable SSH session alone proves neither agent access nor permission to dispatch.
