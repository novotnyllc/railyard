---
layout: default
title: FAQ
nav_order: 5
---

# FAQ

## Railyard vs Roundhouse: do I need both?

No. [Railyard](/start/first-delivery/) coordinates work in a repository. [Roundhouse](/start/first-machine/) administers machines, checks readiness, and keeps tools in sync. Use both when you want Railyard to run jobs on non-T3 hosts over SSH or inspect machine health.

## How do OpenCodex, T3 linked environments, and Roundhouse divide responsibilities?

Each tool owns one layer:

- **OpenCodex** handles account pooling and failover (register one pooled endpoint per provider in T3 Code; separate instances only for hard trust, billing, or program boundaries).
- **T3 linked environments** handle running remote agent work on another machine from T3 Code.
- **Roundhouse** handles machine administration, inventory, dotfile/tool parity, and non-T3 readiness.

## Claude Code vs Codex: which harnesses are supported?

Railyard runs in Claude Code and Codex. Use CE to select an external implementation engine from the owning chat, with the destination CLI and account already configured. [Work across harnesses](/what-it-does/work-across-harnesses/)

## Can I run a team without T3?

Yes. Start with [standalone Railyard teams](/teams/) in Codex or Claude Code. Inside T3 Code, pair Railyard with a [T3 Code captain](/teams/t3/) — see [how the three options compare](/teams/t3/#compare-your-options). [Compare Persistent, scheduled work and saved initiative state](/why-railyard/#what-keeps-working-after-i-leave) if the goal is to keep working after you leave.

## Does this work on Windows and WSL?

It depends on the step. A native Windows check needs Windows evidence even if WSL launched it. Standalone Codex role sync and local Manage checkpoints need POSIX. Run them in a supported environment such as WSL and verify in the same client. The [installation compatibility notes](/start/install/#compatibility-and-cost) state the CLI and tooling assumptions.

## Is a GitHub remote required? What if there is no test suite?

Ask for local-only work without a remote. If there’s no test suite, name a result you can inspect, such as the output of a sample command. The delivery owner reports which checks ran, which could not run and whether publication is still pending.

## What does it cost?

Railyard is free and open source (MIT). Usage bills through the harness and model provider configured for the run.

## What else gets installed?

[Setup](/skills/setup/#ponytail) installs [Ponytail (DietrichGebert)](https://github.com/DietrichGebert/ponytail) with your authorization. Session startup installs nothing. Railyard uses [Compound Engineering (EveryInc)](https://github.com/EveryInc/compound-engineering-plugin) only for stages you request or the repository requires.

## Does every request need a delivery workflow?

No. Ordinary threads handle routine questions and short standalone tasks directly. A [T3 Code captain](/teams/t3/) delegates all execution to worker threads. [Orchestrate](/skills/orchestrate/) assigns workers for coordinated, long or complex tasks, authorized repository delivery and explicit Railyard requests. Only authorized shipping work uses Deliver. One delivery owner handles the PR, feedback and CI with native tools by default. Keep any active CE watcher. Orchestrate honors provider and destination permissions.

## What are the formal review receipt and Thermos?

- The [formal review receipt](/delivery/gates/) records candidate identity, coverage, checks, and findings when full review is selected.
- [Thermos](/skills/thermos/) supplies both lenses for the [optional full review](/delivery/gates/) alongside an independent read-only Codex review. Its findings feed the existing settlement owner.
