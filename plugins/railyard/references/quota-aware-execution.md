# Quota-aware execution

## Read the shared allowance

Set pace once per dispatch group, even at full quota. Keep the same PR
owner through build, test, repair and CE settlement. Reuse workers while
context helps. Add workers only for separable parallel work, significant
context isolation or specialist tools.
Preserve effort, independent review, verification, authority and delivery gates.

Use trusted readings for the serving pool or direct account and destination.
For OCX use only its aggregate routable quota for the authorized provider pool.
Reuse across threads for under five minutes, until reset, route change or conflicting
evidence, whichever comes first. After expiry, treat ordinary pressure as unknown.
For missing Codex evidence through OCX, [read pace](quota-inputs.md#codex-pace)
only when authorized and outside dispatch. If the aggregate is missing,
proceed with unknown pressure. Share only the result with workers on that
allowance. A verified pool-wide block overrides remaining weekly headroom.

| Weekly share left | Mode | Decision |
| --- | --- | --- |
| Above 50% | balanced | Apply [bounded routing](provider-task-routing.md#bounded-workers) |
| 25–50% | prefer-alternates | Prefer verified alternatives for eligible work |
| 10% to below 25% | reserve | Protect required roles and existing owners. Skip optional fan-out |
| Below 10% | finish | Finish active work first. Skip optional fan-out |

Tighten one row when the remaining share falls below the time fraction
until reset. Never combine separate allowances. A reset date triggers verification.

## Place independent work

Use [cached inputs](quota-inputs.md#placement) with the
[worker router](provider-task-routing.md#host-protocol). Never wait for
telemetry. Exclude pauses, exhausted windows, unresolved binding limits
and unauthorized spend. Unknown pressure ranks with balanced, ahead of
prefer-alternates. Use the tightest known applicable window.

For [native v2](native-selection.md) compare whole assignments at equal
quality. Reserve the acceptance owner and each required independent check
first. For each applicable window deduct attributable demand once for
reserved checks, committed workers and proposed additions. Recompute
after actual work. Skip optional fan-out on a constrained allowance in
reserve or finish mode. Respect exact pins under pressure. Unknown usage
creates no budget or verified headroom.

For v1 prefer exact effort fit, then lower pressure, then the lowest incremental
cost when known for every peer. Keep the current verified owner through
the checkpoint. For new assignments use the least-used shared allowance in
this batch, resolving ties by a stable hash of unit and binding. Within
that allowance prefer native transport and use the route hash for ties.
Never compare raw quota percentages across separate allowances.

## Check progress

Include model, effort, justification for unusually high effort, acceptance
check and first checkpoint in the brief. For Persistent run the [prompt
preflight](persistent.md) before selection and after each step or experiment.
Reuse the owner, evidence and limits without adding a monitor.

Reassess after 20 model requests for inquiry, 40 for mechanical or review,
75 for routine work and 150 for complex work. Count retries since assignment
or last reassessment. Without telemetry mark counts unknown and use a
milestone. Compare verified progress with remaining work and cost. Renew
the interval, narrow the next check, compact or escalate a specific gap.
A checkpoint never ends the assignment.

Batch inspections. Read only relevant sections and roughly 800 tokens per
result. Keep logs private outside context. Return decisions, evidence,
blockers and available usage per [accepted change](quota-inputs.md#measure-per-accepted-change).
For subscriptions report only observed quota and elapsed time, relative
efficiency on comparable complete work, sample sizes and limitations.
Keep internal estimates private. Account for approved metered charges separately.

## Manage context

Keep stable prefixes. At roughly 120k+ tokens, stay warm near completion
or when estimates or handoff fidelity are uncertain. Compact only if future
requests × removable context outweighs summary work plus the fresh rebuild
of retained context, accounting for cache reuse. Include a cold summary when cache
reuse is uncertain. Preserve authority, decisions, constraints and proof.
