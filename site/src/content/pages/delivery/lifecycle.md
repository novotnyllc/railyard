---
layout: default
title: Lifecycle
parent: Delivery
nav_order: 1
---

# The delivery lifecycle

By default (`railyard.merge` unset or `manual`), implementation, fix, and open-PR requests open a ready PR, settle required checks and automated reviews, resolve valid findings, prevent automatic landing, and hand back for merge approval. When `railyard.merge` is `auto` (globally or per repository) or merge is explicitly requested, they run through review, CI, confirmed merge, and any required release or deployment and consumer verification. Required approvals and repository holds take precedence. Plan-only, diagnosis-only, review-only, local-only, PR-only, and no-merge requests stop at the stated endpoint.

## The second failure

In the [local webhook example](/start/first-delivery/) a retry recovered a dropped order. But what if the receiver saved it before returning `503`? A blind retry could duplicate it. Check both cases locally before you decide whether to ship.

```text
Use Railyard to test both webhook failures locally. One engineer
owns the edits and tests a 503 before and after saving an order.
In parallel, have a read-only investigator check whether the
receiver recognizes repeated order IDs. Use a local test double
and synthetic orders only. Get an independent reviewer to challenge
the combined fix. Report both test results and remaining risks.
Local only. No external calls, push, PR, merge or deployment.
```

Look for a failing test on the original code and a passing result after the fix. For **each** case check two attempts with the same stable order ID, a `503` followed by `200`, and **one stored order**. A success response alone can hide duplicates. If the real receiver’s behavior is unknown, say so. Decide how to handle uncertain delivery before going further.

## Authorize shipping separately

Stop here for local work. You can also [publish for review only](/start/first-delivery/#publish-for-review). Use the next request only when you want to authorize merge and deployment and have a suitable test receiver.

```text
Deliver the reviewed retry fix through PR, merge and deployment.
Respect holds and required approvals. Check the receiver contract
and approved test route before shipping. Stop if either is missing.
Use only synthetic orders on that route. Verify exactly one stored
order per ID for both failures on the deployed revision.
Do not contact customers.
```

Match the deployed revision to the merged fix and compare receiver records with the retry log.

If permissions end at the merge, the owner should name the merged revision, the missing access and the pending receiver check. When authorization changes, resume in the same chat.

```text
Recheck the merged revision and deployment status before doing anything.
Resume the outstanding receiver check within the original limits.
Do not repeat a completed deployment. Report any unverified step.
```

Take the next decision, [recovery of older orders](/teams/), separately.

## Native work and delegation

For ordinary standalone tasks stay in chat. Start authorized delivery in [Orchestrate](/skills/orchestrate/). The Deliver worker acts as maintainer within the authorized scope. Define the change, integrate the work, run the repository's checks, and finish at the requested endpoint. Delegate bounded subtasks when useful. Give concurrent writers in the same repository separate Git worktrees and branches. Read-only work can share a checkout.

Use the harness settings for native work. Use CE to assign bounded implementation to a different engine only when you request it or the repository requires it. [Work across harnesses](/what-it-does/work-across-harnesses/)

Report the engine that ran and any unavailable requested route.

## Select a workflow where it helps

Native tools are the default. Use CE planning, debugging, code review, or LFG only when explicitly requested or required by the repository. The default light review covers the complete cumulative change independently before the first push. Focus later reviews on repairs and affected behavior. Repeat broad review when design or risk changes materially or prior coverage is uncertain. Choose Thermos and full review for higher-risk changes.

Git and the forge CLI are the default for PRs and requested pushes. In [T3](/teams/t3/#know-who-launches-a-worker), the PM handles host-only actions such as watching a PR and uses the host’s tools directly. PRs open ready for review and never as drafts. One delivery owner handles feedback and CI. Railyard preserves an active CE watcher and does not start a second one. For PR-only or push-only work, apply the [merge authorization at publication](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/merge-queues.md#holds) rules before publishing.

## Verify the requested result

Run required repository checks and the smallest useful checks for the changed behavior. Repeat them when a relevant change, failure, or unresolved concern warrants it. For an authorized merge, verify that GitHub reports the PR merged, then prove the merge commit is on the fetched base branch and check the merged state.

```sh
git fetch origin refs/heads/main &&
git merge-base --is-ancestor d33407dafd7cf218036d79af678179916f402e6e FETCH_HEAD
```

This command is for the [public Railyard example](/start/). Run it without other fetches in the same checkout. If the fetch fails, the second command won’t run. Only a successful fetch and exit status 0 for the ancestry check confirm that [#162](https://github.com/novotnyllc/railyard/pull/162) reached `main`. For your project substitute your merge commit, remote and base, then rerun the focused test on the merged code.

A deployed application or other external result also needs evidence at the acceptance surface the user requested. Complete required release and deployment steps; for plugins, publish required marketplace pins, update the intended installation through its supported manager, and verify installed behavior. A passing local test or merged source alone cannot prove that result.

## An authorized shipping path

This diagram shows a shipping workflow with selected review and one delivery owner for settlement. Proof covers merge/source checks and, when required by the selected authorized endpoint, release or deployment followed by consumer verification. Learning is optional; narrower requests stop at their requested outcome.

![Review can send a change back to implementation. Resolve feedback before merging, then verify the release where people use it.](/diagrams/m2-delivery-lifecycle.svg)

[Open the full-size diagram](/diagrams/m2-delivery-lifecycle.svg)

### Sequence

1. **Ask.** Establish the requested result and whether publishing and merging are authorized.
2. **Route.** Assign a worker, with a focused workflow or authorized fleet placement where useful.
3. **Build.** The assigned worker executes with native tools, or a CE workflow when requested or required.
4. **Quality.** Run required repository checks and focused checks for the changed surface.
5. **Review.** Complete one independent local review of the whole change before the first push. For findings, return to step 3 for repairs and repeat the affected checks and review. Repeat broad review when design or risk changes materially or prior coverage is uncertain.
6. **Publish.** Publish the reviewed commit through the authorized tools, normally Git and the forge CLI.
7. **Settle.** One delivery owner follows feedback and CI. After a repair return to step 5 before pushing. Resolve each thread and link follow-up issues for separable work. Apply the [automated repair limit](/delivery/gates/#settling-review-feedback) separately from human feedback. Fix blockers on every revision.
8. **Merge.** Follow the repository's merge process and wait for the queue to land the PR where configured.
9. **Prove.** Verify merge ancestry, complete required release or deployment, and check the actual consumer.
10. **Learn.** Capture a reusable lesson when useful or requested; no routine retrospective artifact is required.

Remove a task-created worktree once its work is integrated, the writer has stopped, and the tree is clean. Preserve user-owned work and anything with unmerged changes or untracked files. Report the path and reason for any task-created worktree left behind, along with the changed behavior and validation. Task archival and runtime cleanup require separate authorization.
