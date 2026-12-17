# Provider task routing

## Bounded workers

Consider every compatible route, including unfamiliar models. Prefer native
transport within an allowance after fit, pressure and cost. Use the lowest
sufficient effort. Split deterministic integration from acceptance decisions.
Apply [CLI limits](provider-handoffs.md#cli-limits).

Group coupled work. Give each unit one owner, an acceptance check and a stop condition.
The integration worker checks all providers equally.
Allow one focused correction, then return unresolved work to the coordinator.
Preserve the independent review gate. Compare observed
cost, elapsed time and accepted units per hour including retries and integration time.

## Host protocol

Enforce the [harness boundary](worker-surfaces.md#harness-boundary). Never trial-spawn or switch leads automatically.
Resolve `scripts/route.mjs` from Orchestrate (`../orchestrate/scripts/route.mjs` from Deliver).
On stale paths, missing modules, empty output or protocol mismatch,
resolve the whole skill from the client's current Railyard installation
and continue. Consult the [plugin manager](../skills/doctor/references/plugins.md) if needed.
Reconcile prior effects before retrying.

Repository off wins. For new ordinary native Codex work at every depth,
use [native v2](native-selection.md) only with `RAILYARD_CODEX_NATIVE=1` in
the host environment. Otherwise use v1. Keep active protocols.
[Stop and replace](provider-handoffs.md#changing-settings)
workers when settings must change.

When the host reports worker settings, compare them with the required
model and effort. For inherited context, check the child's own metadata.
A parent setting alone cannot confirm the child's effort. Reconcile any
mismatch before continuing. Leave unreported settings unknown.

### Evaluating native v2

Use the guarded baseline unless the host has an approved evaluation.
Apply the [native checks](native-selection.md) in every mode, including
rollback. A blocked required review holds its dependent work. Keep unrelated
jobs moving. Keep the current writer until [release](provider-handoffs.md#changing-settings)
is confirmed and effects are reconciled.

Compare [paths to acceptance](native-comparison.md) offline first. With
[private outcomes](selection-data.md), charge every attempt, including
abandoned work, rescue and assessment overhead, to the starting policy.
Compare totals per acceptance within each allowance and reset window.
Keep the baseline when quality, attribution or follow-up is uncertain.
Replay shows how decisions change. Only an approved live comparison with
independent checks can establish savings. Ordinary routing needs no external
classifier, paid call or gateway.

### Version 1

1. Send [task facts and trusted evidence](worker-inputs.md#selection) as version 1 JSON
   to `node "$router" select` on stdin. Omit prompts and account lists.
2. On `metadata`, relay all available rows and live launch capabilities
   [for this client](worker-surfaces.md#launch) once. Include authorized CLI and CE adapters. Retry with `checked:true` and report remaining gaps.
3. Match `binding`, `tool` and `model` to one authorized launcher
   enforcing every restriction. Stop on ambiguity. For `assign`, invoke
   once with `args` and the authorized brief. Omit binding fields. For `prepareOnly`,
   allow only read-only preparation until verification. Immediate mutation
   requires a binding host guarantee.
4. For `retain`, reconnect by ID. Use direct tools for `direct`. Confirm
   settings for `continue` or verify an effective override for `switch`.
   Never spawn on retain. Report `blocked` for that unit and continue
   independent work.
5. Send the decision, current revision, native ID and independent
   [runtime receipt](worker-inputs.md#verification) to `node "$router" verify`.
   Proceed only on `verified`. On `hold` or possible launch reconnect by ID.
   Never retry a refusal, uncertain effect or missing permission.
   Apply [handoff rules](provider-handoffs.md#changing-settings).
6. Share one snapshot. On exhaustion or overdue checks maintain the
   [recovery timer](quota-inputs.md#recovery) outside dispatch.

## Reuse verified routes

Treat each [OCX provider pool](worker-inputs.md#opencodex) as one binding.
Check host, provider, pool or direct account, model, parent transport, mode,
tool namespace and scope before every dispatch. Reuse matching trusted
evidence across threads. On session or access changes repeat
[model discovery](worker-surfaces.md#model-discovery). Recheck missing, failed or changed capabilities.
Live evidence overrides stale records. A listing or standalone call
cannot verify delegation.

Confirm role, tools, budget and owner permission for provider, authorized
pool or direct account and tenant, audience, retention and data class
including tools and results.
Require a verified shared trust domain for original context. For any
cross-provider, encrypted or uncertain route apply
[transport checks](provider-handoffs.md#classify-before-dispatch) before sharing.
Prior success grants no authority or exemption from identity, encryption
and acceptance checks.
