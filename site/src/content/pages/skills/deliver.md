---
layout: default
title: Deliver
parent: Skills
nav_order: 2
---

# Deliver

[Orchestrate](/skills/orchestrate/) assigns Deliver to a worker to fulfill an authorized shipping lane.

Merge authority follows effective `railyard.merge` (`manual` by default, overridable via global or repository Git config) unless explicitly narrowed or widened: under `manual`, plain implementation, fix, and open-PR requests open a ready PR, settle required checks and automated reviews, resolve valid findings, prevent automatic landing, and hand back for merge approval; under `auto` or an explicit merge request, they run through review, CI, confirmed merge, and any required release or deployment and consumer verification. Required approvals and repository holds take precedence. Plan-only, diagnosis-only, review-only, local-only, PR-only, and no-merge requests stop at their stated endpoint. Routine edits and verification run natively. For configuration and settings, verify the value where it is consumed, such as the config file, a CLI readback, or a model list.

## What it adds

Deliver owns the requested endpoint and uses native tools by default, including PR creation, feedback, and CI under one delivery owner. It uses Compound Engineering (CE) stages only when explicitly requested or required by the repository, and preserves an active CE watcher. After merge, that owner follows the authorized release and checks the result where it is used.

## How it works

Choose the stages that fit the work. Git and the forge CLI are the usual tools for creating PRs and pushing requested commits. In [T3](/teams/t3/#know-who-launches-a-worker), keep host-only actions such as PR watches with the PM. New PRs open ready for review and never as drafts.

The default `light` review runs repository checks and one independent local review of the complete change before the first push. Review later repairs and their affected behavior, repeating broad review when design or risk changes materially or prior coverage is uncertain. Full review with Thermos and a formal receipt is opt-in. [Local review policy](/delivery/gates/)

Batch feedback under the single delivery owner. Fix blockers, explain declines, and link issues for actionable work that can ship separately. After one substantive bot repair batch, link safe independent P2 bot findings to follow-up issues. Continue fixing blockers and assessing human feedback individually. Use the configured queue where applicable and verify the PR has merged.

Create a user-visible task when it serves the work and the owner permits its destination.

Illustrative delivery outline:

```text
Fix the retry path in the webhook worker through consumer verification.
```

Illustrative result

```plaintext
scope=bounded-change  review_and_ci=delivery-owner
tail=disposition -> merge -> required-release/deployment -> consumer-check
stop=report observed delivery state and verification
```

## Scope

One working lane owns each change or PR. Routine and local-only work stay local. The Deliver worker reports new placement needs to Orchestrate and continues within the assigned scope.

## Source

Ships in the `railyard` plugin.

## What to verify

Record the observed PR and merge commit, verify reachability from the intended base, and complete required release or deployment steps. For a plugin, that includes required marketplace pins, a supported manager update, and installed-runtime verification. Report the checks and evidence at the requested endpoint.
