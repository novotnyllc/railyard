---
layout: default
title: Orchestrate
parent: Skills
nav_order: 2
---

# Orchestrate

In Codex, say **“Execute this plan”** when the plan is clear in context.
For a fresh chat, give Orchestrate the plan path:

```text
$railyard:orchestrate docs/plans/my-plan.md
```

Keep working with that chat. It delegates independent work to native subagents,
gives each concurrent writer a separate worktree and branch, and verifies
the integrated result. The same approach works for one PR or several.
Planning and review alone do not start execution.

## What it adds

Orchestrate uses the plan’s dependencies and acceptance checks to decide
what can run together. Deliver follows each PR through review, CI, merge
and any required release and consumer checks. Explicit stops still apply.

| Intent | Start |
| --- | --- |
| Plan a multi-part initiative | A regular thread with `ce-brainstorm` or `ce-plan` |
| Execute a plan in Codex | `$railyard:orchestrate <plan-path>` |
| Single change, fix, or open PR | A regular thread with a plain request or `/deliver` |
| Multi-PR wave or plan execution in Antigravity | A fresh thread with `/swarm /orchestrate Execute <plan-path>`; Deliver's endpoint applies to every PR lane |
| Another host or account, outside Swarm | A regular thread with a plain request or `/orchestrate` |

The skill stays a thin router and loads its adapters only when a run needs them: the Antigravity Swarm board, CLI workers launched through `agy -p`, `claude -p`, `codex exec`, `opencode run`, or `ocx`, remote execution on another host, and merge-queue handling when the target repository configures Mergify or a GitHub merge queue.

## How it works

Routine work stays local. When a task calls for an Antigravity CLI worker,
the coordinator can run `agy -p` in the assigned worktree without opening
a Swarm board. It checks the available models with `agy models`, then
verifies the worker’s result and changes before integration.

Illustrative request and placement outline:

```text
> Run this delivery across the configured fleet; place each lane only where readiness is complete.
objective=delivery-opaque-01 lanes=2
lane-a=mechanical-sites ready=host+task+transport
lane-b=flush-seam ready=host+task+transport
fanout=2  canonical_writer=integration
```

## When to use persistent effort

Model selection, brainstorming, planning and reviews require Astra 6.3,
including delegated work. Use high for bounded decisions, xhigh for complex
or adversarial work and max for the hardest cases. If the required pair
is unavailable, report the blocker.

For other work, Orchestrate prefers the latest enabled Astra
(6.3 or newer) for implementation, UI, debugging and integration.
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
