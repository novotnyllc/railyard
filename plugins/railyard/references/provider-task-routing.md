# Provider task routing

Apply [model and effort](agent-coordination.md#model-and-effort) first.
Preserve role restrictions, privacy and budget across every transport.

## Bounded workers

Prefer native delegation. Honor explicit choices and required roles before
selecting eligible workers by fit. Use Astra for coupled work or when no
authorized alternative qualifies. Keep the active owner for small or
shared-context work. Use tools for deterministic operations.

Choose among Gemini 4 Neon High, Claude Opus 5.5 High, DeepSeek Flash
and Astra for independent implementation and tests. Use Mythos 5.2
for specialist investigations. Check [route evidence](#reuse-verified-routes)
before [placement](quota-aware-execution.md#place-independent-work).
For CLI dispatch, check [CLI limits](provider-handoffs.md#cli-limits).
A required route that is unavailable stays blocked.

Give each unit an acceptance check and a stop condition. Keep one owner
per unit. The Astra integration worker checks returned work against the
same criteria regardless of provider. For a failed check, isolate the gap
and allow one focused correction within scope before returning unresolved
work to Astra. Preserve the independent review gate. When comparing routes,
use observed cost, elapsed time and accepted units per hour where available.
Include retries and integration time. Skip speculative benchmarks.

## Changing settings

Recheck the actual worker and launch tool against the new choice.
Reuse the worker when both settings fit. A supported override must
take effect before the next assignment. A message asking a worker to
think less cannot change its model or effort.

If either setting is fixed and mismatched, finish or checkpoint the
current unit. Reconnect to running jobs by ID. Never duplicate a job,
writer, experiment or watcher. Give a fresh eligible worker the chosen
settings and only the remaining unit, limits, evidence and checkpoint.
Keep the authorized publisher and CE watch owner in place. Return local
results to them. A new publisher must independently qualify under
[publication authority](publication-authority.md). Preserve refusal rules,
CE engine locks and required settings. Report an unavailable required
route instead of silently continuing with stale settings.

For example, an independent review at high may leave a mechanical rename
at low. If the rename exposes a design question, route the decision at
high or xhigh before continuing. Keep the reviewer independent.

## Reuse verified routes

[Classify transport](#classify-before-dispatch) for every dispatch, including reused routes.
Reuse trusted host or fleet evidence across threads. Use the current
destination catalog and launch schema already supplied by the host. A new
thread needs no probe, history search or separate inventory. A listing,
selection or standalone inference cannot establish successful delegation.

Match the capability needed to the verified host, provider and account,
model, parent transport, mode, tool namespace and tool scope. Recheck only
a missing, failed or materially changed capability. An unrelated version
or effort change does not invalidate a working transport. Current runtime
evidence overrides stale records. A verified standalone call covers that
path only. A verified native handoff can serve subsequent assignments
without replaying the test.

For each assignment, check role and tool fit and owner permission for the
provider, tenant, account, audience, retention and data class, including
tool inputs and results. Use a fresh, self-contained, secret-free brief
when crossing providers. Prior success grants no new authority and cannot
replace request encryption, task identity or acceptance checks.

## Classify before dispatch

From declared runtime or tool metadata, classify the active collaboration
transport, the source and target transport trust domains, the source and
target model-serving providers, and the destination's execution capabilities.
A transport trust domain is who can decrypt the collaboration payload; a
model-serving provider is who serves the model. A gateway label, provider
label, or matching model name does not prove a shared trust domain.

Use declared collaboration-transport metadata first, then the current task's
configured provider. For a visible destination, require the provider, model,
and task identifiers returned by task creation.

When a required field is unknown, make one metadata-only discovery pass. Do
not create a native child, send a follow-up, or trial-spawn as a probe. After
that pass, missing evidence stays `unknown`.

| Evidence after discovery | Native child | Required action |
| --- | --- | --- |
| Source and target share a verified transport trust domain | Eligible | Use the normal bounded native-child path. |
| Cross-provider plaintext transport is explicitly verified | Eligible | Use the normal bounded native-child path. |
| Provider-bound encrypted transport the target cannot decrypt | Ineligible | Block this route. Use a verified visible provider task when its destination passes the [boundary check](provider-handoffs.md#verified-visible-provider-task-bridge); never trial-spawn. |
| Transport, trust-domain, or provider evidence unresolved | Ineligible | Report the unresolved route. A visible provider-task bridge still requires a permitted destination. |
| Required provider-task bridge unavailable | Ineligible | Block; never substitute a provider or model silently. |

Provider-bound encrypted Codex Multi-Agent v2 content is incompatible across
provider boundaries that cannot decrypt it; the same model-serving provider
does not override an unknown or different trust domain.

Read the applicable transport checks before using
[OCX plaintext](provider-handoffs.md#ocx-plaintext),
[NEAR](provider-handoffs.md#near) or a
[visible provider task](provider-handoffs.md#verified-visible-provider-task-bridge).
Never reassign a safety, policy, permission, privacy or ambiguous refusal.
Unknown execution state, possible duplicate effects or missing authority
also block reassignment. Report the blocker.
Only consider [one authorized reassignment](provider-handoffs.md#one-authorized-reassignment)
after a clear capability decline.
