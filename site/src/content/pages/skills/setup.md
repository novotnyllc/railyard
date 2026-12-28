---
layout: default
title: Setup
parent: Skills
nav_order: 7
---

# Setup

Ask [Orchestrate](/skills/orchestrate/) to assign a setup worker. It checks the plugins, marketplaces, tools, and access needed for your request before proposing changes.

```text
Ask Orchestrate to have Setup check this repository for local delivery. Tell me whether
the PR skills are enabled and what’s missing. Don’t install
anything or enroll this machine in a fleet.
```

## What to expect

Look for a short inventory and a next step for each missing tool. Setup checks that the selected skills are enabled. It leaves disabled entries alone and installs only dependencies you authorize through their supported managers. A machine can be ready for local work without any fleet configuration.

## Specialist agents

For Codex, authorize Setup to [sync the specialist agents](/skills/manage/#install-and-check-roles)
after installing or upgrading Railyard. Add `--project` for this project only.
Claude Code loads the agents from its plugin. Check discovery in a fresh
session before relying on the updated definitions.

## Ponytail

Ask “Set up Railyard and its dependencies in Codex and Claude Code.” Setup adds [Ponytail](https://github.com/DietrichGebert/ponytail) from its upstream repository in each selected harness that needs it. In Codex, review its hooks in `/hooks`. Antigravity uses the installed skill directly.

Railyard applies **Ultra** when drafting or accepting a plan, choosing a design or reviewing scope. The agent checks the original request before adopting an extra component from a plan. It uses **Full** for agreed changes, tests and shipping. One Persistent session can do both. Railyard respects explicit levels and opt-outs and leaves shared settings alone.

For an installed tool that stopped working, ask [Doctor](/skills/doctor/) to diagnose the failure. For shared settings and scheduled updates, follow [fleet bootstrap](/start/fleet-bootstrap/).

For Codex, Setup checks `compress_skill_paths` and `step_model_switching`.
[Doctor](/skills/doctor/) can check those settings again after a configuration change.

## Troubleshooting

- **The marketplace is missing:** return to [Install](/start/install/) and add the shared marketplace before asking Setup to inspect plugin state.
- **A plugin is present at the wrong version:** compare the marketplace identity and version, then update through the harness that owns the install.
- **A required tool or credential is absent:** keep the proposed delta visible, install or authenticate through the native owner, and rerun Setup.
- **A host is not ready:** use [Fleet readiness](/skills/fleet-readiness/) to separate project, agent, auth, and transport evidence before enrolling it.
