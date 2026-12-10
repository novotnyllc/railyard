# Merge queues

Load this reference only when the target repository configures Mergify
(`.mergify.yml`) or a GitHub merge queue. Repositories that merge directly
follow the [Deliver](../skills/deliver/SKILL.md) delivery tail alone. The
repository's own rules, required approvals, and branch protections take
precedence over this page.

## Holds

An automatic queue can land a PR as soon as it looks ready. When and how to
create a PR as a draft or apply a hold such as `do-not-merge` at publication
is owned by
[publication holds](../skills/deliver/references/ce-call-adapter.md#merge-authorization-at-publication),
including the check before each push.

Once landing is authorized, a hold this workflow applied is a temporary step,
not a stopping point:

1. Release it once the current head has green required checks, settled
   review threads, no outstanding changes-requested review, and any required
   approval.
2. Mark ready only a draft this workflow created, and remove only a hold
   label this workflow added.
3. Leave a maintainer-applied, user-requested, external, or uncertain-owner
   hold in place, including during batch releases.

## Label order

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

- With `batch_size > 1`, release workflow-owned holds together on
  file-disjoint approved PRs inside the queue's batch wait window, so they
  enter one batch. Keep self-hosted runner concurrency within host memory.
- With `batch_size: 1`, the queue checks one PR at a time in place; let it
  serialize. Do not bypass queue checks or merge around the queue.
- Land managed stacks with `gh-stack` in dependency order.

After the queue lands each PR, continue with Deliver's merge confirmation,
release, and consumer verification.
