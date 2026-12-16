---
layout: default
title: Orchestrate
parent: Skills
nav_order: 1
---

# Orchestrate

Give Orchestrate your goal or an approved plan path. Every client uses
one coordinator to assign workers, order dependencies and verify results.
Use the command for your client and include limits such as “local only.”

| Client | Example |
| --- | --- |
| Codex | `$railyard:orchestrate docs/plans/my-plan.md` |
| Claude Code | `/railyard:orchestrate docs/plans/my-plan.md` |
| Authorized Antigravity Swarm | `/swarm /orchestrate Execute docs/plans/my-plan.md` |

Native workers can run without OpenCodex.

## Get a prompt before starting

Try `$railyard:recommend Plan a migration from polling to webhooks. Plan only.`
or use `/railyard:recommend` in Claude Code. Recommend runs the same launch
check as Orchestrate and returns a model, effort, short reason and a prompt
you can paste. It stops there even if your current settings fit.

## When to use Persistent effort

| Work | Suggested settings when choosing Astra |
| --- | --- |
| Mechanical dispatch | Astra Low |
| Routine steps, even a release and repin across repositories | Astra Medium |
| Complex coordination, such as weighing migration and rollback options | Astra High |
| Each result determines the next assignment | Astra Persistent for the coordinator |
| One worker iterates toward a measurable goal | Keep the coordinator bounded. Check Persistent for the worker. |

The coordinator delegates implementation and verification. Railyard
builds the working brief from your request, checks and limits. It preserves
progress across follow-ups. Optimization needs a baseline and target.
Persistent needs an enforceable deadline covering the role, its tools and
any workers. A prompt alone cannot stop a run.

Start at any effort. A suitable lead can apply the worker routing rules and
coordinate delivery. For example, Antigravity can keep Gemini 4 Neon High
in charge of a routine rebase while an independent Astra worker reviews it.
Effort labels alone tell you little about cost across providers.

If Orchestrate verifies that changing the lead would materially improve the
outcome or save quota at the same quality, it stops before assigning work and gives
you the recommended setting and one copyable prompt. Change the setting
in the host and submit the prompt. If it starts with `/compact`, run that
line separately first.

Orchestrate never switches your lead automatically. If it cannot verify
the setting or a required change conflicts with your constraints, it
reports the blocker. At checkpoints it can hand remaining work to a
better-matched worker once the prior worker releases ownership.
The same checks, limits and publication authority still apply.

## Questions and approvals before work starts

Once the settings fit, Orchestrate checks the access your task needs and
asks for missing decisions and permissions together. For example, a release
might need you to sign in to a registry now and approve the final build
later. Independent work can proceed while you answer.

Use the service or your approved secret manager to provide keys. Keep
secrets out of chat. For 1Password CLI, the owner reuses one private tmux
session across worker handoffs, waits, retries and delivery until the
whole Orchestrate run finishes or you cancel it. With your approval, the same shell
can check vault metadata every eight minutes on macOS and Linux to keep
desktop access active between steps. A lock or the 12-hour authorization
limit can still require another unlock.

## What gets delegated

Everyday questions and short standalone tasks stay in chat across all clients.
Use Orchestrate for long or complex work, coordination and authorized
repository delivery. Ask for Railyard explicitly to delegate a smaller task.

Once invoked, Orchestrate assigns workers and reports the results in the
current chat. If no authorized worker is available, it reports the blocker.

| Intent | Assigned worker |
| --- | --- |
| Question or investigation | A worker with the relevant read-only tools |
| Brainstorm or plan | A planning worker, using CE when useful |
| Review | The requested reviewer, who returns findings |
| Change, fix, or PR | A Deliver worker who owns the authorized shipping endpoint |
| Execute an agreed plan | Workers with separate assignments and one integration worker |

Plans and reviews stop at the requested artifact. Later execution needs
its own authorization. Workers carry out the assigned stage without
re-entering Orchestrate.

## Choosing a model and effort

Reassess both settings at each dispatch, follow-up, resume and phase change,
even when the same worker continues. Use Low for mechanical work, Medium for
routine implementation and High for complex changes. Other eligible models can implement bounded work
unless the user or harness restricts them.

Discretionary model selection, brainstorming, planning and design decisions
require Astra 6.3. Reviews default to Astra 6.3. If you explicitly name a
model for a review, that choice applies only to that pass. Independent
review, access and verification requirements still apply. Use High for bounded decisions and independent reviews,
xHigh for architecture, substantial plans and complex or adversarial reviews,
and Max for exceptional difficulty. Report unavailable required settings.

Orchestrate sends task facts and the full available host inventory to
`route.mjs`. It chooses among verified routes, including Astra at Low and
Medium. A prescribed merge, access check or publication can use Low.
A semantic conflict can justify High. Acceptance decisions require Astra.
The host applies the returned settings and checks the actual launch before
mutable work. A publication worker must retain the original user request.

Recent quota pressure can change a placement. Missing telemetry is neutral.
Among equally suitable routes in the same pressure band the router compares
incremental cost only when every price is known. Verified exhaustion stays
binding until a fresh reading confirms recovery. An active host schedules
a check at reset or within 12 hours and catches up after sleep. Dispatch
does not wait for a provider. OpenCodex is optional. For each provider, Railyard routes
through its authorized pool and uses only aggregate routable quota.
It keeps Anthropic, Cursor and Antigravity separate.

On every approved NEAR exchange, the client must verify E2EE v4
`provider_tee`, model identity, signature and integrity
before using any response or executing tool calls.
Keep coupled work with one owner. Compare accepted work using
the same checks, including the time and cost of corrections.

Reuse verified routes across threads on the same host. Check only missing
or changed capabilities and failures. A model listing alone cannot verify
delegation. Each assignment still needs permission and an eligible route.
With owner opt-in, one mechanical task declined for a clear capability
gap can move once to a verified NEAR route before any side effects.
A safety, policy, permission, privacy or unclear refusal stays blocked.

## Scope

Orchestrate handles assignment, dependency order, authorized placement, and
synthesis. A worker runs bounded commands over approved SSH when useful and
honors local-only constraints. Create a user-visible task only for a permitted
provider, tenant, audience, and data class. CE owns review settlement and CI
for each applicable shipping lane.
