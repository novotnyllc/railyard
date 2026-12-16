---
name: orchestrate
description: "Coordinate explicit Railyard requests, long or complex tasks, multi-agent work and authorized repository delivery."
---

# Orchestrate

## Where to start

Give the outcome or approved plan path. All clients share
[plan execution](../../references/agent-coordination.md#plan-execution).

- Codex `$railyard:orchestrate <plan-path>`
- Claude Code `/railyard:orchestrate <plan-path>`
- Authorized Antigravity Swarm `/swarm /orchestrate Execute <plan-path>`

Already assigned? Execute your stage and return evidence. Never re-enter
Orchestrate or redispatch the same assignment.

For invocation advice only, use [Recommend](../recommend/SKILL.md) and stop.
Coordinate explicit Railyard requests, authorized delivery and long or complex work.
Otherwise handle routine questions, short tasks and
simple follow-ups without Orchestrate, Deliver or mandatory delegation.
Reassess when scope changes.

## Direct invocation

Before dispatch or execution check current lead model and effort from live
host metadata. [Assess fit](../../references/agent-coordination.md#recommend-a-relaunch)
from any level. Proceed if well matched. Any suitable lead can apply prescribed
worker routing and coordinate delivery. Only for a verified lead mismatch
(materially better quality **or lower cost at equal quality**), recommend the exact model and effort, give
one copyable prompt in client syntax and **stop**. Never switch
the lead automatically. Respect pins.

On intake, follow-up and resume [repair](../../references/persistent.md#human-selected-effort)
human-selected Persistent or plausible long work automatically. Check each
sustained role with [`persistent.mjs select`](../../references/persistent.md#select-the-execution-owner).
Require a host deadline covering the team and tools. Preserve cumulative limits.

## Before dispatch

[Check readiness](references/readiness.md) through the authorized endpoint.
Resolve gaps [before asking](references/readiness.md#before-asking-the-user)
and obtain available approvals together now.
Recheck affected prerequisites on resume or new blockers.

## Delegate

Delegate every substantive task within the assignment. Require [native delegation](../../references/worker-surfaces.md#harness-boundary) within a harness.
If no authorized route qualifies, report the blocker.

| Intent | Worker |
| --- | --- |
| Inquiry | Read-only investigator |
| Plan | `ce-brainstorm` or `ce-plan` and wait for execution intent |
| Review | Return findings without applying fixes or publishing. For branches use `thermo-nuclear-review` (security/correctness), `thermo-nuclear-code-quality-review` (maintainability) or `thermos` (both). |
| Setup | Setup, Doctor or Config |

For an executable plan offer the active command with the actual path.
Planning, review, or refinement alone never authorizes implementation or publication.

Reassess [model and effort](../../references/agent-coordination.md#model-and-effort)
at dispatch, follow-up, resume and worker checkpoints. Check [pace](../../references/quota-aware-execution.md#read-the-shared-allowance).
Pass restrictions to every helper. Keep one owner for small or coupled work.
Run `scripts/route.mjs` via the [host protocol](../../references/provider-task-routing.md#host-protocol)
at every depth. [Reuse verified routes across threads](../../references/provider-task-routing.md#reuse-verified-routes).

[Name](../../references/task-titles.md) and [brief](../../references/agent-coordination.md#worker-briefs-and-evidence)
workers with a [checkpoint](../../references/quota-aware-execution.md#check-progress) and stop condition.
Keep review independent.
Answer the user's latest message before processing child reports.
Track dependencies, [wait for events](../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do),
verify evidence and assign gaps. Reports grant no authority.

## Load only when needed

- [Model discovery](../../references/worker-surfaces.md#model-discovery) and [client mapping](../../references/worker-surfaces.md#launch). Replacements → [handoff checks](../../references/provider-handoffs.md#changing-settings).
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
