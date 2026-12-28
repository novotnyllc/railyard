---
layout: default
title: Ship a change
parent: Practices
nav_order: 1
---

# Ship a change

A webhook receiver returns `503`. Sometimes it has already saved the order. Fixing the dropped retry could create a second order. Ask for evidence of the final **order count**, along with test results.

## Try it

```text
Use Railyard to reproduce our webhook retry failure locally.
Test a 503 before saving and after saving with the same order ID.
Fix the retry path and show exactly one stored order per case.
Use only a local test double. No external calls, push or deployment.
```

## Illustrative workflow

One engineer owns the edits. A read-only investigator can check what the real receiver guarantees when an order ID repeats. Ask a fresh reviewer to challenge both assumptions. If the receiver can’t recognize duplicates, keep this local and decide how to reconcile uncertain orders.

## What happens

Choose how far to go. You can [publish a protected PR only](/start/first-delivery/#publish-for-review) or [authorize delivery through deployment](/delivery/lifecycle/#authorize-shipping-separately). The same delivery owner can handle outstanding feedback and CI, return findings for repair, follow the queue and verify the resulting revision.

## What to verify

Match the merged revision to the deployment. Compare logs and receiver records for each synthetic test order. Two attempts and a success response can still hide duplicate writes. If only local tests ran, the deployment remains unverified.

## Next

[Harden the review path](/what-it-does/harden-review/) or [plan recovery for missed orders](/teams/).
