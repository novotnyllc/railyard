---
name: deliver
description: "Ship Orchestrate assignments through review, merge, release and consumer checks."
---

# Deliver

Start a new request through [Orchestrate](../orchestrate/SKILL.md#where-to-start),
including one that names Deliver. Once assigned a shipping lane, act as its
codebase maintainer. Own scope, integration, verification, and completion.

## Endpoint

For a [T3 captain assignment](../../references/t3.md#captain-assignments),
the thread handling the PR owns the watch until ready or stopped. Observe the
captain's stated scope, publication limit, and bounded review repair rounds
(two rounds default; workers stop at round 2 and report back; only the
PO/captain may grant one targeted converging critical round up to a hard
ceiling of 3) even under `auto`. Later parent/captain follow-up holds,
`do-not-merge`, PR-only, or stop updates immediately supersede the initial
brief and `railyard.merge=auto`.

Merge authority follows the effective `railyard.merge` setting (`railyard:config`,
default `manual`; repository local Git config overrides global `git config --global
railyard.merge <mode>`), unless the user explicitly states a narrower or wider
endpoint:

- **`manual` (default):** for a plain implementation, fix, or open-PR request,
  open a ready PR, wait for required checks and automated reviews to settle,
  resolve valid findings, apply the
  [publication hold rules](../../references/merge-queues.md#holds) before a new
  head can trigger automatic landing, and hand back for merge approval. Proceed
  through merge, required release or deployment, and consumer verification only
  when the user explicitly requests or approves landing.
- **`auto`:** for authorized repository work, a plain implementation, fix, or
  open-PR request includes review, CI, and confirmed merge through the
  repository's normal process once required checks and automated reviews settle
  and valid findings are resolved. Proceed without a separate merge or shipping
  request. Complete required release or deployment and verify the actual
  consumer.

Installing or updating Railyard grants no privileges or approval.

Honor explicit stops regardless of `railyard.merge`. A plan-only, diagnosis-only,
review-only or local-only request excludes publication. Push-only excludes PR
creation. Push-only, PR-only and no-merge exclude landing. Apply the
[publication hold rules](../../references/merge-queues.md#holds)
before a new head can trigger automatic landing. Advice and investigation
requests carry no publication authority. A child inherits the caller's
endpoint and cannot expand it.
Open new PRs ready for review. Never create a draft PR or convert a PR
to draft. Pass this restriction to every publishing stage, including LFG and
stack updates. Preserve existing drafts, holds, branch rules and required human approvals.

## Assigned lane

Keep scope and [checkpoints](../../references/quota-aware-execution.md) through release. Reuse the current owner, grants and [readiness](../orchestrate/references/readiness.md). Verify scope, permissions and destination before each external write, including merge, release and deployment. Never invoke Orchestrate from the assigned lane or redispatch the same work.

Reassess [model and effort](../../references/agent-coordination.md#model-and-effort) at dispatch and resume. Apply `route.mjs` via the [host protocol](../../references/provider-task-routing.md#host-protocol) separately to wrappers and nested workers. Require [lane isolation](../../references/agent-coordination.md#worktree-ownership). Preserve engine, publisher and watcher locks. Report new dependencies or useful fleet placement to the coordinator.
For delegates check [available models](../../references/worker-surfaces.md#model-discovery), [visible task permissions](../../references/agent-coordination.md#user-visible-tasks) and [briefs](../../references/agent-coordination.md#worker-briefs-and-evidence).

## Stages

Skip completed stages. Locate the entry point and relevant tests first. Read targeted ranges of large files, expanding as needed. Reuse unchanged context and request only deltas on follow-up. Use native tools by default, including Git and the target forge CLI for PRs. Keep one owner through implementation, behavior checks, repair and authorized publication. For dependent PRs use `gh-stack`.

Use Compound Engineering (CE) only for explicitly requested or repository-required stages. Follow the [CE adapter](references/ce-call-adapter.md) for those stages alone. Preserve active CE workflows. Report a missing required stage without substituting another engine.

## Before every push

Verify the account, repository, audience, visibility, reviewed history,
payload, target ref and base. Stop on uncertainty or extra destinations.
For private origins run [the origin check](scripts/check-push-origin.mjs)
from the checkout with Node and one independently verified, credential-free URL.
Stop on a mismatch or failure. Keep both streams private and report only the match.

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

The delivery owner follows [feedback and CI](../../references/review-feedback-settlement.md) directly. Preserve an existing watcher instead of starting another. For selected CE settlement follow [watch ownership](references/ce-call-adapter.md#watch-ownership).

## End-of-PR review

For a `full`-level candidate run these in parallel before push and settlement.
Reuse only with unchanged candidate and inputs. Send combined findings
and coverage to the settlement owner.

- `railyard:thermos`
- An independent [read-only Codex reviewer](../../references/worker-surfaces.md#launch) with the [required model and effort](../../references/agent-coordination.md#model-and-effort), prompted to review the complete diff against `<base>`

Report findings only. Reviewers never start a watcher.

## Delivery tail

When a hold or queue condition prevents settlement, apply the [hold release rules](../../references/merge-queues.md#holds) and continue the same watch. Stop before landing if scope excludes it.

For authorized landing follow [landing and consumer verification](references/landing.md).
Recheck the head and permissions, prove the merge on the intended base,
complete required releases and verify consumers in order. Keep the same eligible owner through source publication, dependent catalog updates, local upgrades, consumer verification and repairs within scope. For each repository verify destination and authority separately and satisfy its own required checks and independent review gates. Check installed trust before considering any hook migration.

## Shape and pace

Aim for one concern per PR and at most 500 changed lines when practical.

Apply [focused verification](../../references/smallest-system.md#verification)
throughout delivery.

## Verification and reporting

To continue this lane in another thread use [Handoff](../handoff/SKILL.md).

For [visual UI verification in T3](../../references/visual-ui.md), workers
hand off safe screenshots and leave cleanup to the lead. The lead must verify inline
delivery before reporting results or deleting selected files. Otherwise
report the gap and keep only permitted retry evidence.

Before handoff, confirm evidence for each requested behavior including later corrections through the actual entry point. Reuse it across phases while inputs are unchanged. For fixes first reproduce the failure unless CI evidence already identifies the cause. Trace inputs to the visible result. When sources can disagree, test conflicting values and missing data against an independently calculated expectation. Verify the intended path ran without silent fallback. Prove results, state and recovery at the cheapest sufficient layer, with integration checks where components interact. Keep required suites. Check the observable outcome once after installation. Cleanup needs no new proof of unchanged source. Report changes, evidence, unverified behavior and blockers. Reconcile uncertain writes before retrying. Stop on approval denial.

Verification and delivery workers may bundle compatible checks within a single approval boundary into one reviewable script per phase (for example, one read-only verification script for one target environment), with explicit script review before execution, scoped credentials and targets, redacted logs, strict error propagation and immediate stop on denial. Never bundle unrelated privileged operations or cross-boundary mutations to evade review.
