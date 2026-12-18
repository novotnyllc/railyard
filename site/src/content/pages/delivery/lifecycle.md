---
layout: default
title: Lifecycle
parent: Delivery
nav_order: 1
---

# The delivery lifecycle

For authorized repository work, implementation, fix, and open-PR requests run through review, CI, confirmed merge, and any required release or deployment and consumer verification. Required approvals and repository holds take precedence. Plan-only, diagnosis-only, review-only, local-only, PR-only, and no-merge requests stop at the stated endpoint.

## Native work and delegation

Start in [Orchestrate](/skills/orchestrate/). It assigns a worker even for one small change. The Deliver worker acts as maintainer within the authorized scope. Define the change, integrate the work, run the repository's checks, and finish at the requested endpoint. Delegate bounded subtasks when useful. Give concurrent writers in the same repository separate Git worktrees and branches. Read-only work can share a checkout.

Use the harness settings for native work. Use CE to assign bounded implementation to a different engine only when you request it or the repository requires it. [Work across harnesses](/what-it-does/work-across-harnesses/)

Report the engine that ran and any unavailable requested route.

## Select a workflow where it helps

Native tools are the default. Use CE planning, debugging, code review, or LFG only when explicitly requested or required by the repository. The default light review covers the complete cumulative change independently before the first push. Focus later reviews on repairs and affected behavior. Repeat broad review when design or risk changes materially or prior coverage is uncertain. Choose Thermos and full review for higher-risk changes.

Create PRs and push user-requested commits with native Git and the forge CLI. PRs open ready for review and never as drafts. One delivery owner handles feedback and CI. Railyard preserves an active CE watcher and does not start a second one. For PR-only or push-only work, apply the [merge authorization at publication](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/publication-authority.md#merge-authorization-at-publication) rules before publishing.

## Verify the requested result

Run required repository checks and the smallest useful checks for the changed behavior. Repeat them when a relevant change, failure, or unresolved concern warrants it. For an authorized merge, verify that GitHub reports the PR merged, then prove the merge commit is on the fetched base branch and check the merged state.

```sh
git merge-base --is-ancestor <merge-commit> origin/<base>
<smallest applicable post-merge check>
```

A deployed application or other external result also needs evidence at the acceptance surface the user requested. Complete required release and deployment steps; for plugins, publish required marketplace pins, update the intended installation through its supported manager, and verify installed behavior. A passing local test or merged source alone cannot prove that result.

## An authorized shipping path

This diagram shows a shipping workflow with selected review and one delivery owner for settlement. Proof covers merge/source checks and, when required by the selected authorized endpoint, release or deployment followed by consumer verification. Learning is optional; narrower requests stop at their requested outcome.

![A shipping workflow runs relevant checks before selected review and uses one delivery owner for settlement. Proof covers merge/source checks and, when required by the selected authorized endpoint, release or deployment followed by consumer verification. Learning is optional; narrower requests stop at their requested outcome.](/diagrams/m2-delivery-lifecycle.svg)

### Sequence

1. **Ask.** Establish the requested result and whether publishing and merging are authorized.
2. **Route.** Assign a worker, with a focused workflow or authorized fleet placement where useful.
3. **Build.** The assigned worker executes with native tools, or a CE workflow when requested or required.
4. **Quality.** Run required repository checks and focused checks for the changed surface.
5. **Review.** Complete one independent local review of the whole change before the first push. Review later repair batches and their affected behavior. Repeat broad review when design or risk changes materially or prior coverage is uncertain.
6. **Publish.** Use native Git and the forge CLI for PR creation and user-requested PR pushes.
7. **Settle.** Let one delivery owner handle feedback and CI. Batch repairs, resolve each thread, and link follow-up issues for separable work. After one shared automated repair batch, newly raised minor findings default to follow-up.
8. **Merge.** Follow the repository's merge process and wait for the queue to land the PR where configured.
9. **Prove.** Verify merge ancestry, complete required release or deployment, and check the actual consumer.
10. **Learn.** Capture a reusable lesson when useful or requested; no routine retrospective artifact is required.

Remove a task-created worktree once its work is integrated, the writer has stopped, and the tree is clean. Preserve user-owned work and anything with unmerged changes or untracked files. Report the path and reason for any task-created worktree left behind, along with the changed behavior and validation. Task archival and runtime cleanup require separate authorization.
