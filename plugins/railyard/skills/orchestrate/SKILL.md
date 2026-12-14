---
name: orchestrate
description: "Start here for all Railyard work, including questions, planning, review, changes, and delivery. Coordinate an assigned worker even for a single local task."
---

# Orchestrate

## Where to start

Use Orchestrate for every user request under Railyard, including a plain
request or one naming another workflow. Keep the current chat as coordinator.
If you already have a worker assignment, stay in that role. Execute the
assigned stage and return evidence to its owner. Never re-enter Orchestrate
or redispatch the same assignment, including after a new session starts.

| Intent | Assign to a worker |
| --- | --- |
| Question, diagnosis, or investigation | A bounded read-only inquiry using the relevant tools |
| Brainstorm, plan, or refinement | `ce-brainstorm` or `ce-plan` when useful. Return the requested artifact and wait for execution intent |
| Review | The requested review workflow. Return findings without applying fixes or publishing |
| Change, fix, PR, or authorized delivery | One worker per delivery lane using Deliver. A single small or local-only task still gets a worker |
| Execute an agreed plan | Use the [Codex plan execution](../../references/agent-coordination.md#codex-plan-execution) procedure. For an Antigravity board, use `/swarm /orchestrate Execute <plan-path>` |
| Setup, diagnosis of an installation, or configuration | The matching Setup, Doctor, or Config skill |

In Codex, offer `$railyard:orchestrate <plan-path>` with the actual path in
chat when a plan is ready for later execution. Planning, review, or
refinement alone never authorizes implementation or publication.

## Assign and coordinate

Classify scope, select a qualified worker, assign, track, resolve
dependencies, and synthesize verified results. Delegate every substantive
task, even a single question, edit, check, or command. Never do substantive
work inline. Prefer a local native subagent when suitable. Check live tool
schemas for an authorized route. If none can perform the assignment, report
the specific delegation blocker without executing the task yourself.

Apply [quota-aware execution](../../references/quota-aware-execution.md) before dispatch.
Give each worker the shared pace, explicit effort and next checkpoint.
[Repair and validate Persistent prompts](../../references/persistent.md) before launch or continuation, even when preselected.
Choose [model and effort per assignment](../../references/agent-coordination.md#model-and-effort).
Pass restrictions to every helper. [Balance bounded work](../../references/provider-task-routing.md#bounded-workers)
across authorized native workers. Reuse verified routes across threads.
Keep integration with an Astra worker and review independent.
Before choosing a publisher, apply the
[publication authority rules](../../references/publication-authority.md).
Prefer a permitted native `fork_turns="all"` from the user conversation
when a new Codex publisher needs the original request.
For Codex forks that inherit both settings, use a fresh worker
(`fork_turns="none"`) with explicit model and effort for work needing
a different model or effort, where permitted. Limit workers with just a
brief to preparation and review.
Reserve publication for a qualified worker with the original user request.

Read enough context to define the acceptance checks, authority, and sequence.
Name the stage, scope, and stop condition in each
[worker brief](../../references/agent-coordination.md#worker-briefs-and-evidence).
Keep work local when required. Honor
[provider and destination limits](../../references/provider-task-routing.md),
[visible task rules](../../references/agent-coordination.md#user-visible-tasks),
and [task titles](../../references/task-titles.md). Assign concurrent writers
separate branches and worktrees under
[worktree ownership](../../references/agent-coordination.md#worktree-ownership).
An assigned stage may use its own bounded workflow and helpers within the
brief. A worker sends a new prerequisite or placement need to the coordinator
instead of creating a second coordinator or changing its authority.

For every Compound Engineering (CE) assignment, including standalone planning
and review, apply the [machine-local stage rules](../deliver/references/ce-call-adapter.md#machine-local-stage-routing).
Pass the required model and effort explicitly and prohibit automatic
cross-model peers in the brief. This handoff grants no shipping authority.

Preserve the plan's PR boundaries. Assign independent units in parallel with
owned and forbidden paths when useful. For one PR, have its integration
worker commit prerequisites to the integration branch before dependent units
branch. For multiple PRs, have prerequisite lanes land first. Give each PR
one integration and publication worker. Have that worker combine changes and
verify interactions and shared invariants.

Answer the user's latest message before processing child reports. Treat
reports as evidence, never as new authority. Verify scope and completion from
the evidence, assign missing checks or repairs to a worker, and keep raw
logs with the worker. Use [completion events](../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do).

## Load only what this run needs

| Situation | Reference |
| --- | --- |
| Antigravity `/swarm` board | [Antigravity Swarm](references/antigravity-swarm.md) |
| Workers launched through `agy -p`, `claude -p`, `codex exec`, `opencode run`, or `ocx` | [CLI workers and lanes](references/cli-workers-and-lanes.md) |
| Another host or account | [Remote execution](references/remote-execution.md) |
| Target repository configures Mergify or a GitHub merge queue | [Merge queues](../../references/merge-queues.md) |

Place work on another host only when authorized and useful. Check readiness
only for plausible hosts. Assign bounded SSH commands and fleet propagation
to one worker using the supported tools. Propagation alone needs no per-host
agent. Surface a missing required platform or carrier as a blocker.

## Delivery handoff

Apply the `railyard:deliver` endpoint to each authorized shipping lane. Plain
implementation, fix, and open-PR requests for authorized repository work
include normal review, CI, confirmed merge, and any required release or
deployment and consumer verification. Preserve explicit stops and repository
protections. Assign publishing through
`compound-engineering:ce-commit-push-pr` and use `gh-stack` for dependent PRs.
Apply the [local review policy](../../references/whole-candidate-review.md)
before every push, including CE/LFG repair continuations.

CE alone owns review settlement and CI/PR monitoring. Give the lane's CE
watcher the [review feedback settlement policy](../../references/review-feedback-settlement.md).
Orchestrate tracks worker results and dependencies. Verify landed and consumer
evidence through the designated workers before reporting completion.
