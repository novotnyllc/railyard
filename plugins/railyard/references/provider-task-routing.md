# Provider task routing

## Bounded workers

Consider every compatible route, including unfamiliar models. Prefer native
transport within an allowance after fit, pressure and cost. Use the lowest
sufficient effort. Never turn a model-only request or preference into an effort pin.
Split deterministic integration from acceptance decisions.
Apply [CLI limits](provider-handoffs.md#cli-limits).

Group coupled work under one owner with an acceptance check and a stop condition.
The integration worker checks all providers equally.
After one focused correction, return unresolved work to the coordinator.
Preserve the independent review gate. Compare observed
cost, elapsed time and accepted units per hour including retries and integration time.

## Host protocol

Enforce the [harness boundary](worker-surfaces.md#harness-boundary). Never trial-spawn or switch leads automatically.
Resolve `scripts/route.mjs` from Orchestrate (`../orchestrate/scripts/route.mjs` from Deliver).
On stale paths, missing modules, empty output or protocol mismatch,
resolve the whole skill from the client's current Railyard installation
and continue. Consult the [plugin manager](../skills/doctor/references/plugins.md) if needed.
Reconcile prior effects before retrying.

Repository off wins. For ordinary native Codex starts at every depth,
use [native v2](native-selection.md) only with `RAILYARD_CODEX_NATIVE=1` in
the host environment. Otherwise use v1. Preserve active protocols.
[Stop and replace](provider-handoffs.md#changing-settings)
for setting changes.

Keep guarded selection unless the host approves [adaptive evaluation](native-selection.md).
Verify inherited settings against child metadata when available.

### Version 1

1. Send [task facts and trusted evidence](worker-inputs.md#selection) as JSON to `node "$router" select` on stdin. Omit prompts and account lists.
2. On `metadata`, relay all rows and live [launch capabilities](worker-surfaces.md#launch) once,
   including authorized CLI and CE adapters. Retry with `checked:true` and report remaining gaps.
3. Match `binding`, `tool` and `model` to one authorized launcher
   enforcing all restrictions. Stop on ambiguity. For `assign`, invoke
   once with `args` and the authorized [brief](agent-coordination.md#worker-briefs-and-evidence) including `ponytail`. Omit binding fields. Keep `prepareOnly` read-only
   until verified. Immediate mutation requires a binding host guarantee.
4. For `retain`, reconnect by ID. Use direct tools for `direct`. Confirm
   settings for `continue` or verify an effective override for `switch`.
   Never spawn on retain. Report `blocked` and continue independent work.
5. Send the decision, current revision, native ID and independent
   [runtime receipt](worker-inputs.md#verification) to `node "$router" verify`.
   Proceed only on `verified`. On `hold` or possible launch reconnect by ID.
   Never retry a refusal, uncertain effect or missing permission.
   Apply [handoff rules](provider-handoffs.md#changing-settings).
6. Share one snapshot. On exhaustion or overdue checks maintain the
   [recovery timer](quota-inputs.md#recovery) outside dispatch.

## Reuse verified routes

Bind each [OCX provider pool](worker-inputs.md#opencodex) separately.
Check host, provider, pool or direct account, model, parent transport, mode,
tool namespace and scope before every dispatch. Reuse matching trusted
evidence across threads. On session or access changes repeat
[model discovery](worker-surfaces.md#model-discovery). Recheck missing, failed or changed capabilities.
Live evidence overrides stale records. A listing or standalone call
cannot verify delegation.

Confirm role, tools, budget and owner permission for provider, authorized
pool or direct account and tenant, audience, retention and data class
including tools and results.
Require a verified shared trust domain for original context. For
cross-provider, encrypted or uncertain routes apply
[transport checks](provider-handoffs.md#classify-before-dispatch) before sharing.
Prior success grants no authority or exemption from identity, encryption
and acceptance checks.
