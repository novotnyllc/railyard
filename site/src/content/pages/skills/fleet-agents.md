---
layout: default
title: Fleet agents
parent: Skills
nav_order: 13
---

# Fleet agents

Compare the tools and settings available to agents on each machine. Check installed versions, enabled plugins, standalone skills, and the source that owns each item.

```text
Compare Codex and Claude Code on the development machines.
Which skills are missing or have duplicate providers?
Show me the differences before making any changes.
```

## How it works

Use [inventory](/skills/fleet-inventory/) to identify versions and provenance. Ask for hashes when matching contents matters. Check the [sync reference](/sync/state-alignment/) before applying changes. A declared item or a successful marketplace refresh alone cannot confirm that a skill is visible in the intended harness.

Promotion proposals remain inert until an operator chooses `roundhouse fleet-accept SLUG`; acceptance moves the unchanged value to its reviewed layer and preserves the proposal trail. Roundhouse self-update has an additional byte boundary: `roundhouse fleet-adopt-pin PLUGIN PIN.json` adopts an authenticated release pin before the plugin that enforces convergence can update itself.

[Check readiness](/skills/fleet-readiness/) again after an update. For packages and schedules, see [Fleet update](/skills/fleet-update/).
