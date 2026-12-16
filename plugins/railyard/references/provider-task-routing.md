# Provider task routing

## Bounded workers

Prefer native delegation. Apply [model and effort](agent-coordination.md#model-and-effort),
explicit choices and role limits before ranking eligible workers by fit.
Use Astra for coupled work or when no authorized alternative qualifies.
Keep small or shared-context work with its owner. Use tools for deterministic steps.

Consider Gemini 4 Neon High, Claude Opus 5.5 High, DeepSeek Flash and Astra
for independent implementation and tests. Use Mythos 5.2 for specialist
investigations. Check [routes](#reuse-verified-routes) before [placement](quota-aware-execution.md#place-independent-work).
For CLI dispatch apply [CLI limits](provider-handoffs.md#cli-limits).

Give each unit one owner, an acceptance check and a stop condition.
The Astra integration worker applies the same criteria to all providers.
Allow one focused correction within scope, then return unresolved work to
Astra. Preserve the independent review gate. Compare observed cost, elapsed
time and accepted units per hour including retries and integration time.
Skip speculative benchmarks.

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
