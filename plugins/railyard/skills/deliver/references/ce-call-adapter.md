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
Set each worker's effort explicitly so a parent High or XHigh default
does not carry into routine implementation or lookups.
Honor user pins and locks.

Route each CE stage by its output. Deduplicating settled findings or
assembling reports is `integration` or `documentation` at Low or Medium.
Use `finding` for independent findings. Reserve High for those findings,
contested severity, acceptance or verdict decisions and give a concrete
reason Medium falls short. Keep required stages, checks, provider locks
and independence. Do not add workers just to split these tasks.
Where CE permits, reuse saved evidence and cite changed ranges instead of
copying full diffs into multiple prompts.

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
risk and unknown review coverage call for a fresh whole-change review.
Follow [review reuse](../../../references/whole-candidate-review.md#reusing-review-work)
for interrupted or repeated reviews. Only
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

Open new PRs ready for review. Never create a draft PR or convert a PR
to draft. Pass this restriction to every publishing stage, including
LFG and stack updates. Preserve existing drafts and external holds.
When landing is authorized and the queue enforces the required gates,
let it run without adding a routine hold.

Push-only does not create a PR. Apply the PR-only rules for an explicit
no-merge request. For these endpoints or any required hold, verify
effective non-draft protection before a push or PR creation can trigger
automatic landing. For new PRs verify a pre-existing rule or a guaranteed
atomic safeguard at creation. Never create first and label later. For
existing PRs verify any required hold is effective before pushing. If
protection is unavailable or uncertain, block the affected publication.
Keep the hold until landing is authorized and the
[release checks](../../../references/merge-queues.md#holds) pass.
Follow [publication authority](../../../references/publication-authority.md)
on denial. Do not retry without new explicit user approval.

## Watch ownership

For an existing draft, preserve its state. Automatic CE handoff skips drafts.
Report the hold, monitor runnable checks and keep any CE owner. To mark it
ready, require explicit authority for that action and fresh
[release checks](../../../references/merge-queues.md#holds). Preserve all
other holds. Hand off immediately once verified ready.

For a single PR delivered directly through CE, use
`ce-commit-push-pr mode:pipeline`. Once the publisher returns the PR URL
for a ready PR, immediately run `ce-babysit-pr mode:pipeline <pr-url> posture:target` if no CE watcher
already owns it. This uses CE’s bounded feedback and CI loop without adding
an interactive quiet period after readiness. Inspect the returned disposition.
During the watch and at each disposition, including a timeout or failed
check, identify any proven hold-dependent or queue-only condition. If
it alone prevents settlement, apply the [release checks](../../../references/merge-queues.md#holds)
before final CE readiness. Verify every other review, check, approval,
head and authority requirement. Only then release an authorized workflow
hold or enqueue the reviewed head as permitted. Continue the same watcher
through the remaining checks. At each returned disposition, apply the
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
