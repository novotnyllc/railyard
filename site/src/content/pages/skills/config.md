---
title: Config
description: Inspect and change repository settings, local team defaults, review levels and PR merge policy.
nav_order: 4
---
# Config

Ask [Orchestrate](/skills/orchestrate/) to inspect Railyard’s settings in a Git checkout. You can use the defaults without configuring a team.

```text
Use Railyard Config to show this repository's effective settings,
review level, merge policy and team revision. Make no changes.
```

Check the repository and whether Railyard is enabled. With Railyard off, its startup notice replaces normal guidance. Ask explicitly to turn it back on before using the workflows.

## Choose a review level

The default **light** includes repository checks and an independent review before the first push. **Full** adds Thermos, an independent read-only Codex reviewer and evidence tracking. **Checks** runs repository checks alone. [Repository requirements](/delivery/gates/) still apply.

## Choose a PR merge policy

The default **manual** (`railyard.merge`) opens a ready PR, settles required checks and automated reviews, resolves valid findings, prevents automatic landing, and hands back for merge approval unless merge was explicitly requested. **Auto** merges through the repository’s normal process once required checks and automated reviews settle and valid findings are resolved, while honoring holds, stops, branch protection and required human approvals.

Set a personal default with `git config --global railyard.merge auto`. A repository setting overrides the personal default across linked worktrees, and resetting it restores inheritance.

## Save a team for this clone

```text
$railyard:manage Save Small as this project's team template.
Show the resulting settings. Launch nothing.
```

This writes the local Git setting `railyard.team`, shared across linked worktrees. It doesn’t change other clones. Template changes preserve explicit overrides. Remove just one role override to resume inheritance, or explicitly request a reset of the entire project team. Verify the result against the prior settings. Concurrent saves require a fresh read. Never remove a competing lock.

Use a private initiative checkpoint instead for work outside Git. See [team examples](/teams/#change-a-team) and the [Config reference](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/skills/config/SKILL.md).
