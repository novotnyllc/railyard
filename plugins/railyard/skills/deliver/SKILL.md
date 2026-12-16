---
name: deliver
description: "Ship authorized Orchestrate assignments through review, merge, release and consumer verification."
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
Respect draft status, holds, branch rules and required human approvals.

## Assigned lane

Keep the assigned scope, pace and [checkpoints](../../references/quota-aware-execution.md)
through release. Return usage at handoff.
Reassess [model and effort](../../references/agent-coordination.md#model-and-effort)
at each dispatch, follow-up, resume, repair and phase change.
For Persistent [validate the brief](../../references/persistent.md) before launch or resume.
Verify [publication authority](../../references/publication-authority.md) before
each external write, including merge, release and deployment.
Report new dependencies or useful fleet placement to the coordinator.
Never invoke Orchestrate from the assigned lane or redispatch the same work.
Follow [worktree ownership](../../references/agent-coordination.md#worktree-ownership)
for concurrent writers and [task rules](../../references/agent-coordination.md#user-visible-tasks)
for permitted delegates.

## Stages

Skip completed stages. After verified implementation resume at the [push gate](#before-every-push).
For bounded edits work locally and verify directly. Select only
the needed Compound Engineering (CE) skills under the [CE adapter](references/ce-call-adapter.md).
Read each selected skill and its applicable adapter section. Report missing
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
Verify its hold before every push to an auto-landing PR, on every endpoint.

## One review and CI owner

CE alone owns review settlement and CI. Keep the existing CE or LFG
watcher. For a single PR use the [pipeline handoff](references/ce-call-adapter.md).
Assign any unwatched PR to `ce-babysit-pr`.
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
- `codex exec -s read-only` with the [required model and effort](../../references/agent-coordination.md#model-and-effort), prompted to review the complete diff against `<base>`

Report findings only. CE still settles review and CI.

## Delivery tail

After CE settles, the adapter verifies that only an optional reviewer
remains, or a workflow-owned queue hold is released under
[merge queues](../../references/merge-queues.md#holds) without waiting on
CE, stop at the authorized endpoint.

1. Refresh the PR before landing. Confirm its repository, base, and reviewed
   head, authority, draft and holds, required checks and
   approvals, and review resolution. If the head has changed, return to local
   review and CE settlement or hold-release checks for it. Resolve unknowns before landing.
2. Follow the repository's merge policy. With an automatic queue such as
   Mergify or GitHub's merge queue, follow
   [merge queues](../../references/merge-queues.md#landing) and observe it
   land. For a direct merge, use `gh pr merge <number> --repo <owner/repo>
   --match-head-commit <reviewed-sha>` with the repository's configured merge
   strategy. Follow
   `gh-stack` in dependency order for managed stacks. A race or refusal
   calls for a fresh PR read and resolution through the configured path.
3. Verify GitHub reports the PR merged to the intended base. Fetch the base
   and confirm it contains the merge commit. Run the smallest applicable
   post-merge source check.
4. Complete required release or deployment steps within scope. For plugins, publish required marketplace pins
   and update the intended installation through its supported manager. Do not
   expand one target into unrelated fleet work or edit installed cache files.
5. Verify any required deployed or installed result at the actual consumer. Check plugin files and relevant runtime behavior. For configuration and
   settings, consumer verification is reading the value back where it is
   consumed (the config file, or a CLI readback of the effective value). Live-process adoption,
   restarts, inference canaries, and testing third-party tools' internals are
   out of scope unless the user asks.
6. Include PR, merge and release links where applicable.

## Shape and pace

Aim for one concern per PR and at most 500 changed lines when practical.

Tests never take more than 10 minutes: the full local suite and every CI
test job. Fix slow suites by parallelizing, sharding or trimming fixtures. Keep the limit and coverage.

## Verification and reporting

Use native tools or CE to verify the outcome with [appropriate evidence](../../references/agent-coordination.md#worker-briefs-and-evidence)
and required repository checks. Inspect results directly. If a check fails,
use its evidence to change approach within scope. Before retrying a failed write,
check whether it took effect. Stop on approval denial. Continue independent
work around a blocker. Ask before substituting a different outcome. Report what passed,
what remains unverified and any blocker at the requested endpoint.
