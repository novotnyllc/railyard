---
name: deliver
description: "Fulfill an authorized shipping assignment from Orchestrate through the requested review, merge, release, and consumer verification endpoint."
---

# Deliver

Start a new request through [Orchestrate](../orchestrate/SKILL.md#where-to-start),
including one that names Deliver. Once assigned a shipping lane, act as its
codebase maintainer. Own scope, integration, verification, and completion.
Identify the observable result and use native tools or Compound Engineering
(CE) to verify it.

## Endpoint

For authorized repository work, a plain implementation, fix, or open-PR
request includes review, CI, and confirmed merge through the repository's
normal process. Use this intent without a separate merge or shipping request.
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

Treat the assignment as a scope limit. Carry the assigned pace and
[request checkpoints](../../references/quota-aware-execution.md) through CE,
verification, repairs and release. Return consumption evidence at handoff.
Reassess [model and effort](../../references/agent-coordination.md#model-and-effort)
on every dispatch, follow-up, resume and phase change, including repairs.
For Persistent, [repair and validate the brief](../../references/persistent.md)
before launch or resumption. Verify
[publication authority](../../references/publication-authority.md) before
each external write, including merge, release and deployment. Run a
bounded fix locally when appropriate. Report new dependencies or useful fleet
placement to the coordinator. Never invoke Orchestrate from the assigned
lane or redispatch the same work. Resume at the
[publication gate](#before-every-push) after verified implementation and skip
completed stages. Apply [worktree ownership](../../references/agent-coordination.md#worktree-ownership)
to concurrent writers and the
[user-visible task rules](../../references/agent-coordination.md#user-visible-tasks)
to any permitted workflow delegates.

## Stages

| Work | Execution |
| --- | --- |
| Bounded, understood fix or mechanical edit | Assigned worker edits and runs focused verification |
| Consequential design choice | `compound-engineering:ce-brainstorm` |
| Substantial planning with dependencies or unclear implementation | `compound-engineering:ce-plan` |
| Difficult diagnosis | `compound-engineering:ce-debug` |
| Implementation that benefits from a structured work stage | `compound-engineering:ce-work` |
| Coordinated planning, implementation, review, and shipping | `compound-engineering:lfg` |
| Review a PR before settlement | [End-of-PR review](#end-of-pr-review) |
| Create a PR or push user-requested commits to an existing PR | `compound-engineering:ce-commit-push-pr` |
| Watch or drive an existing PR, including review and CI repairs | `compound-engineering:ce-babysit-pr` |
| Resolve one bounded batch of review feedback | `compound-engineering:ce-resolve-pr-feedback` |

Select only the stages needed. Use the PR creation and push stage even
inside another workflow. Follow each selected CE skill's `SKILL.md`
under [CE call semantics](references/ce-call-adapter.md). Reuse an active
LFG workflow. Use `gh-stack` for related dependent PRs. If a stage is missing,
report it and use the supported manager within existing authority. Keep
installed skill sources and caches untouched.

## Before every push

Pass the [local review policy](../../references/whole-candidate-review.md) to
every publisher, including CE feedback and CI repair stages. The default
`light` level requires repository checks and one independent local review of
the complete change before the first push. A completed CE review of the same
candidate can fulfill it. Apply the shared policy’s severity and focused verification rules.

For a repair batch, review the changes since the last reviewed head and the
behavior they affect, then run the required checks and push once. Repeat the
whole-change review when the design or risk materially changes or prior review
coverage cannot be established. Keep receipts, the delivery ledger, and the
paired specialist passes for explicitly selected `full` review. Honor an
explicit `checks` selection.

Load [merge queues](../../references/merge-queues.md) when the repository
configures Mergify or a GitHub merge queue, before the first publication.
Verify its hold before every push to an auto-landing PR, on every endpoint.

## One review and CI owner

CE alone owns review settlement and CI/PR monitoring. Use the
[CE pipeline handoff](references/ce-call-adapter.md) when delivering a single
PR directly. Include its [local repair handoff](references/ce-call-adapter.md#repairs-during-the-ce-watch)
when starting the watcher. When LFG already runs
`ce-babysit-pr`, consume its result and continuations; for an existing PR
outside LFG, `ce-babysit-pr` owns that loop; Railyard adds no watcher. Feed
every reviewer's findings to that owner with the
[review feedback settlement policy](../../references/review-feedback-settlement.md)
as a project settlement requirement.

Keep that owner through settlement. Group repairs and refresh checks when
the head changes. Hand ready PRs to the repository's merge process promptly.

## End-of-PR review

For each `full`-level publication candidate, run these two in parallel against its base
and hand the combined findings and coverage receipt to the CE owner before
pushing and before settlement. Reuse a pre-push review at settlement only
when its complete candidate and relevant inputs still match:

- `railyard:thermos`
- `codex exec -s read-only` with the [required model and effort](../../references/agent-coordination.md#model-and-effort), prompted to review the complete diff against `<base>`

These reviews produce findings only; CE still settles review and CI.

## Delivery tail

After CE settles, the adapter verifies that only an optional reviewer
remains, or a workflow-owned queue hold is released under
[merge queues](../../references/merge-queues.md#holds) without waiting on
CE, finish only through the user's selected authorized endpoint:

1. Refresh the PR before landing. Confirm its repository, base, and reviewed
   head, plus authorization, draft and hold status, required checks and
   approvals, and review resolution. If the head has changed, return to local
   review and CE settlement or hold-release checks for that head. Resolve unknown readiness before
   landing.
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
4. Complete the release or deployment steps required by the selected endpoint
   within the assigned target. For plugins, publish required marketplace pins
   and update the intended installation through its supported manager. Do not
   expand one target into unrelated fleet work or edit installed cache files.
5. When the selected endpoint requires a deployed or installed result, verify
   the newly deployed result at the actual consumer after completing the
   required release, deployment, or installation. For plugins, check the
   installed files and relevant runtime behavior. For configuration and
   settings, consumer verification is reading the value back where it is
   consumed (the config file, or a CLI readback of the effective value). Live-process adoption,
   restarts, inference canaries, and testing third-party tools' internals are
   out of scope unless the user asks.
6. Include PR, merge and release links where applicable.

## Shape and pace

Keep each PR focused on one concern, aiming for roughly 500 changed lines or
fewer when practical. Reuse valid verification across handoffs.

Tests never take more than 10 minutes: the full local suite and every CI
test job. Shorter is better. A slower suite is a defect to fix (parallelize,
shard, cut slow fixtures), never a limit to raise or a reason to skip it.

## Verification and reporting

Check the requested outcome with [appropriate evidence](../../references/agent-coordination.md#worker-briefs-and-evidence)
and required repository checks. Inspect results directly. If a check fails,
use its evidence to change approach within scope. Before retrying a failed write,
check whether it took effect. Stop on approval denial. Continue independent
work around a blocker. Ask before substituting a different outcome. Report what passed,
what remains unverified and any blocker at the requested endpoint.
