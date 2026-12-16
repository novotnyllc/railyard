# Quota-aware execution

## Read the shared allowance

Set pace once per dispatch group, even at full quota. Keep the same PR
owner through build, test, repair and CE settlement. Reuse workers while
context helps. Add workers only for separable parallel work, significant
context isolation or specialist tools.
Preserve effort, independent review, verification, authority and delivery gates.

Use trusted readings for the actual account and destination. Reuse across
threads for under five minutes, until reset, route change or conflicting
evidence, whichever comes first. After expiry, recheck before costly
extensions or fan-out.
For missing Codex evidence through OCX, [read pace](quota-inputs.md#codex-pace)
only when authorized. Share only the result with workers on that allowance.

| Weekly share left | Mode | Decision |
| --- | --- | --- |
| Above 50% | balanced | Apply [bounded routing](provider-task-routing.md#bounded-workers) |
| 25–50% | prefer-alternates | Prefer verified alternatives for eligible work |
| 10% to below 25% | reserve | Also reserve Astra for required roles, judgment, integration and hard repairs. Serialize optional Astra work |
| Below 10% | finish | Also finish active work first and defer expensive optional fan-out |

Tighten one row when the remaining share falls below the time fraction
until reset. Never pool balances or assume a reset, subscription or spare
account guarantees capacity. Exclude uncertain accounts and stale, missing
or conflicting readings from optional placement. Keep required roles and
one owner. Report unavailable required routes.

## Place independent work

Keep small, coupled or uncheckable work with its owner. Preserve explicit
choices, required roles and engine locks. For comparable [verified routes](provider-task-routing.md#reuse-verified-routes),
confirm permissions, account, data, tools, effort and spending limits first.

Pipe [placement JSON](quota-inputs.md#placement) to
`node ../skills/orchestrate/scripts/quota.mjs place` from here. Optional work
uses balanced then prefer-alternates. Within the first available band,
pick the lowest incremental cost when known for every peer. Otherwise
keep fit order. Never equate quota percentages across subscriptions.

- `assign` gives a family and effort. Verify and report actual settings.
- `retain` skips optional handoffs. Keep the owner and required review.
- `blocked` stops dispatch. Missing quota alone cannot block required work.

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

## Manage context

Keep stable prefixes. At roughly 120k+ tokens, stay warm near completion
or when estimates or handoff fidelity are uncertain. Compact only if future
requests × removable tokens × observed blended input price (weight cached
and fresh rates by hit and miss shares) exceeds summary input and output
plus fresh rebuild of retained context. Include a cold summary when cache
reuse is uncertain. Preserve authority, decisions, constraints and proof.
