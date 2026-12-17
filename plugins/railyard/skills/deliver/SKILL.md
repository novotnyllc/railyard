---
name: deliver
description: "Ship Orchestrate assignments through review, merge, release and consumer checks."
---

# Deliver

Start a new request through [Orchestrate](../orchestrate/SKILL.md#where-to-start),
including one that names Deliver. Once assigned a shipping lane, act as its
codebase maintainer. Own scope, integration, verification, and completion.

## Endpoint

For authorized repository work, a plain implementation, fix, or open-PR
request includes review, CI, and confirmed merge through the repository's
normal process. Proceed without a separate merge or shipping request.
Complete required release or deployment and verify the actual consumer.
Installing or updating Railyard grants no privileges or approval.

Honor explicit plan-only, diagnosis-only, review-only, local-only, push-only,
PR-only, and no-merge requests. For a push-only or PR-only endpoint, apply the
[publication hold rules](references/ce-call-adapter.md#merge-authorization-at-publication)
before a new head can trigger automatic landing. Advice and investigation
requests carry no publication authority. A child inherits the caller's
endpoint and cannot expand it.
Open new PRs ready for review. Never create a draft PR or convert a PR
to draft. Preserve existing drafts, holds, branch rules and required human approvals.

## Assigned lane

Keep the assigned scope, pace and [checkpoints](../../references/quota-aware-execution.md)
through release. Return usage at handoff.
Reassess [model and effort](../../references/agent-coordination.md#model-and-effort)
at each dispatch, follow-up, resume, repair and phase change.
[Discover models](../../references/worker-surfaces.md#model-discovery) on the destination.
Use `route.mjs` and the [host protocol](../../references/provider-task-routing.md#host-protocol)
for wrappers and nested workers separately. Keep the engine, watcher and publisher
locks. Recheck the current owner before resuming or handing off.
Apply [native v2](../../references/native-selection.md) to opted-in ordinary Codex children.
Keep specialized review programs and CE engine selection on their existing paths.
For Persistent [validate the brief](../../references/persistent.md) before launch or resume.
Verify [publication authority](../../references/publication-authority.md) before
each external write, including merge, release and deployment.
Use the [shared guidance](../orchestrate/references/readiness.md) without repeating intake.
Report new dependencies or useful fleet placement to the coordinator.
Never invoke Orchestrate from the assigned lane or redispatch the same work.
Follow [worktree ownership](../../references/agent-coordination.md#worktree-ownership)
for each writing lane and [task rules](../../references/agent-coordination.md#user-visible-tasks)
for permitted delegates.

## Stages

Skip completed stages. Resume verified work at the [push gate](#before-every-push).
For bounded edits work locally and verify directly. Select only
the needed Compound Engineering (CE) skills under the [CE adapter](references/ce-call-adapter.md).
Read each selected skill and only the adapter sections for its stage.
Start with [stage routing](references/ce-call-adapter.md#machine-local-stage-routing).
For publication include [publishing](references/ce-call-adapter.md#publishing)
and [merge authorization](references/ce-call-adapter.md#merge-authorization-at-publication). Report missing
stages and use the supported manager only within existing authority.
Preserve installed sources and caches. Use the PR stage even for small changes.

| Need | Stage |
| --- | --- |
| Consequential design or substantial planning | `ce-brainstorm` or `ce-plan` |
| Difficult diagnosis | `ce-debug` |
| Structured implementation | `ce-work` |
| Coordinated workflow | Reuse or start `lfg` |
| Create PRs or push user-requested commits to existing PRs, including inside workflows | `compound-engineering:ce-commit-push-pr` |
| Dependent PRs | `gh-stack` |
| Bounded feedback repair | `ce-resolve-pr-feedback` |

## Before every push

Pass the [local review policy](../../references/whole-candidate-review.md)
to every publisher, including feedback and CI repairs. Honor the selected
level. Default `light` requires repository checks and independent review
of the whole first change. Review routine repairs against the reviewed
head, including affected behavior. Repeat full coverage if scope or risk
changes materially or coverage is uncertain. Reuse matching CE reviews.
For `full` also keep receipts and the ledger and run [both passes](#end-of-pr-review).

Load [merge queues](../../references/merge-queues.md) when the repository
configures Mergify or a GitHub merge queue, before the first publication.
Let an authorized queue enforce required gates without a routine hold.
Verify any necessary protection before each publication.

## One review and CI owner

CE alone owns review settlement and CI. Keep the existing CE or LFG
watcher. For a single PR use the [pipeline handoff](references/ce-call-adapter.md#watch-ownership).
Hand ready PRs without a watcher to `ce-babysit-pr` immediately.
Include [repair instructions](references/ce-call-adapter.md#repairs-during-the-ce-watch)
when starting the watcher. Send all findings and the
[feedback policy](../../references/review-feedback-settlement.md) as a
project settlement requirement. Group repairs into one checked push.
Refresh checks on head changes and advance ready PRs promptly.

## End-of-PR review

For a `full`-level candidate run these in parallel before push and settlement.
Reuse only with unchanged candidate and inputs. Send combined findings
and coverage to the CE owner.

- `railyard:thermos`
- An independent [read-only Codex reviewer](../../references/worker-surfaces.md#launch) with the [required model and effort](../../references/agent-coordination.md#model-and-effort), prompted to review the complete diff against `<base>`

Report findings only. CE still settles review and CI.

## Delivery tail

During the CE watch, apply [hold release rules](../../references/merge-queues.md#holds)
before final settlement if a verified hold or queue condition prevents
settlement. Continue the same watch. After CE settles or the adapter verifies
that only an optional reviewer remains, continue to the authorized endpoint.
Stop before landing if scope excludes it.

For authorized landing follow [landing and consumer verification](references/landing.md).
Recheck the head and permissions, prove the merge on the intended base,
complete required releases and verify consumers in order.

## Shape and pace

Aim for one concern per PR and at most 500 changed lines when practical.

Tests never take more than 10 minutes: the full local suite and every CI
test job. Within scope parallelize, shard or trim fixtures to meet the limit without losing coverage. Report out-of-scope delays.

## Verification and reporting

Use native tools or CE to verify the outcome with [appropriate evidence](../../references/agent-coordination.md#worker-briefs-and-evidence)
and required repository checks. Inspect results directly. If a check fails,
use its evidence to change approach within scope. Before retrying a failed write,
check whether it took effect. Stop on approval denial. Continue independent
work around a blocker. Ask before substituting a different outcome. Report what passed,
what remains unverified and any blocker at the requested endpoint.
