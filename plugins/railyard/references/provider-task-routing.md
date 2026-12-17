# Provider task routing

## Bounded workers

Consider every compatible route, including unfamiliar models. Prefer native
transport within an allowance after fit, pressure and cost. Use the lowest
sufficient effort. Split deterministic integration from acceptance decisions.
Apply [CLI limits](provider-handoffs.md#cli-limits).

Group coupled work. Give each unit one owner, an acceptance check and a stop condition.
The integration worker applies the same criteria to all providers.
Allow one focused correction within scope, then return unresolved work to
the coordinator. Preserve the independent review gate. Compare observed
cost, elapsed time and accepted units per hour including retries and integration time.

## Host protocol

The host calls tools. Enforce the [harness boundary](worker-surfaces.md#harness-boundary).
Never trial-spawn or auto-switch leads. See [native v2](native-selection.md). These steps apply to v1.

1. Resolve `scripts/route.mjs` from the active Orchestrate skill. From Deliver
   use `../orchestrate/scripts/route.mjs`. Send ready task facts and complete
   trusted host evidence as version 1 JSON on stdin to `node "$router" select`.
   Follow the [input schema](worker-inputs.md#selection). Omit prompts and
   account lists. On stale paths, missing modules, empty output or protocol
   mismatch, resolve the whole skill from the client's current Railyard
   installation and continue there. If unclear, consult the
   [plugin manager](../skills/doctor/references/plugins.md). Reconcile prior effects before retrying.
2. On `metadata`, relay all available rows and live launch capabilities
   [for this client](worker-surfaces.md#launch) once. Include authorized
   cross-harness CLI and CE adapters. Retry with `checked:true` and report remaining gaps.
3. Before sharing context, match `binding`, `tool` and `model` to one
   authorized launcher enforcing every returned restriction. Stop on any
   ambiguity. For `assign`, invoke it once with `args` and the authorized
   brief. Never add binding fields to the tool arguments. For `prepareOnly`,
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
   For failure, refusal or change use [handoff rules](provider-handoffs.md#changing-settings).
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
