---
layout: default
title: Harden review
parent: Practices
nav_order: 2
---

# Harden review

An orchestrator change touches many mechanical call sites and one gnarly concurrency seam where a flush can race shutdown. Freeze the diff, review it through correctness and code-health lenses, settle every real finding, and carry that evidence to merge. The resulting receipt shows why the change deserves trust.

## Easy path

```text
Use full review for this change, address the findings, and merge it.
```

[Orchestrate](/skills/orchestrate/) assigns the authorized review and delivery stages. One delivery owner handles review settlement and CI monitoring, and an active CE watcher is preserved. Before settlement, the delivery worker obtains the Thermos pair and an independent read-only Codex review in parallel; their findings go to the settlement owner.

The [review bakeoff](/delivery/review-bakeoff/) compares Thermos, Codex review, and other reviewers on past Railyard and Roundhouse bugs.

## Illustrative workflow

The operator asks whether a wide migration and its concurrency seam are ready to merge. The selected review receives a frozen diff and relevant source context. Thermos can contribute a deduplicated findings packet to the settlement owner; accepted findings return to implementation, and affected checks run after fixes. The delivery owner settles that evidence against the corrected head before the authorized merge proceeds.

## What happens

- The correctness lens traces breakage, security, developer experience, and feature-leak risks.
- The code-quality lens looks for duplicate helpers, structural drift, and avoidable complexity.
- Synthesis deduplicates findings, the implementation owner fixes accepted findings, and affected checks run again.
- The existing settlement owner handles review settlement and CI monitoring without another Railyard watcher or mandatory review pass.

## Proof point

The review result identifies the diff, findings, dispositions, and affected checks. Use the current PR/CI result to continue the requested delivery; the [delivery gates](/delivery/gates/) describe that ownership boundary.

## Next

[Ship a change](/what-it-does/ship-a-change/) or [read the delivery gates](/delivery/gates/).
