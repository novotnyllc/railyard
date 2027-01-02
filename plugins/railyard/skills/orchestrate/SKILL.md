---
name: orchestrate
description: "Coordinate explicit Railyard requests, long or complex tasks, multi-agent work and authorized repository delivery."
---

# Orchestrate

## Where to start

T3 [captains](../../references/t3.md#captains)/[their workers](../../references/t3.md#captain-assignments) (Product Owner: T3 captain, implicit auto-team; else PM/lead).
Give the outcome or plan path. Apply [smallest system](../../references/smallest-system.md) before [planning/execution](../../references/agent-coordination.md#plan-execution).
Codex `$railyard:orchestrate <plan-path>` · Claude `/railyard:orchestrate <plan-path>` · Swarm `/swarm /orchestrate Execute <plan-path>`.

Already assigned? Return evidence. Never re-enter Orchestrate or redispatch the same assignment. Handle routine questions, short tasks and simple follow-ups without Orchestrate, Deliver or mandatory delegation. Reassess when scope changes. For invocation advice only use [Recommend](../recommend/SKILL.md) and stop.

## Direct invocation

Standalone reviews: [direct review](../../references/lead-relaunch.md#direct-review).
Before dispatch or execution check current lead model and effort from live host metadata. [Assess fit](../../references/agent-coordination.md#recommend-a-relaunch) at any level. Respect pins. Only for verified better quality or lower cost at equal quality, recommend the exact model and effort with one copyable prompt and stop. Never switch the lead automatically.

On intake/follow-up/resume [repair](../../references/persistent.md#human-selected-effort) human-selected Persistent/long work. Freeze checks/exclusions, [persistent.mjs select](../../references/persistent.md#select-the-execution-owner), keep earliest deadlines/limits, [readiness](references/readiness.md) before unattended work.

## Delegate

Check [specialist eligibility](../../references/specialists.md) and on-demand [SMEs](../manage/references/team.md). Delegate remaining substantive tasks [natively](../../references/worker-surfaces.md#harness-boundary); use `dispatch` for [managed launches](../../references/selection-data.md#managed-launches). Report if no authorized route qualifies.

| Intent | Worker |
| --- | --- |
| Inquiry | Read-only investigator |
| Plan | Planner. Return plan and wait for execution intent |
| Review | Return findings without applying fixes or publishing (`thermo-nuclear-review`, `thermo-nuclear-code-quality-review`, `thermos`) |
| Setup | Setup, Doctor or Config |

Offer plans with command/path. Planning, review, or refinement alone never authorizes implementation or publication.

Reassess [model and effort](../../references/agent-coordination.md#model-and-effort) at dispatch/follow-up/resume/checkpoints. [User overrides](../../references/frontier-model-roles.md#user-routing-overrides); [pace](../../references/quota-aware-execution.md#read-the-shared-allowance)/group. Pass restrictions to every helper. Keep one owner for small or coupled work through repairs. Never shadow workers. Run `scripts/route.mjs` via [host protocol](../../references/provider-task-routing.md#host-protocol)+[execution](../../references/persistent.md#long-execution).

[Top-level title](../../references/task-titles.md)/[settlement](../../references/task-titles.md#thread-settlement). [Brief](../../references/agent-coordination.md#worker-briefs-and-evidence) once. Answer the user's latest message first. Prioritize unrelated work without losing open outcomes. Return findings once to the same eligible owner. [Wait for events](../../references/agent-coordination.md#when-the-coordinator-has-nothing-else-to-do) for decisions, exceptions, requested checkpoints or final acceptance. When asking for a decision, give standalone context on what is asked and why it matters, concrete options with the pros, cons, and impact of each choice, and your recommendation with reasoning.

Batch reads and commands. Request change-only summaries, failures, completion and evidence paths. [Show screenshots before T3 visual reports/cleanup](../../references/visual-ui.md). Consider compacting at real boundaries if supported. Preserve task/owner IDs, endpoint, scope, stops, decisions, approvals, reviewed tree, worktrees, limits, pending checks, evidence and next gate. Resume in the same chat without new workers or files.

## As needed

- [Model discovery](../../references/worker-surfaces.md#model-discovery), [client mapping](../../references/worker-surfaces.md#launch), [frontier roles](../../references/frontier-model-roles.md#model-roles); replacements→[handoff checks](../../references/provider-handoffs.md#changing-settings).
- Verify [visible task permissions](../../references/agent-coordination.md#user-visible-tasks). Isolate writing lanes in [worktrees](../../references/agent-coordination.md#worktree-ownership) with owned and forbidden paths.
- Only for explicitly requested or repository-required Compound Engineering (CE) stages including standalone planning and review, apply [local stages](../deliver/references/ce-call-adapter.md#machine-local-stage-routing). A CE plan does not select CE implementation, review or shipping. Complexity never selects CE. Pass model and effort explicitly; prohibit automatic cross-model peers.
- [Swarm](references/antigravity-swarm.md), [CLI workers](references/cli-workers-and-lanes.md) or [remote work](references/remote-execution.md). Keep work local when required.

## Delivery handoff

Assign one [Deliver](../deliver/SKILL.md) [feedback and CI owner](../../references/review-feedback-settlement.md) per PR. Retain eligible owners across dependent PRs through consumer verification. Honor stops/holds. Verify authority per PR, [review](../../references/whole-candidate-review.md) before each push and configured [queues](../../references/merge-queues.md). Clear lead/SME sign-off + fresh non-bypassable adversarial review (challenging solution & PO); ship and merge automatically.
