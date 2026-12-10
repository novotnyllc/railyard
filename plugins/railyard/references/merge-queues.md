# Merge queues

Load this reference only when the target repository configures Mergify
(`.mergify.yml`) or a GitHub merge queue, and then before the first
publication, not only at landing. Repositories that merge directly
follow the [Deliver](../skills/deliver/SKILL.md) delivery tail alone. The
repository's own rules, required approvals, and branch protections take
precedence over this page.

## Holds

An automatic queue can land a PR as soon as it looks ready, including a head
pushed after review. On every endpoint, including authorized landing, before
each push to an auto-landing PR, including the push that creates it, verify
an effective draft or hold so the queue cannot land that head before it is
verified. If none is in place, create the PR as a draft or apply the
repository's hold, such as `do-not-merge`, as a workflow-owned hold. A failed
or uncertain hold blocks the push. Push-only and PR-only endpoints add the
[publication hold rules](../skills/deliver/references/ce-call-adapter.md#merge-authorization-at-publication),
which keep the hold until the user grants landing authority.

Once landing is authorized, a hold this workflow applied is a temporary step,
not a stopping point:

1. While the workflow-owned hold is active, Deliver or Orchestrate verifies
   the exact current head SHA: 0 unresolved review threads, the review the
   configured `railyard.review` level requires, no outstanding
   changes-requested review, any repository-required approval, and green
   entry checks. For `full` and `light`, that review is cross-family review
   sign-off or the fallback reviewer the
   [pre-push review policy](whole-candidate-review.md) allows. For `checks`,
   passing repository checks suffice; do not wait for a sign-off that level
   never produces. Entry checks are the required checks
   that run on the PR head before queue entry. Then release the hold. Do not
   wait for CE to settle a draft PR, or for a merge protection or queue
   condition that the hold itself blocks, such as Mergify's draft or
   `do-not-merge` conditions; releasing the hold clears them, the PR enters
   the queue, and CE, if watching, settles from there. Landing checks, such
   as GitHub `merge_group` checks or Mergify queue conditions, run only after
   entry; do not wait for them before release. A landing-check failure
   returns the PR for a repair push under the hold above.
   `ce-babysit-pr` skips draft PRs, so never hand it a PR under a
   workflow-owned draft hold. While that hold is active, the owning
   workflow, Deliver or Orchestrate, repairs failing entry checks and
   resolves review threads itself, calling `ce-resolve-pr-feedback` directly
   for feedback if useful. It publishes each repair under the selected
   review policy and re-verifies the new head before release. Hand off to
   `ce-babysit-pr`, if used, only after releasing the hold.
2. Mark ready only a draft this workflow created, and remove only a hold
   label this workflow added.
3. Leave a maintainer-applied, user-requested, external, or uncertain-owner
   hold in place, including during batch releases.

## Landing

With GitHub's merge queue, enqueue the ready PR with
`gh pr merge <number> --repo <owner/repo> --match-head-commit <reviewed-sha>`
so only the reviewed head enters the queue. With Mergify, satisfy its queue
rules and observe it land. A race or refusal calls for a fresh PR read.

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
- With `batch_size: 1`, the queue checks one PR at a time; let it serialize.
  Do not assume that alone means in-place validation on the PR head: that
  also depends on settings such as parallel checks, whether in-place checks
  are allowed, and whether the PR is current with its base. Read the queue
  configuration before predicting where landing checks run. Do not bypass
  queue checks or merge around the queue.
- Land managed stacks with `gh-stack` in dependency order.

After the queue lands each PR, continue with Deliver's merge confirmation,
release, and consumer verification.
