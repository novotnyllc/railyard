---
layout: default
title: Start here
nav_order: 2
has_children: true
---

# Start here

Begin with one outcome you can prove. Install the smallest useful surface, make one delivery on the machine you already trust, and add fleet capabilities when you request placement or convergence. This sequence builds confidence from working evidence and keeps the operating model easy to understand.

If a command or gate stops, use the [troubleshooting guide](/troubleshooting/) before changing the delivery path.

## First delivery example

Start with [Orchestrate](/skills/orchestrate/). It assigns a Deliver worker for an implementation or fix, even a small local one. CE owns review settlement and CI. Deliver follows the repository’s merge process and confirms the PR landed. Show the actual checks and post-merge evidence. Roundhouse supplies readiness when authorized fleet placement helps a stage.

- [Install](/start/install/) — add Railyard to Claude Code, Codex, or both; Roundhouse is optional for fleet work.
- [First delivery](/start/first-delivery/) — go from one sentence to a verified merge on one machine.
- [First machine](/start/first-machine/) — establish a readable fleet baseline and a readiness proof.
- [Bootstrap a fleet](/start/fleet-bootstrap/) — create the private store, signed genesis, verified remote, and first convergence.

## What happens around your request

The assigned worker can use native tools for routine work or use a focused CE workflow where it helps.

Run repository checks and one independent [local review](/delivery/gates/) of the whole change before the first push. Use `compound-engineering:ce-commit-push-pr` to publish it. CE owns feedback and CI, and batches repair pushes. Review each repair and its affected behavior before publishing again.

Orchestrate prefers local subagents and uses existing fleet permissions when another host can help. Create user-visible tasks only for destinations the owner permits.

A request can name a different implementation engine for [CE cross-engine work](/what-it-does/work-across-harnesses/).

## Choose the path

| You want | Start with |
| --- | --- |
| Reviewed code delivery | [First delivery](/start/first-delivery/) |
| Fleet inventory and readiness | [First machine](/start/first-machine/) |
| A new private fleet | [Bootstrap a fleet](/start/fleet-bootstrap/) |
| Both | Install both plugins, then follow the two paths independently |

The delivery system and fleet system each produce value on their own. With both installed, their integration adds readiness-aware placement.

Railyard and Roundhouse provide the implementation evidence behind this way of working. Their [delivery source](https://github.com/novotnyllc/railyard) and [fleet source](https://github.com/novotnyllc/roundhouse) keep releases and review history visible beside the guide.
