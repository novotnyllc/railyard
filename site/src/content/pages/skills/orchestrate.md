---
layout: default
title: Orchestrate
parent: Skills
nav_order: 1
---

# Orchestrate

Orchestrate is the entry point for every Railyard request. Ask in plain language
or invoke Orchestrate by name. Keep the current chat as coordinator, even for
one local task. It assigns the work and synthesizes the evidence. If no
authorized worker is available, it reports the blocker.

| Intent | Assigned worker |
| --- | --- |
| Question or investigation | A worker with the relevant read-only tools |
| Brainstorm or plan | A planning worker, using CE when useful |
| Review | The requested reviewer, who returns findings |
| Change, fix, or PR | A Deliver worker who owns the authorized shipping endpoint |
| Execute an agreed plan in Codex | Give Orchestrate the plan path, as in `$railyard:orchestrate docs/plans/my-plan.md` |
| Execute a wave in Antigravity | Use `/swarm /orchestrate Execute <plan-path>` to coordinate the agreed plan |

Plans and reviews stop at the requested artifact. Later execution needs
its own authorization. Workers carry out the assigned stage without
re-entering Orchestrate.

The skill stays a thin router and loads its adapters only when a run needs them: the Antigravity Swarm board, CLI workers launched through `agy -p`, `claude -p`, `codex exec`, `opencode run`, or `ocx`, remote execution on another host, and merge-queue handling when the target repository configures Mergify or a GitHub merge queue.

## How it works

Routine work stays local. When a task calls for an Antigravity CLI worker,
the coordinator can run `agy -p` in the assigned worktree without opening
a Swarm board. It checks the available models with `agy models`, then
checks returned evidence before handing off to the integration worker.

Illustrative request and placement outline:

```text
> Run this delivery across the configured fleet; place each lane only where readiness is complete.
objective=delivery-opaque-01 lanes=2
lane-a=mechanical-sites ready=host+task+transport
lane-b=flush-seam ready=host+task+transport
fanout=2  canonical_writer=integration
```

## When to use persistent effort

When Astra 6.3 coordinates the work, every subagent uses `gpt-6.3-astra`,
including nested helpers. Choose the lowest effort that meets the task's
requirements. Use low for mechanical edits with simple checks, medium for
routine implementation and debugging, and high for complex features or
difficult debugging. Raise effort when checks reveal a reasoning gap.
Keep the same effort when retrying a transient tool failure.

With any coordinator, model selection, brainstorming, planning and reviews
require Astra 6.3, including delegated work. Use high for bounded decisions, xhigh for complex
or adversarial work and max for the hardest cases. If the required pair
is unavailable, report the blocker.

When the model is open, Orchestrate prefers the latest enabled Astra
(6.3 or newer) for implementation, UI, debugging and integration.
A worker can use native tools for mechanical work. Explicit choices,
harness restrictions and CE engine selection still apply.

When effort is open, Ultra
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

Orchestrate handles assignment, dependency order, authorized placement, and
synthesis. A worker runs bounded commands over approved SSH when useful and
honors local-only constraints. Create a user-visible task only for a permitted
provider, tenant, audience, and data class. CE owns review settlement and CI
for each applicable shipping lane.

## Source

Ships in the `railyard` plugin.

## Proof point

An actual orchestrated run records each lane's placement, readiness, returned evidence, and terminal state against the agreed acceptance criteria. Record the model and effort when the destination provides them.
