---
layout: default
title: Harden review
parent: Practices
nav_order: 2
---

# Harden review

A queue migration changes dozens of callers. The most important question is whether shutdown can interrupt the last write. Give the reviewers that specific failure to investigate.

## Try it

```text
Use Railyard full review on this local change. Can shutdown race
the flush and drop a queued item? Also check whether callers
duplicate shutdown logic. Report findings with file locations
and a way to reproduce each risk. Review only. No edits or push.
```

## Illustrative workflow

[Orchestrate](/skills/orchestrate/) assigns the review. For full review, the two [Thermos lenses](/skills/thermos/) and an independent read-only Codex reviewer examine the same change in parallel. One lens traces correctness and security. The other looks for avoidable complexity.

## What happens

If two reviewers identify the same race, keep one finding with the strongest evidence. Before authorizing a fix, look for a test that interrupts shutdown with a write in progress. A useful test waits for a known state instead of sleeping for a guessed interval.

## What to verify

After an authorized repair, check that the reproduction fails before and passes after the fix. Confirm the [review and checks](/delivery/gates/) still cover the complete change. Keep any active PR watcher with its existing owner.

## Next

[See the historical reviewer comparison](/delivery/review-bakeoff/) or [ship a change](/what-it-does/ship-a-change/).
