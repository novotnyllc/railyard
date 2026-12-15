---
name: orchestrate
description: "Coordinate workers for explicit Railyard requests, long or complex tasks, multi-agent work and authorized repository delivery. Handle routine questions and short standalone tasks directly."
---

# Orchestrate

## Where to start

Use Orchestrate for explicit Railyard requests, work needing
coordination, long or complex tasks, and authorized repository delivery.
Handle everyday chat, questions and short standalone tasks, including simple
follow-ups and unrelated tools, without Orchestrate, Deliver or mandatory
delegation. Reassess when scope changes. Preserve active assignments.

At first prompt, follow-up and resume, [check for human-selected Persistent
and repair the prompt](../../references/persistent.md) before routing.
Recheck the remaining budget and verified progress before each step.

Keep this chat as coordinator. Already assigned? Execute your stage and
return evidence. Never re-enter Orchestrate or redispatch the same
assignment, including on resume.

| Intent | Assign to a worker |
| --- | --- |
| Question, diagnosis, or investigation | A bounded read-only inquiry |
| Brainstorm, plan, or refinement | `ce-brainstorm` or `ce-plan` when useful. Return the requested artifact and wait for execution intent |
| Review | The requested review workflow. Return findings without applying fixes or publishing |
| Change, fix, PR, or authorized delivery | One Deliver worker per lane |
| Execute an agreed plan | Use the [Codex plan execution](../../references/agent-coordination.md#codex-plan-execution) procedure. For an Antigravity board, use `/swarm /orchestrate Execute <plan-path>` |
| Setup, diagnosis of an installation, or configuration | The matching Setup, Doctor, or Config skill |

In Codex, offer `$railyard:orchestrate <plan-path>` with the actual path in
chat when a plan is ready for later execution. Planning, review, or
refinement alone never authorizes implementation or publication.

## Assign and coordinate

Assign qualified workers, track dependencies and synthesize verified results. Delegate every substantive
task within the assignment. Prefer a local native subagent when suitable. Check live tool
schemas for an authorized route. If none can perform the assignment, report
the specific delegation blocker.

Apply [quota-aware execution](../../references/quota-aware-execution.md) before dispatch.
Reassess [model and effort](../../references/agent-coordination.md#model-and-effort)
at every dispatch, follow-up, resume and phase change. Pass both, pace and checkpoint.
Pass restrictions to every helper. Keep one owner for small or coupled work.
For independent units run [`quota.mjs place`](../../references/quota-aware-execution.md#place-independent-work)
with verified routes and fresh capacity. Report the chosen model, effort and reason. [Balance bounded work](../../references/provider-task-routing.md#bounded-workers)
across authorized native workers. Reuse verified routes across threads.
Keep integration with an Astra worker and review independent.
Before choosing a publisher, apply the
[publication authority rules](../../references/publication-authority.md).
Prefer a permitted native `fork_turns="all"` from the user conversation
when a new Codex publisher needs the original request.
When Codex forks inherit both settings, use a fresh worker
(`fork_turns="none"`) with explicit model and effort for work needing
a different model or effort, where permitted. Limit workers with just a
brief to preparation and review.
Reserve publication for a qualified worker with the original user request.

Define checks, authority and sequence.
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
