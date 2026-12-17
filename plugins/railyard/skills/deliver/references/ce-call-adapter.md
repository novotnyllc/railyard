# Calling a Compound Engineering skill

## Machine-local stage routing

For each assigned stage read its CE `SKILL.md`. Work in the assigned
session or use bounded helpers. Pass stage, scope, endpoint and no-reentry
rule to every helper. Reuse the [shared guidance](../../orchestrate/references/readiness.md)
and prior results without repeating intake. Return new stages, placement and scope decisions to
the Orchestrate coordinator.

Pass [worktree ownership](../../../references/agent-coordination.md#worktree-ownership)
to every CE stage that can write, including LFG. Give each writing lane
a separate worktree and branch. Block writes without isolation.

Apply the [harness boundary](../../../references/worker-surfaces.md#harness-boundary)
to every CE and LFG launch. Require native delegation within the current
harness. Use a supported CLI or ACP runtime only for another harness.
Resolve the actual executable behind scripts, adapters and fallback chains
before running them. Check cross-model reviews, planning model elevation,
`ce-optimize` experiments, preflight and retries too. A different model,
sandbox or remote host never permits shelling out to the current harness.
Use a compatible native path or report the gap if a script requires self-launch.

Check only the assigned route. Honor checkout restrictions, CE’s disclosure
rules, and the stage’s scope. Reviewers work read-only. A brainstorm or
planning worker may write only the requested artifact at its assigned path.
Otherwise it works read-only. Neither stage authorizes implementation or
publication.

Reassess [model and effort](../../../references/agent-coordination.md#model-and-effort)
on every dispatch, follow-up, resume and phase change.
Use `route.mjs` and the [host protocol](../../../references/provider-task-routing.md#host-protocol)
for wrappers and nested workers separately. Keep the engine, watcher and publisher
locks. Recheck the current owner before resuming or handing off.
Apply [native v2](../../../references/native-selection.md) to opted-in ordinary Codex children.
Keep specialized review programs and CE engine selection on their existing paths.
Pass both settings into CE stages and explicitly prohibit automatic cross-model review peers.
Apply the same role and provider restrictions to every CE engine worker
and nested helper. If unsupported, report the blocker before dispatch.

## Implementation engine

CE coordinates implementation and selects the engine through `ce-work`'s
`references/execution-engines.md`. A `ce-work` run uses one implementation
engine. If the user requests different engines for independent units, the
same coordinator assigns each bounded unit its own `ce-work` invocation and
designates one delivery worker to handle integration, verification, and
publishing. Use `mode:return-to-caller` for units handing off to that worker.

## Publishing

Run publishing steps of CE and LFG in the assigned publisher's session
under [publication authority](../../../references/publication-authority.md).
Helpers without original user context prepare locally and return results
before any external write, including PR replies, holds and repair pushes.

Give each publisher, including LFG and CE feedback or CI repairs, the
[local review policy](../../../references/whole-candidate-review.md) as a
project publishing requirement. For `light` pass the last reviewed head
if known, review result and checks.
An existing independent CE review can satisfy the same scope. One repair
batch gets one focused review before its push. Material changes to design or
risk and unknown review coverage call for a fresh whole-change review. Only
`full` requires the exact-candidate receipt and delivery ledger. With
`checks`, run the repository checks. If the stage cannot honor the selected
policy, stop before it publishes.

Before calling a stage that settles review feedback, including LFG and
`ce-babysit-pr`, supply the
[review feedback settlement policy](../../../references/review-feedback-settlement.md)
as a project settlement requirement; CE still owns the settlement loop.

## Repairs during the CE watch

Give the watcher this publishing restriction before its first tick. Carry
it into each delegate before it starts. Grant repair delegates only local edit,
check, and commit authority. Keep the push with the publisher that runs the selected review
policy. Require the same gate before LFG's internal pushes and before any
branch-currency or stack update that publishes a new head.

- For review feedback, use `ce-resolve-pr-feedback mode:return-to-caller`
  and pass CE's feedback trajectory. Review and check the resulting fix
  commit with the local policy, publish
  that exact commit against the verified PR head, then call
  `ce-resolve-pr-feedback mode:resume handoff:<path>` to finish the saved
  replies and resolutions. Carry the resolver's typed decisions unchanged.
  A verified no-change batch can finish without a push.
- For CI repair, use `ce-debug mode:pipeline` with local-only authority
  when it supports `fixed-not-pushed` under that scope. Pass the current
  failure and CE's recurrence evidence. Otherwise use `ce-debug
  mode:return-to-caller` on the PR branch and accept its `fixed` result as
  a local fix. Confirm the fix is on the expected branch and based on the
  current PR head. After reviewing and checking it, publish the verified
  commit, read back the result, and let the watcher refresh its checks.
  Preserve unresolved decisions.

If the installed watcher cannot use a local handoff, pause it before its
publishing step. Keep its recorded state and original scope, run the supported
local repair and publication steps above in the assigned delivery worker, then resume
that same watcher. Leave the batch pending with its concrete blocker if the
handoff, review, or safe publication cannot complete.

## Merge authorization at publication

Carry Deliver's endpoint into CE. A plain implementation, fix, or open-PR
request for authorized repository work includes normal PR review, CI, and
landing. Use the actual repository privileges and merge rules. Honor required
approvals, holds, and any explicit narrower endpoint.

For a push-only or PR-only endpoint, inspect the repository's automatic
landing rules before every publish. Apply the PR-only rules for an explicit
no-merge request. Create a new auto-landing PR as a draft
in the create operation. If the user requests a ready PR, apply and verify
the repository hold while it is still a draft before marking it ready. For
an existing auto-landing PR, apply a repository hold if needed. Before
pushing, verify an effective draft or repository hold and confirm that the
queue cannot land the current head. A failed or uncertain hold blocks
publication. Preserve the hold until the user grants landing authority.
Push-only does not create a PR.

With landing authorized, a workflow-owned draft or `do-not-merge` hold must
not wait on CE settlement or on a merge protection the hold itself blocks.
While the hold is active, the delivery worker verifies 0 unresolved review
threads, the review the configured `railyard.review` level requires, any
repository-required approval, and green entry CI for the exact head SHA,
then releases the hold under
[merge queues](../../../references/merge-queues.md#holds) so merge
protections clear and the PR enters the queue. CE, if used, settles after
release. Because `ce-babysit-pr` skips draft PRs, never hand it a PR under a
workflow-owned draft hold. Until release, the owning workflow repairs
failing entry CI and resolves review threads itself, using
`ce-resolve-pr-feedback` directly for feedback if useful, publishes each
repair under the selected review policy, and re-verifies the new head. Start
`ce-babysit-pr`, if used, only after releasing that hold.

## Watch ownership

For a single PR delivered directly through CE, use
`ce-commit-push-pr mode:pipeline`. Once the publisher returns the PR URL
and any workflow-owned draft hold is released, run `ce-babysit-pr mode:pipeline <pr-url> posture:target` if no CE watcher
already owns it. This uses CE’s bounded feedback and CI loop without adding
an interactive quiet period after readiness. Inspect the returned disposition.
At each returned disposition, including a timeout or failed check, apply the
settlement policy's optional-review rule before continuing the watch. If only
an optional reviewer remains and fresh GitHub evidence confirms eligibility
on the current head, finish the watcher’s pending PR-description refresh
and stop its repair delegates and wake source before enqueueing. Recheck
the head after that handoff. Continue the
same watch for other pending work. Required checks, approvals,
and unresolved blockers still govern landing. Respect a narrower PR-only stop.

For a repository whose branch rules and CI configuration establish that the
PR does not run CI, use CE's interactive `watch` in the same `posture:target`.
The pipeline treats an empty check rollup as pending. An empty rollup alone
does not establish that a repository has no CI.

LFG owns its internal stages, including its CE review and babysitting loop;
do not duplicate them around it. Deliver consumes its result and continues the
authorized merge, release/deployment, and consumer-verification tail.
Retain any stack-aware watch and its posture across handoffs. For an
existing PR outside LFG, the selected CE PR workflow is the single review and
CI owner.

Preserve user and repository stops across handoffs.
