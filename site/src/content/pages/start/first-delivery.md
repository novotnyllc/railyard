---
layout: default
title: First delivery
parent: Start here
nav_order: 2
---

# First delivery

[Try by hand with Node 24 alone](#try-it-offline) if you don’t have a project or want to see the bug first. No plugin or account is needed for that exercise.

To work with an agent, [install Railyard](/start/install/) and open a repository in Codex or Claude Code. This example uses a webhook worker. Substitute a bug and a test you can run in your project, or [inspect the public repository](/start/#try-railyard-in-a-repository) for a read-only task.

## Try a local fix

```text
Use Railyard to fix a dropped order when the receiver returns 503.
Use a local test double. Show the failing regression test before
the fix and the same test passing afterward. Check that one
order ID leaves exactly one stored order after a retry.
Local only. No push, merge, deployment or external requests.
```

[Orchestrate](/skills/orchestrate/) assigns a [Deliver](/skills/deliver/) worker. Look for a changed test, the command it ran, and the outcome. The test should fail on the original code and pass with the fix. The changes stay in the checkout.

Before shipping, consider a second failure. What if the receiver saved an order and *then* returned `503`? A blind retry could duplicate it. [Check both cases](/delivery/lifecycle/#the-second-failure) before deciding whether to publish.

**Choose where to stop before requesting a change.** By default (`railyard.merge` unset or `manual`), a plain fix, implementation, or open-PR request opens a ready PR, settles checks and automated reviews, and hands back for merge approval. When `railyard.merge` is `auto` (globally or per repository) or merge is explicitly requested, it continues through merge, any required release or deployment, and verification where the change is used. Required approvals and repository holds still apply.

## Publish for review

To publish the local change and stop before merge, follow up in the same chat.

```text
PR only, no merge. Check protection before pushing or opening
a ready PR. If you can’t prove that automatic merge is blocked
from creation, stop locally. Report the hold and the CI result.
```

By default, Deliver runs repository checks and arranges an independent [review of the whole change](/delivery/gates/). Deliver publishes the PR with native tools and owns feedback and CI. Expect the PR link and check results. New PRs open ready for review and never as drafts. For PR-only work, automatic merge must be prevented from the start. A pre-existing rule excluding your branch from automatic merge could do this. If the protection is uncertain, stop locally. Creating a PR and then adding a label leaves time for an automatic merge. Even a label flag on the creation command needs proof of atomic protection.

**For an already held PR**, inspect the current base rules and PR together. For example, [Railyard’s Mergify configuration](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/.mergify.yml#L23-L31) requires `-label = do-not-merge` in the [queue conditions](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/.mergify.yml#L60-L66). A PR carrying `do-not-merge` fails that condition. Verify the current head, label and queue state before each push. Check for other paths to automatic merge too. In a checkout with an existing PR on the current branch, inspect it with the authenticated GitHub CLI.

```sh
gh pr view --json url,headRefOid,baseRefName,isDraft,labels,autoMergeRequest,statusCheckRollup
```

Confirm `isDraft` is false, the label is present and Mergify shows the PR held outside the queue. GitHub’s `autoMergeRequest` alone can’t tell you what Mergify will do. Keep the hold in place until [release is authorized and checks pass](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/plugins/railyard/references/merge-queues.md#releasing-an-existing-hold).

## Finish delivery

When you want to authorize the remaining work, say so explicitly.

```text
Finish delivery through merge and deployment. Respect existing
holds. Verify the regression test on the merged commit and check
one order per ID using only the approved synthetic test receiver.
Stop before deployment if that receiver isn’t available.
```

Deliver follows the repository’s merge process. Check the [delivery result](/delivery/lifecycle/) for the PR, merge commit on the base branch, and a fresh test result. If the worker ships through a deployment, expect evidence that the deployed version handles retries, or a precise account of what remains unverified.

## Try it offline

This teaching example simulates a receiver in memory. It uses Node 24 with no packages or network. Create an empty scratch folder outside your projects and save the following as a **new** file named `retry.test.mjs`. To work by hand, skip the prompts and use the code repairs below. To delegate, open the folder in your coding client.

```js
import test from 'node:test'
import assert from 'node:assert/strict'

function deliver(send, id) {
  return send(id)
}

test('one order after a 503', () => {
  const saveFirst = false
  const orders = []
  let attempts = 0
  function receive(id) {
    attempts++
    if (attempts === 1 && !saveFirst) return 503
    orders.push(id)
    return attempts === 1 ? 503 : 200
  }
  assert.equal(deliver(receive, 'A'), 200)
  assert.equal(attempts, 2)
  assert.deepEqual(orders, ['A'])
})
```

In a terminal in that folder, run the test.

```sh
node --test retry.test.mjs
```

Expect **one failure**. The first attempt returns `503` and the sender gives up. In your coding client, try this local assignment.

```text
Use Railyard to fix only deliver in retry.test.mjs. Run the
test first, retry once on 503 and show the result after the fix.
Keep the assertions. Local scratch work only. No Git, network,
package installs or changes outside this file.
```

Run the same command yourself. Expect **one pass**. To check the fix by hand, the body of `deliver` can be just these two lines.

```js
const status = send(id)
return status === 503 ? send(id) : status
```

### Now make the receiver save first

Change `const saveFirst = false` to `const saveFirst = true` and run the same test. Expect **one failure**, this time with two copies of `'A'` instead of one. Both attempts saved an order.

```text
In retry.test.mjs only, have the simulated receiver save each ID
once, even after returning 503. Keep all assertions. Test both
saveFirst values and show each result. Local only. No Git,
network, installs or other changes.
```

A minimal repair replaces `orders.push(id)` with `if (!orders.includes(id)) orders.push(id)`. Run once with each flag value. You should see **one pass per run**. To resume, tell your agent the current flag and the last failing assertion. Delete the scratch folder when finished if it contains only this exercise.

The array is a teaching aid. Real concurrent receivers need durable duplicate protection. [Investigate that contract locally](/delivery/lifecycle/#the-second-failure) before considering a deployment.

## Troubleshooting

- **Missing plugin or required tool** — [verify the install](/start/install/#verify-the-install) and ask [Doctor](/skills/doctor/) to check the selected tools.
- **No remote or test suite** — keep the fix local or choose another observable check. The worker should identify what it couldn’t verify.
- **Stalled PR** — check [review threads, required checks, and holds](/delivery/gates/). A passing CI run alone cannot confirm deployment.
