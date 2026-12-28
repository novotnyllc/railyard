---
layout: default
title: Roundhouse
nav_order: 1
has_children: true
---

# Roundhouse

Roundhouse helps you answer two questions about your machines. **Which host can run this job?** **Which tools or settings have drifted?** Use it in Codex or Claude Code on its own, or pair it with [Railyard](/delivery/) to place work on a suitable host.

[Install Roundhouse](/start/install/) and [inspect your first machine](/start/first-machine/). You don’t need a shared store for inventory.

## Check a machine before using it

Ask in chat about a host and project in your [configuration](/roundhouse/configuration/).

```text
Can host-a run the tests for web-app? Check the repository,
runtime and credentials. Compare local and target commit SHAs,
staged, unstaged and untracked changes. Return ready, not ready
or unknown for this exact change. No edits, transfers or builds.
```

[Fleet readiness](/skills/fleet-readiness/) starts with a CLI preflight, then checks the job’s requirements. For example, the host might be reachable but have the wrong checkout. Expect the reason and the next action before you send work there.

## Keep tools in sync

[Create a private fleet store](/start/fleet-bootstrap/) to share settings, skills, plugins, and packages. A host combines fleet, operating system, group, and local settings, then checks the signed change and any required canary evidence before updating tools through their own managers.

To investigate a missing plugin on an enrolled host, substitute its name and the configured machine in this read-only check.

```sh
roundhouse fleet-explain host-a plugins.railyard
roundhouse fleet-pending
```

The first command explains which layer set the desired value. The second reports open alerts. Compare the host’s [journal and applied record](/roundhouse/store/#receipt-paths) with [current inventory](/skills/fleet-inventory/) to see what actually reached the machine.

## Operate a fleet

- [Configuration](/roundhouse/configuration/) maps machines, projects and transports.
- [Store](/roundhouse/store/) shows how a host override changes a shared default.
- [Convergence](/roundhouse/convergence/) follows a change through review, rollout and verification.
- [Operating commands](/roundhouse/operating/) help inspect a hold or roll back a change.
- [Security](/roundhouse/security/) explains enrollment, signatures and privilege boundaries.
- [Scaling](/desired-state/scaling/) covers evidence retention as the fleet grows.

[Roundhouse source](https://github.com/novotnyllc/roundhouse) · [Releases](https://github.com/novotnyllc/roundhouse/releases) · [Review history](https://github.com/novotnyllc/roundhouse/pulls)
