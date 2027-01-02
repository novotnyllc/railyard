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

## Can I run a team without T3?

Yes. Start with [native workers](/teams/). [T3 Code](/teams/t3/) adds an option for host-directed delegation. [Compare Persistent, scheduled work and saved initiative state](/why-railyard/#what-keeps-working-after-i-leave) if the goal is to keep working after you leave.

## Does this work on Windows and WSL?

It depends on the step. A native Windows check needs Windows evidence even if WSL launched it. Standalone Codex role sync and local Manage checkpoints need POSIX. Run them in a supported environment such as WSL and verify in the same client. The [installation compatibility notes](/start/install/#compatibility-and-cost) state the CLI and tooling assumptions.

## Is a GitHub remote required? What if there is no test suite?

Ask for local-only work without a remote. If there’s no test suite, name a result you can inspect, such as the output of a sample command. The delivery owner reports which checks ran, which could not run and whether publication is still pending.

## What does it cost?

Railyard is free and open source (MIT). Usage bills through the harness and model provider configured for the run.

## What else gets installed?

[Setup](/skills/setup/#ponytail) installs [Ponytail (DietrichGebert)](https://github.com/DietrichGebert/ponytail) with your authorization. Session startup installs nothing. Railyard uses [Compound Engineering (EveryInc)](https://github.com/EveryInc/compound-engineering-plugin) only for stages you request or the repository requires.

## Does every request need a delivery workflow?

No. Ordinary threads handle routine questions and short standalone tasks directly. A [T3 Captain](/teams/t3/#use-a-t3-captain) delegates even small lookups to a thread. [Orchestrate](/skills/orchestrate/) assigns workers for coordinated, long or complex tasks, authorized repository delivery and explicit Railyard requests. Only authorized shipping work uses Deliver. One delivery owner handles the PR, feedback and CI with native tools by default. Keep any active CE watcher. Orchestrate honors provider and destination permissions.

## What are the formal review receipt and Thermos?

- The [formal review receipt](/delivery/gates/) records candidate identity, coverage, checks, and findings when full review is selected.
- [Thermos](/skills/thermos/) supplies both lenses for the [optional full review](/delivery/gates/) alongside an independent read-only Codex review. Its findings feed the existing settlement owner.
