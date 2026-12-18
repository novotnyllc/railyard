---
layout: default
title: Ship a change
parent: Practices
nav_order: 1
---

# Ship a change

A webhook worker drops retries under load, and the fix matters only when it reaches the base branch and survives its focused check. State the outcome, run the change as one bounded delivery, and stay with it through review, merge, ancestry proof, and post-merge validation. Report the merged change and the checks that verified it.

## Easy path

```text
Fix the webhook worker so it retries a 503 response.
Add a regression test and verify the deployed worker.
```

[Orchestrate](/skills/orchestrate/) assigns a Deliver worker. The worker handles routine implementation with native tools and uses Compound Engineering (CE) only when requested or required.

## Illustrative workflow

The operator asks for webhook retries to survive load and land on the base branch. Native tools implement the bounded fix, and one delivery owner handles review settlement and CI monitoring; findings and failing checks return to that same owner for repair. After merge, run the regression test on the base branch. Once deployed, confirm that a test event receiving a 503 is retried successfully.

## What happens

Orchestrate can assign independent work in parallel. Use CE to select an implementation engine only when the request names one.

Run repository checks and one independent [local review](/delivery/gates/) of the cumulative change before publishing with native Git and the forge CLI. PRs open ready for review and never as drafts. The delivery owner watches feedback and CI, batches repairs, and links follow-up issues for separable work. Review each repair and its affected behavior before pushing. Follow the repository’s queue where configured and verify merge ancestry and the smallest applicable post-merge check.

## Proof point

Check the [delivery result](/delivery/lifecycle/) for the PR, merge commit, regression test and evidence from the deployed worker.

## Next

[Harden the review path](/what-it-does/harden-review/) or [read delivery lifecycle details](/delivery/lifecycle/).
