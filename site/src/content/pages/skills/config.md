---
title: Config
description: Inspect and change repository settings, local team defaults and review levels.
nav_order: 4
---
# Config

Ask [Orchestrate](/skills/orchestrate/) to inspect Railyard’s settings in a Git checkout. You can use the defaults without configuring a team.

```text
Use Railyard Config to show this repository's effective settings,
review level and team revision. Make no changes.
```

Check the repository and whether Railyard is enabled. With Railyard off, its startup notice replaces normal guidance. Ask explicitly to turn it back on before using the workflows.

## Choose a review level

The default **light** includes repository checks and an independent review before the first push. **Full** adds Thermos, an independent read-only Codex reviewer and evidence tracking. **Checks** runs repository checks alone. [Repository requirements](/delivery/gates/) still apply.

## Save a team for this clone

```text
$railyard:manage Save Small as this project's team template.
Show the resulting settings. Launch nothing.
```

This writes the local Git setting `railyard.team`, shared across linked worktrees. It doesn’t change other clones. Template changes preserve explicit overrides. Remove just one role override to resume inheritance, or explicitly request a reset of the entire project team. Verify the result against the prior settings. Concurrent saves require a fresh read. Never remove a competing lock.

Use a private initiative checkpoint instead for work outside Git. See [team examples](/teams/#change-a-team) and the [Config reference](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/skills/config/SKILL.md).
