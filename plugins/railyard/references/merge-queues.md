# Merge queues

Apply [holds](#holds) wherever publication could trigger automatic landing.
Load the remaining sections only when the target repository configures Mergify
(`.mergify.yml`) or a GitHub merge queue, and then before the first
publication, not only at landing. Repositories that merge directly
follow the [Deliver](../skills/deliver/SKILL.md) delivery tail alone. The
repository's own rules, required approvals, and branch protections take
precedence over this page.

## Holds

Open new PRs ready for review. Never create a draft PR or convert a PR
to draft. Preserve existing drafts. Changing an existing PR to ready
requires explicit authority for that transition. Leave a maintainer-applied,
user-requested, external, or uncertain-owner hold in place. Never release
someone else's hold on the strength of general landing authority.

Before publication and every repair push, verify the intended base, queue
rules and required gates. Keep [pre-push review](whole-candidate-review.md)
and repository checks. When landing is authorized and the queue enforces
the required checks and approvals, use no routine hold on creation or repairs.
Keep the existing [settlement owner](review-feedback-settlement.md).

Push-only does not create a PR. Apply the PR-only rules for an explicit
no-merge request or when effective `railyard.merge` is `manual` (default)
without explicit merge authorization. For these endpoints or any required hold,
verify effective non-draft protection before a push or PR creation can trigger
automatic landing. For new PRs verify a pre-existing rule or a guaranteed
atomic safeguard at creation. Never create first and label later. For
existing PRs verify any required hold is effective before pushing. If
protection is unavailable or uncertain, block the affected publication.
Keep the hold until landing is authorized and the
[release checks](#releasing-an-existing-hold) pass.

### Releasing an existing hold

Remove only a hold this workflow applied and only with current landing
authority. Before release, refresh the exact current head SHA, base rules,
checks, approvals and review findings. Verify 0 unresolved review threads,
no changes requested, every required approval and the review the configured
`railyard.review` level requires. For `full` and `light` require independent
sign-off. For `checks`, passing repository checks suffice for the local
review policy. If the head changes, repeat verification on the new head.

Wait for every required check that can run while held. Check the required
context, source and commit, even on an existing draft. If macOS is green
but the base requires `Mergify Merge Protections` and that check is pending,
wait for its result on the same SHA. It can succeed while the PR is still
a draft. A pending or absent result alone proves no dependency on a hold.

Only defer a landing condition with evidence from the configured rules
or current run that the hold itself prevents it or that it runs exclusively
after queue entry, such as a `merge_group` job. Keep the same
settlement owner. When such a condition prevents settlement, verify all
other gates during the watch and release an authorized workflow hold or
enqueue the reviewed head before final readiness. Follow the remaining
checks with the same watcher. If the dependency or
check status is uncertain, keep the hold and investigate.

After an automatic denial, report the rejected action and reason. Never
retry it through any route without new explicit user approval. Continue
safe monitoring. A later successful check does not authorize a retry.

## Landing

With GitHub's merge queue, enqueue the ready PR with
`gh pr merge <number> --repo <owner/repo> --match-head-commit <reviewed-sha>`
so only the reviewed head enters the queue. With Mergify, satisfy its queue
rules and observe it land. A race or refusal calls for a fresh PR read.

## Label order

Apply this order only to labels the workflow owns and may change.
When a workflow gates CI on a trigger label (for example a `ci` label under
`pull_request: types: [labeled]`), remove that trigger label before removing
`do-not-merge`. Otherwise the queue's own label changes can re-trigger the
gated workflow ahead of the merge queue. When the queue instead waits for a
ready label, add and verify that label before removing the hold.

## Orphaned queue runs

When a speculative batch resets or bisects, check `gh run list` for runs still
queued on closed merge-queue branches. Confirm the run does not belong to the
PR's current head or an in-flight valid merge, then cancel it with
`gh run cancel <id>`. Escalate to
`gh api -X POST repos/<owner>/<repo>/actions/runs/<id>/force-cancel` only for
unstarted or stuck runs that ignore normal cancellation, because force-cancel
can skip `always()` cleanup jobs.

## Batching

- With `batch_size > 1`, synchronize any already authorized hold releases on
  file-disjoint approved PRs inside the queue's batch wait window, so they
  enter one batch. Keep self-hosted runner concurrency within host memory.
- With `batch_size: 1`, the queue checks one PR at a time; let it serialize.
  Do not assume that alone means in-place validation on the PR head: that
  also depends on settings such as parallel checks, whether in-place checks
  are allowed, and whether the PR is current with its base. Read the queue
  configuration before predicting where landing checks run. Do not bypass
  queue checks or merge around the queue.
- Land managed stacks with `gh-stack` in dependency order.

After the queue lands each PR, continue with Deliver's merge confirmation,
release, and consumer verification.
