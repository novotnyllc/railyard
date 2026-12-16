---
layout: default
title: Orchestrate
parent: Skills
nav_order: 1
---

# Orchestrate

```text
$railyard:orchestrate Fix dropped retries and verify recovery. Local only.
```

In Codex, give `$railyard:orchestrate` an outcome or an approved plan path.
In Claude Code, use `/railyard:orchestrate`. Include any limits in plain
language. Native workers can run without OpenCodex.

## Get a prompt before starting

Try `$railyard:recommend Plan a migration from polling to webhooks. Plan only.`
or use `/railyard:recommend` in Claude Code. Recommend runs the same launch
check as Orchestrate and returns a model, effort, short reason and a prompt
you can paste. It stops there even if your current settings fit.

## When to use Persistent effort

| Work | Choose in the host |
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

Start at any effort. On a direct request, Orchestrate checks your current
model and effort against the goal. If they fit, work proceeds. If raising effort would materially improve the outcome or
lowering it would save quota at the same quality, it stops before assigning work and gives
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
| Execute an agreed plan in Codex | Give Orchestrate the plan path, as in `$railyard:orchestrate docs/plans/my-plan.md` |
| Execute a wave in Antigravity | Use `/swarm /orchestrate Execute <plan-path>` to coordinate the agreed plan |

Plans and reviews stop at the requested artifact. Later execution needs
its own authorization. Workers carry out the assigned stage without
re-entering Orchestrate.

## Choosing a model and effort

Reassess both settings at each dispatch, follow-up, resume and phase change,
even when the same worker continues. Use Low for mechanical work, Medium for
routine implementation and High for complex changes. Other eligible models can implement bounded work
unless the user or harness restricts them.

Model selection, brainstorming, planning, design decisions and every review
require Astra 6.3. Use High for bounded decisions and independent reviews,
xHigh for architecture, substantial plans and complex or adversarial reviews,
and Max for exceptional difficulty. Report unavailable required settings.

Keep small edits with one owner. For independent, checkable work,
Orchestrate uses `quota.mjs place` to select among authorized workers
using current capacity. It works without OpenCodex. For comparable fits
in the same capacity band, prefer lower known incremental cost. Keep
stable fit order when prices are equal or incomplete. Prefer native workers.
A quota reading cannot establish route eligibility.

Gemini 4 Neon High, Claude Opus 5.5 High, DeepSeek Flash and Astra
can handle independent implementation and tests. Claude Mythos 5.2
suits specialist investigations.
On every approved NEAR exchange, the client must verify E2EE v4
`provider_tee`, model identity, signature and integrity
before using any response or executing tool calls.
Keep coupled work and integration on Astra. Compare accepted work using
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
