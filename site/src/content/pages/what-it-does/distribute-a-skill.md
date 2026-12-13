---
layout: default
title: Distribute a skill
parent: Practices
nav_order: 4
---

# Distribute a skill

You’ve tested a review skill on one machine. Before sharing it, check whether a plugin supplies it or a standalone source owns it.

## Easy path

```text
Check which development machines can use this skill in Codex
and Claude Code. Show the source, missing prerequisites and
proposed changes. Stop before installing anything.
```

For a standalone skill, check that the source and selected skill name are correct. Each target needs `npx` and skill roots for the intended agents. For a bundled skill, manage the plugin that supplies it.

## Roll out and verify

After reviewing the proposal, authorize the changes you want. Use the [group layer](/roundhouse/store/) to share settings with the development machines. Each host evaluates its own effective setting. [Canary evidence](/roundhouse/security/canary-evidence/) gates applicable changes. Plugins and their definitions skip the canary wait.

Check the [journal outcome](/sync/#worked-receipt) on each host, then ask [Fleet agents](/skills/fleet-agents/) to confirm the skill is visible. Compare file hashes if identical contents matter. A missing installer can hold one machine while others succeed.
