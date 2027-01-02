---
title: Config
description: Inspect and change repository settings, opt-out, review levels and PR merge policy.
nav_order: 4
---
# Config

Ask [Orchestrate](/skills/orchestrate/) to inspect Railyard’s settings in a Git checkout. You can use the defaults without any repository configuration.

```text
Use Railyard Config to show this repository's effective settings,
review level, and merge policy. Make no changes.
```

Check the repository and whether Railyard is enabled. With Railyard off (`railyard.off`), its startup notice replaces normal guidance across linked worktrees. Ask explicitly to turn it back on before using the workflows.

## Choose a review level

The default **light** includes repository checks and an independent review before the first push. **Full** adds Thermos, an independent read-only Codex reviewer and evidence tracking. **Checks** runs repository checks alone. [Repository requirements](/delivery/gates/) still apply.

## Choose a PR merge policy

The default **manual** (`railyard.merge`) opens a ready PR, settles required checks and automated reviews, resolves valid findings, prevents automatic landing, and hands back for merge approval unless merge was explicitly requested. **Auto** merges through the repository’s normal process once required checks and automated reviews settle and valid findings are resolved, while honoring holds, stops, branch protection and required human approvals.

Set a personal default with `git config --global railyard.merge auto`. A repository setting overrides the personal default across linked worktrees, and resetting it restores inheritance.

## Personal routing overrides

For standing personal model or routing preferences, edit `~/.config/railyard/routing-override.md`. See the [Config reference](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/skills/config/SKILL.md).
