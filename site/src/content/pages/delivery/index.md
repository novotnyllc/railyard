---
layout: default
title: Delivery
nav_order: 4
has_children: true
---

# Delivery

Choose the outcome before handing over a change. For [a local fix](/start/first-delivery/), you can stop with a failing test turned green. For delivery, ask [Orchestrate](/skills/orchestrate/) to assign a worker who owns review, CI and checking what users received.

```text
Use Railyard to deliver the webhook retry fix. Before publishing,
show that a retry after a partial success can't duplicate an order.
Follow the repository's release process. Check the deployed worker
using the approved test receiver and report gaps.
```

[Follow the two failure cases](/delivery/lifecycle/#the-second-failure) or see [how review changed a real release](/why-railyard/#what-changed-in-real-work).

By default (`railyard.merge` unset or `manual`), plain implementation, fix, and open-PR requests open a ready PR, settle required checks and automated reviews, resolve valid findings, prevent automatic landing, and hand back for merge approval. When `railyard.merge` is `auto` (globally or per repository) or merge is explicitly requested, they continue through confirmed merge and any required release or deployment and consumer verification. Required approvals, repository holds, and explicit narrower requests take precedence. One delivery owner handles PR feedback and CI.

One [Deliver worker](/skills/deliver/) follows the change to the agreed stopping point. Orchestrate arranges fleet placement when authorized and useful. User-visible tasks go only to destinations the owner permits.

- [Lifecycle](/delivery/lifecycle/) — native work and the selected shipping path.
- [Work across harnesses](/what-it-does/work-across-harnesses/) — coordinate different implementation engines from one chat.
- [Gates](/delivery/gates/) — proportional verification and one owner for review settlement.
- [Historical review comparison](/delivery/review-bakeoff/) — why the optional full review pairs Thermos with a Codex review.

The [ship a change scenario](/what-it-does/ship-a-change/) shows an authorized PR delivery. Machine readiness and convergence are documented separately under [Roundhouse](/roundhouse/).
