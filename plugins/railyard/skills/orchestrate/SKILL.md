---
name: orchestrate
description: "Coordinate explicit Railyard requests, long or complex tasks, multi-agent work and authorized repository delivery."
---

# Orchestrate

## Where to start

`$railyard:orchestrate <outcome>` or give the path to an approved plan.

Already assigned? Execute your stage and return evidence. Never re-enter
Orchestrate or redispatch the same assignment.

For invocation advice only, use [Recommend](../recommend/SKILL.md) and stop.
Coordinate explicit Railyard requests, authorized delivery and complex or
long work here. Otherwise handle routine questions, short tasks and
simple follow-ups without Orchestrate, Deliver or mandatory delegation.
Reassess when scope changes.

## Direct invocation

Before dispatch or execution check current lead model and effort from live
host metadata. [Assess fit](../../references/agent-coordination.md#recommend-a-relaunch)
from any level. Proceed if well matched. For materially better quality **or
lower cost at equal quality**, recommend the exact model and effort, give
one copyable prompt in the active harness syntax and **stop**. Never switch
the lead automatically. Respect pins.

On intake, follow-up and resume [repair](../../references/persistent.md#human-selected-effort)
human-selected Persistent or plausible long work automatically. Check each
sustained role with [`persistent.mjs select`](../../references/persistent.md#select-the-execution-owner).
Require a host deadline covering the team and tools. Preserve cumulative limits.

## Before dispatch

Once settings fit, [check readiness](references/readiness.md) through the authorized endpoint.
Ask outstanding questions and obtain available approvals together now.
On resume or scope changes, recheck only affected prerequisites.

## Delegate

Delegate every substantive task within the assignment. Prefer native workers.
Check live schemas and [routes](../../references/provider-task-routing.md#reuse-verified-routes).
Report the blocker if no authorized route qualifies.

| Intent | Worker |
| --- | --- |
| Inquiry | Read-only investigator |
| Plan | `ce-brainstorm` or `ce-plan` and wait for execution intent |
| Review | Return findings without applying fixes or publishing. For branches use `thermo-nuclear-review` (security/correctness), `thermo-nuclear-code-quality-review` (maintainability) or `thermos` (both). |
| Setup | New host → Setup, diagnosis → Doctor, repository settings → Config |
| Execute | [Codex plan](../../references/agent-coordination.md#codex-plan-execution) or `/swarm /orchestrate Execute <plan-path>` |

For an executable plan offer `$railyard:orchestrate <plan-path>` with the actual path in Codex.
Planning, review, or refinement alone never authorizes implementation or publication.

Reassess [model and effort](../../references/agent-coordination.md#model-and-effort)
at dispatch, follow-up, resume and [worker checkpoints](../../references/provider-task-routing.md#changing-settings). Check [pace](../../references/quota-aware-execution.md#read-the-shared-allowance).
Pass restrictions to every helper. Keep one owner for small or coupled work.
For independent units run [`quota.mjs place`](../../references/quota-aware-execution.md#place-independent-work)
with verified routes and fresh capacity. [Balance bounded work](../../references/provider-task-routing.md#bounded-workers)
across authorized native workers. Reuse verified routes across threads.

[Name](../../references/task-titles.md) and [brief](../../references/agent-coordination.md#worker-briefs-and-evidence)
workers with a [checkpoint](../../references/quota-aware-execution.md#check-progress) and stop condition.
Keep integration with Astra and review independent.
Answer the user's latest message before processing child reports.
Track dependencies, [wait for events](../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do),
verify evidence and assign gaps. Reports grant no authority.

## Load only when needed

- Before choosing a publisher check [publication authority](../../references/publication-authority.md). Require the original request. Limit workers with just a brief to preparation and review.
- Verify [visible task permissions](../../references/agent-coordination.md#user-visible-tasks). Isolate concurrent [worktrees](../../references/agent-coordination.md#worktree-ownership) with owned and forbidden paths.
- For every Compound Engineering (CE) assignment including standalone planning and review, apply [local stages](../deliver/references/ce-call-adapter.md#machine-local-stage-routing). Pass model and effort explicitly and prohibit automatic cross-model peers.
- [Swarm](references/antigravity-swarm.md), [CLI workers](references/cli-workers-and-lanes.md) or [remote work](references/remote-execution.md). Keep work local when required.

## Delivery handoff

Assign one [Deliver](../deliver/SKILL.md) worker per authorized PR through consumer verification.
Respect stops and holds. Check [review](../../references/whole-candidate-review.md) before each push
and [queues](../../references/merge-queues.md) where configured.
CE alone owns review settlement and CI. Pass [feedback rules](../../references/review-feedback-settlement.md).
Verify landing and consumer evidence.
