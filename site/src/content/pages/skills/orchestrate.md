---
layout: default
title: Orchestrate
parent: Skills
nav_order: 1
---

# Orchestrate

For a quick question or small standalone task, stay in chat. For coordinated work, give Orchestrate your goal or an approved plan path. Every client uses
one coordinator to assign workers, order dependencies and verify results.
Use the command for your client and include limits such as “local only.”

| Client | Example |
| --- | --- |
| Codex | `$railyard:orchestrate docs/plans/my-plan.md` |
| Claude Code | `/railyard:orchestrate docs/plans/my-plan.md` |
| Authorized Antigravity Swarm | `/swarm /orchestrate Execute docs/plans/my-plan.md` |

For ongoing product ownership use [Manage](/skills/manage/).
You can also ask Orchestrate for [one specialist](/skills/manage/#choose-a-specialist)
on its own. Native workers can run without OpenCodex.

## Get a prompt before starting

Use [Recommend](/skills/recommend/) for advice. Try `$railyard:recommend Plan a migration from polling to webhooks. Plan only.`
or use `/railyard:recommend` in Claude Code. Recommend runs the same launch
check as Orchestrate and returns a model, effort, short reason and a prompt
you can paste. It stops there even if your current settings fit.

## When to use Persistent effort

A Persistent lead can coordinate ordinary workers. [Compare effort, saved preferences, checkpoints and host wakeups](/why-railyard/#what-keeps-working-after-i-leave) before deciding which you need.

| Work | Suggested settings when choosing Astra |
| --- | --- |
| Mechanical dispatch | Astra Low |
| Routine steps, even a release and repin across repositories | Astra Medium |
| Complex coordination, such as weighing migration and rollback options | Astra High |
| Each result determines the next assignment | Astra Persistent for the coordinator |
| One worker iterates toward a measurable goal | Keep the coordinator bounded. Check Persistent for the worker. |

The coordinator delegates implementation and verification. One worker
carries a change through checks, repairs and rechecks, including fixes
from review and CI. Reviews run at points you request and at required
gates. Routine interim reviews are skipped. Verified results on unchanged
inputs are reused. The coordinator answers decisions
and blockers and receives short updates with log paths. Railyard
builds the working brief from your request, checks and limits. It preserves
progress across follow-ups. Optimization needs a baseline and target.
Persistent needs an absolute deadline covering the role, its tools and any
workers. The earliest time limit you give wins. A Persistent session you
already selected honors it cooperatively. New autonomous launches and hard
cancellation need an enforced cutoff, because a prompt alone cannot stop a run.

Start at any effort. A suitable lead can apply the worker routing rules and
coordinate delivery. For example, Antigravity can keep Gemini 4 Neon High
in charge of a routine rebase while an independent worker reviews it.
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

Orchestrate starts authorized work using documented behavior and checks
the result. For a local change, the worker reads the affected code, edits
it and runs the relevant tests. An unexpected test failure gives the worker
a specific question to investigate.

Before unattended work, Orchestrate looks ahead once for decisions or
permissions only you can provide. A release might need registry consent
now and a signature on the final build later. If you've already granted
consent, Orchestrate skips that question. It checks authority when it acts
and reconciles uncertain writes before retrying. Independent work can
continue while you answer.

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
| Brainstorm or plan | A planning worker, using CE when requested or required |
| Review | The requested reviewer, who returns findings |
| Change, fix, or PR | A Deliver worker who owns the authorized shipping endpoint |
| Execute an agreed plan | Workers with separate assignments and one integration worker |

Plans and reviews stop at the requested artifact. Later execution needs
its own authorization. Workers carry out the assigned stage without
re-entering Orchestrate.

## Choosing a model and effort

Reassess both settings at each dispatch, follow-up, resume and phase change,
even when the same worker continues. Reuse still-valid evidence and recheck
changed conditions. Quota pressure expires at reset or after five minutes
from observation, whichever comes first. Conflicting evidence or a route
change also ends reuse. Confirmed holds still apply.

For open assignments, compare eligible workers on the task, time to acceptance,
capacity and total cost including retries and review. Count shared allowances
once. Use Low for mechanical work and Medium for routine implementation.
Justify higher effort against the next lower setting.

Model and effort are separate choices. Any eligible model can plan, design,
accept or review at the effort the work needs. Astra 6.3 is a tie-breaker for
judgments. If you name a model for one task, that choice applies only there.
Railyard won't swap a selected model or drop a provider on a resubmission
without evidence that you or your policy asked for it. Independent
review, access and verification requirements still apply. Use Medium for
routine independent reviews and High for decisions, architecture, substantial
plans and complex or adversarial reviews. Reserve XHigh for an explicit request
or a documented gap High cannot resolve, and Max for exceptional difficulty.
Report unavailable required settings.

## Native worker selection in Codex

Codex uses its native model list automatically. The repository's
`railyard.off` setting still takes precedence.

Describe the outputs and the checks you need. For example, ask for a
comparison of hosting options, an architecture decision and two independent
reviews. Orchestrate can group the evidence under one Medium worker, keep
the decision with the designated High owner and reserve both independent
passes. If the evidence already answers the question, it skips that worker.

The host relays the models and effort levels Codex lists. Railyard considers
eligible options at the required quality, including unfamiliar models.
It reserves checking capacity first. It compares work through acceptance,
including corrections, coordination and verification. A faster first answer
can lose if the extra repairs outweigh the benefit. With no comparable
history, comparable choices spread across providers. Clearly better results
on the same task and check still win, and a general benchmark alone does
not prove fit. Pins, required roles and quota pressure also come first.
Railyard balances each batch by quota pool, or by provider when a pool is
unknown, so extra model names give a provider no extra work. The choice
depends on the batch and its tasks, so reordering the list or reconnecting
gives the same answer. Rows without a provider keep their native default
and listing order. No benchmark, extra provider inventory or trial launch
is required.

Codex launches the worker. The owner checks the output and relevant tests.
A failed check exposing a contradiction can raise effort for that piece.
Once resolved, the ordinary effort applies again. To switch workers,
Orchestrate confirms the previous worker stopped and reconciles its edits
and outstanding actions. It then assigns the remaining work with the same
scope and permissions. A message cannot change a running worker's settings.

OpenCodex handles serving. Railyard uses known aggregate quota for each
authorized provider pool. Missing measurements stay unknown. For example,
when OpenCodex shows no quota window for Gemini, Gemini still competes. A
missing window does not mean zero quota or spare quota. Railyard treats it
as balanced, so it can take work from a pool asking for alternates. Verified
holds still apply. A direct Antigravity reading belongs to that offer alone
and does not fill in the missing OpenCodex window. Exhaustion
remains binding until a fresh reading confirms recovery. An active host can
recheck at reset or within 12 hours and catch up after sleep. When reporting
subscription efficiency, compare observed usage and elapsed time for
equivalent accepted work. Separate metered charges still need authorization.

To stop optional benchmark updates, unset `RAILYARD_AA_FEED`. Existing
quota holds remain in effect.
See the [native host example](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/references/native-selection.md).

## Launch checks

Claude Code and Antigravity use the same selection rules with their own
launch tools. Special review programs, Persistent launches and publication
require evidence from the host. Only the assigned publisher receives
the publication grant.

On every approved NEAR exchange, the client must verify E2EE v4
`provider_tee`, model identity, signature and integrity
before using any response or executing tool calls.
Keep coupled work with one owner. Compare accepted work using
the same checks, including the time and cost of corrections.

Reuse current launch evidence across threads on the same host. Check only missing
or changed capabilities and failures. A model listing alone cannot verify
delegation. Each assignment still needs permission and an eligible route.
With owner opt-in, one mechanical task declined for a clear capability
gap can move once to a verified NEAR route before any side effects.
A safety, policy, permission, privacy or unclear refusal stays blocked.

## Scope

Orchestrate handles assignment, dependency order, authorized placement, and
synthesis. For multi-machine and multi-account setups, each tool owns one layer:
**OpenCodex** handles account pooling and failover, **T3 linked environments**
handle remote agent work in T3 Code, and **Roundhouse** handles machine
administration and non-T3 readiness. Outside T3 Code, a worker runs bounded
commands over approved SSH when useful and honors local-only constraints. Create
a user-visible task only for a permitted provider, tenant, audience, and data
class. One delivery owner handles review settlement and CI for each applicable
shipping lane. CE applies only when requested or required.
