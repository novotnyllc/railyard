---
layout: default
title: State alignment
parent: Sync
nav_order: 1
---

# What converges, per harness

Roundhouse can review and journal an item even when it has no automatic installer for that category. Use [inventory](/skills/fleet-inventory/) to verify what the target can actually use.

## Manager-verb table

| Category | What Roundhouse does |
| --- | --- |
| `plugins` | Refreshes Claude marketplaces and uses Claude’s plugin manager. Codex handles its own marketplace sync and reinstalls. |
| `skills` | Checks presence and visibility. A plugin supplies its own skills. A missing standalone skill needs a source, eligible skill roots and npm’s `npx`. |
| `hooks` | Checks plugin trust. Standalone hooks stay held. |
| `config_files` | Reports managed keys. Routine sync leaves hand-edited values in place. |
| `agents`, `mcp_servers`, `projects` | Resolves, reviews and journals the declaration. The store pass does not install an agent, configure a server or clone a project. |
| `runtimes.node` | Manages the default Node.js version with fnm for managed npm packages. |

## One item, end to end

To investigate a missing standalone skill, check the effective setting and its source definition on the enrolled host.

```sh
roundhouse fleet-explain skills.my-review
roundhouse fleet-pending
```

For an approved install, Roundhouse uses skills.sh through `npx` with an explicit `--skill` selection, even for a single-skill repository. It checks that the skill is visible to the intended agents. If the manager is missing, the item stays held. Existing skills retain their manager’s update metadata.

Check [Fleet agents](/skills/fleet-agents/) for versions and provenance. A presence check alone cannot confirm that two hosts have identical files.

## Plugin updates and trust

The fast pass checks for changes in plugin marketplaces. A full pass refreshes all of them. Plugin items and their definitions skip the canary wait. Other review and identity checks still apply.

Codex syncs its own Git marketplaces when its app server starts. Roundhouse can trigger that sync and check the result. A Roundhouse hold cannot prevent Codex from syncing installed plugins. [Hook trust](/roundhouse/security/marketplace-trust/) is a separate decision. A new, never-trusted hook needs approval even when the plugin is installed.
