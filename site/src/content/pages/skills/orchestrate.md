---
layout: default
title: Orchestrate
parent: Skills
nav_order: 2
---

# Orchestrate

Orchestrate runs multi-PR waves and multi-unit plans, and Deliver invokes it when authorized fleet placement could help a stage. It coordinates bounded lanes under one acceptance contract. Routine and local-only work stay local.

## What it adds

Within that requested scope, Orchestrate freezes an objective and acceptance contract, splits the work into dependency-ordered waves with disjoint owned paths, places bounded lanes, and tracks each lane to a terminal result.

| Intent | Start |
| --- | --- |
| Plan a multi-part initiative | A regular thread with `ce-brainstorm` or `ce-plan` |
| Single-PR implementation, fix, or open PR | A regular thread with a plain request or `/deliver` |
| Multi-PR wave or plan execution in Antigravity | A fresh thread with `/swarm /orchestrate Execute <plan-path>`; Deliver's endpoint applies to every PR lane |
| Another host or account, outside Swarm | A regular thread with a plain request or `/orchestrate` |

The skill stays a thin router and loads its adapters only when a run needs them: the Antigravity Swarm board, CLI workers launched through `claude -p`, `codex exec`, `opencode run`, or `ocx`, remote execution on another host, and merge-queue handling when the target repository configures Mergify or a GitHub merge queue.

## How it works

Host, task, and transport evidence feed placement. Dependency-ready lanes can start together, while every handoff carries the same scope, owner, constraints, and evidence contract.

Illustrative request and placement outline:

```text
> Run this delivery across the configured fleet; place each lane only where readiness is complete.
objective=delivery-opaque-01 lanes=2
lane-a=mechanical-sites ready=host+task+transport
lane-b=flush-seam ready=host+task+transport
fanout=2  canonical_writer=integration
```

## When to use persistent effort

Where model choice is open, Orchestrate prefers the latest enabled Astra
(6.3 or newer) for planning, implementation, UI, debugging and integration.
Mechanical work can use direct tools or a lighter worker. Explicit choices,
harness restrictions and CE engine selection still apply.

Use the configured effort for routine work. When effort is open, Ultra
can help with automatic parallel delegation where the coordinator has yet
to split the work. Persistent suits difficult iteration with feedback, such
as a migration with repeatable acceptance tests and a stopping point.
Check quota before extending a run and use normal waits for CI.

Check the chosen model and the actual launch tool. The native picker, CLI
and CE adapter can offer different efforts. If the mode is optional and
unavailable, keep the engine and use supported ordinary effort with
verifiable checkpoints. Report a missing required mode before dispatch.

Give workers observable acceptance checks and let them change tactics
within their assigned scope and permissions. For motion or sound, inspect
an authorized recording on a supported route. Use only permitted frames or
transcripts as alternatives. Report any evidence gaps and retain required
tests and measurements.

## Scope

Orchestrate owns authorized fleet placement, coordination, and synthesis. Use an approved SSH command for bounded remote execution. Use a separate worker for independent reasoning or an authorized account. Use native children for local parallel units and [CE for code implementation across engines](/what-it-does/work-across-harnesses/). Create a user-visible task when it serves the work and an owner-controlled policy permits its destination provider, tenant, audience, and data class. CE owns review settlement and CI for each applicable software lane.

## Source

Ships in the `railyard` plugin.

## Proof point

An actual orchestrated run records each lane's placement, readiness, returned evidence, and terminal state against the agreed acceptance criteria. Record the model and effort when the destination provides them.
