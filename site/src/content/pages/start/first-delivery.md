---
layout: default
title: First delivery
parent: Start here
nav_order: 2
---

# First delivery

[Install Railyard](/start/install/) and open a repository in Codex or Claude Code. This example uses a webhook worker. Substitute a bug and a test you can run in your project.

## Try a local fix

```text
Fix the webhook worker so it retries a 503 response.
Add a regression test and run it. Local only.
```

[Orchestrate](/skills/orchestrate/) assigns a [Deliver](/skills/deliver/) worker. Look for a changed test, the command it ran, and the outcome. The test should fail on the original code and pass with the fix. The changes stay in the checkout.

**Choose where to stop before requesting a change.** For authorized work, a plain fix, implementation, or open-PR request includes merge, any required release or deployment, and verification where the change is used. Required approvals and repository holds still apply.

## Publish for review

To publish the local change and stop before merge, follow up in the same chat.

```text
Open a PR for this fix. PR only, no merge.
```

By default, Deliver runs repository checks and arranges an independent [review of the whole change](/delivery/gates/). Deliver publishes the PR with native tools and owns feedback and CI. Expect the PR link and check results. New PRs open ready for review and never as drafts. For PR-only work, automatic merge must be prevented from the start. If the repository cannot guarantee that, Deliver stops before publishing and explains why.

## Finish delivery

When you want to authorize the remaining work, say so explicitly.

```text
Finish delivery of this PR. Verify the regression test
on the merged commit and check the deployed worker.
```

Deliver follows the repository’s merge process. Check the [delivery result](/delivery/lifecycle/) for the PR, merge commit on the base branch, and a fresh test result. If the worker ships through a deployment, expect evidence that the deployed version handles retries, or a precise account of what remains unverified.

## Troubleshooting

- **Missing plugin or required tool** — [verify the install](/start/install/#verify-the-install) and ask [Doctor](/skills/doctor/) to check the selected tools.
- **No remote or test suite** — keep the fix local or choose another observable check. The worker should identify what it couldn’t verify.
- **Stalled PR** — check [review threads, required checks, and holds](/delivery/gates/). A passing CI run alone cannot confirm deployment.
