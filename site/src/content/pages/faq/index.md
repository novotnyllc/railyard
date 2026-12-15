---
layout: default
title: FAQ
nav_order: 5
---

# FAQ

## Railyard vs Roundhouse: do I need both?

No. [Railyard](/start/first-delivery/) coordinates work in a repository. [Roundhouse](/start/first-machine/) checks machines and keeps tools in sync. Use both when you want Railyard to [place a job on a suitable host](/what-it-does/run-work-on-another-machine/).

## Claude Code vs Codex: which harnesses are supported?

Railyard runs in Claude Code and Codex. Use CE to select an external implementation engine from the owning chat, with the destination CLI and account already configured. [Work across harnesses](/what-it-does/work-across-harnesses/)

## Does this work on Windows and WSL?

Treat every operating-system boundary as its own proof surface. The documented support includes macOS, Linux, Windows, and WSL, with native Windows evidence kept distinct from WSL. The [installation compatibility notes](/start/install/#compatibility-and-cost) state the CLI and tooling assumptions.

## Is a GitHub remote required? What if there is no test suite?

Match the receipt to the available delivery surface. A GitHub remote enables a published pull request; a local delivery can still run its checks and name the unavailable publish step. When no suite exists, the route chooses the smallest applicable command and records the verification boundary honestly.

## What does it cost?

Railyard is free and open source (MIT). Usage bills through the harness and model provider configured for the run.

## What else gets installed?

Railyard uses [Compound Engineering (EveryInc)](https://github.com/EveryInc/compound-engineering-plugin) for selected workflow stages. Resolve CE when a stage needs it; startup does not bootstrap workflow dependencies. [Ponytail (DietrichGebert)](https://github.com/DietrichGebert/ponytail) and Superpowers are not Railyard prerequisites.

## Does every request need a delivery workflow?

No. All clients handle routine questions and short standalone tasks directly. [Orchestrate](/skills/orchestrate/) assigns workers for coordinated, long or complex tasks, authorized repository delivery and explicit Railyard requests. Only authorized shipping work uses Deliver. Its worker uses `compound-engineering:ce-commit-push-pr` for PR creation and user-requested PR updates. CE owns one review settlement and CI loop. Orchestrate honors provider and destination permissions.

## What are the formal review receipt and Thermos?

- The [formal review receipt](/delivery/gates/) records candidate identity, coverage, checks, and findings when full review is selected.
- [Thermos](/skills/thermos/) supplies both lenses for the [optional full review](/delivery/gates/) alongside a read-only Codex review (`codex exec -s read-only`). Its findings feed the existing CE owner.
