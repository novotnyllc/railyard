---
title: Chezmoi
nav_order: 1
---
# Chezmoi integration

Use [Fleet Chezmoi in Agent Utilities](https://github.com/novotnyllc/agent-utilities/tree/main/plugins/agent-utilities/skills/fleet-chezmoi) when a dotfile changed on one machine and you need to decide whether to keep it. Chezmoi renders files from your source repository. Roundhouse can coordinate an authorized change across selected hosts.

## Try it

```text
Compare my shell configuration on the two selected machines.
Show what changed in source and what differs after rendering.
Use --no-fetch. No pull, capture, installation or apply.
```

The probe normally fetches Git remote references. With `--no-fetch`, upstream information may be stale. Ask for a fresh comparison before authorizing a change based on remote history.

## The run

Check the source path, rendered target and history on each machine. A difference may be intentional in a machine-specific template. A local edit might belong in source. If the two machines disagree and the origin is uncertain, resolve that before propagation.

## What it adds

Approved scripted pulls and applies require the Roundhouse CLI even for a local target. Review the exact paths and actions before approving a plan. A source capture may commit and publish changes. Treat that as a separate decision from applying a reviewed render.

## Where settings live

Keep dotfile history in Chezmoi. The [Roundhouse store](/roundhouse/store/) records machine configuration and status.

## What to verify

Check each selected path again after the change. If the source or target changed since the plan, compare again and keep unresolved paths untouched.

[See other integrations](/integrations/).
