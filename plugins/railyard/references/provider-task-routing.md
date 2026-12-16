# Provider task routing

## Bounded workers

Consider every compatible route, including unfamiliar models. Prefer native
transport within an allowance after fit, pressure and cost. Use the lowest
sufficient effort. Split deterministic integration from acceptance decisions.
Keep coupled work with one owner. Apply [CLI limits](provider-handoffs.md#cli-limits).

Give each unit one owner, an acceptance check and a stop condition.
The integration worker applies the same criteria to all providers.
Allow one focused correction within scope, then return unresolved work to
the coordinator. Preserve the independent review gate. Compare observed
cost, elapsed time and accepted units per hour including retries and integration time.

## Host protocol

Use this sequence on Codex and Claude Code at every assignment boundary,
including CE, repairs, follow-ups and phase changes. The skill calls session
tools. Node only selects and verifies. Never launch a probe or automatically
switch the lead.

1. Resolve `scripts/route.mjs` relative to the active Orchestrate skill
   (from Deliver use `../orchestrate/scripts/route.mjs`). Pipe a
   [version 1 request](worker-inputs.md) on stdin to `node "$router" select`.
   Share one host projection and [cached readings](quota-inputs.md#placement)
   per group. Keep the brief separate. Never include account lists or prompts.
   On missing modules, empty output or version mismatch, resolve the active
   skill once more. If still broken, name the missing component and ask for
   plugin reload. Never search other installs or dispatch by inheritance.
2. For `metadata`, relay **all** available rows once from the indicated
   surface and active schema (Codex `list_agent_models`, Claude Code session
   catalog and `Agent`). Include every authorized CLI and CE adapter.
   Preserve partial or unsupported sources, set `checked:true` and repeat.
   Report remaining gaps. Never infer transport proof from a listing.
3. Before sharing any context resolve `binding`, `tool` and `model` to
   exactly one authorized launcher on the specified host and serving account.
   Verify that it enforces that tenant, audience, transport, mode, tool scope,
   permission and engine. Hold on ambiguity or a missing selector. Never
   append binding fields to a tool that lacks them.
   For `assign`, call the named tool once with the returned `args` and a
   separately authorized [brief](agent-coordination.md#worker-briefs-and-evidence).
   Codex uses `spawn_agent` or its current equivalent, with `fork_turns`,
   `model` and `reasoning_effort` exactly as supplied. Inherited forks omit
   overrides. Claude Code uses `Agent` with the returned `model` and, only
   when supported, `effort`. Fixed settings omit effort. For CLI and CE
   [map the settings](../skills/orchestrate/references/cli-workers-and-lanes.md)
   to verified launch parameters. Hold on any schema mismatch. For
   `prepareOnly` restrict the first action to permitted read-only preparation
   until verification. An immediate mutable launch requires a binding host
   guarantee. Check destination permissions before sending even a brief.
4. For `retain` reconnect to the given worker. Use direct tools for `direct`,
   or verify existing settings for `continue`. For `switch` apply the supported
   override and verify it before sending work. Never spawn on retain. For
   `blocked` stop that unit and report its reason. Continue independent units.
5. Pipe [runtime evidence](worker-inputs.md#verification) to
   `node "$router" verify`. Proceed only on `verified`. On `hold`, missing
   evidence or possible launch, reconnect by ID without another launch.
   Use [safe handoffs](#changing-settings) for mismatches. Only proven
   prelaunch technical failures can exclude a route and repeat selection
   once per distinct route. Report fallback and keep all limits and pins.
6. At dispatch, sleep recovery and session resume, maintain the
   [single recovery timer](quota-inputs.md#recovery). Never wait for a
   reader to dispatch or use a quota reading as permission.

## Reuse verified routes

[Classify transport](#classify-before-dispatch) on every dispatch. Reuse
trusted host or fleet evidence across threads. With the current destination
catalog and launch schema a new thread needs no probe, history search or
separate inventory. A listing, selection or standalone inference cannot
establish successful delegation.

Match the verified host, provider and account, model, parent transport,
mode, tool namespace and tool scope. Recheck only a missing, failed or
materially changed capability. Unrelated effort or version changes preserve
verification. Current runtime evidence overrides stale records. A verified
standalone call covers that path only.

Check role, tools, budget and owner permission for provider, tenant, account,
audience, retention and data class including tool inputs and results.
Cross providers only with a fresh, self-contained, secret-free brief.
Prior success grants no new authority and cannot replace request encryption,
task identity or acceptance checks.

## Classify before dispatch

Identify the collaboration transport, who can decrypt its payload on
each side (trust domains), both model-serving providers and destination
capabilities. Use declared transport or tool metadata first, then the
current task's configured provider. Matching gateway, model or provider
labels cannot prove shared trust.

Make one metadata-only discovery pass for gaps. Never probe with a child
or follow-up and never trial-spawn. After that pass,
missing evidence stays `unknown`. If any gap remains, block and report the native route.
Apply [OCX plaintext](provider-handoffs.md#ocx-plaintext)
and [NEAR](provider-handoffs.md#near) checks to every applicable handoff.

- Permit native children only within a verified shared trust domain or
  with verified cross-provider plaintext.
- Block provider-bound encrypted traffic including Codex Multi-Agent v2
  when the target cannot decrypt. Use a [visible provider task](provider-handoffs.md#verified-visible-provider-task-bridge)
  only with a permitted destination and verified returned provider, model
  and task ID. If a required route is unavailable, report the blocker.
  Never silently substitute providers or models.

Never reassign a safety, policy, permission, privacy or ambiguous refusal.
Unknown execution state, possible duplicate effects or missing authority
also block reassignment. Report blockers. Only a clear capability decline
can qualify for [one authorized reassignment](provider-handoffs.md#one-authorized-reassignment).

## Changing settings

At each checkpoint reassess provider, model and effort in both directions.
Check authorization and availability. For equal fit compare quota and
known incremental cost. Switch when the benefit justifies the handoff.
Reuse the worker only if provider, model and effort match or
a supported override takes effect before assignment. A message cannot
change model or effort.

To replace a worker, finish or checkpoint the unit. Confirm the prior
worker released ownership before reassigning. Proceed within existing
authority without another approval. Reconnect to running
jobs by ID without duplicating jobs, writers, experiments or watchers.
Give a fresh qualified worker only the remaining unit, chosen settings,
limits, evidence and checkpoint. Preserve refusal rules, CE engine locks
and required settings. Keep the CE watch owner and authorized publisher.
Return local results to them. Any replacement publisher must independently
verify [authority](publication-authority.md).
