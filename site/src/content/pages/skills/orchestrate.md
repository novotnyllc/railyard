---
layout: default
title: Orchestrate
parent: Skills
nav_order: 1
---

# Orchestrate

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

The skill stays a thin router and loads its adapters only when a run needs them: the Antigravity Swarm board, CLI workers launched through `agy -p`, `claude -p`, `codex exec`, `opencode run`, or `ocx`, remote execution on another host, and merge-queue handling when the target repository configures Mergify or a GitHub merge queue.

## How it works

Routine work stays local. When a task calls for an Antigravity CLI worker,
the coordinator can run `agy -p` in the assigned worktree without opening
a Swarm board. It checks the available models with `agy models`, then
checks returned evidence before handing off to the integration worker.

Illustrative request and placement outline:

```text
> Run this delivery across the configured fleet; place each lane only where readiness is complete.
objective=delivery-opaque-01 lanes=2
lane-a=mechanical-sites ready=host+task+transport
lane-b=flush-seam ready=host+task+transport
fanout=2  canonical_writer=integration
```

## Choosing a model and effort

Reassess both settings at each dispatch, follow-up, resume and phase change,
even when the same worker continues. Use Low for mechanical work, Medium for
routine implementation and High for complex changes. Astra 6.3 High is the
default for routine coordination. Other eligible models can implement bounded work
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

## When to use persistent effort

Use Astra High for routine dispatch. Select Astra Persistent in the host
when each round of verified results determines what the coordinator should
assign next. Give it an outcome and limits.

```text
$railyard:orchestrate Migrate the two local readers to v2. Keep legacy fixtures
passing. Stop after 20 minutes, four attempts or two stalls. No publication.
```

The coordinator delegates implementation and verification. It chooses each
worker’s effort separately. If only one worker needs repeated feedback,
use High for the coordinator and let Railyard check that worker for
Persistent. Railyard reports actual settings and limits. A Persistent
coordinator requires a verified cutoff covering the entire team and its
tools.

Ultra can help with automatic parallel delegation before work is split.
Use Persistent for a long assignment with observable milestones, such as
a migration verified one component at a time. Optimizations still require
a baseline and measurable target. Ordinary coordination and waiting
use ordinary effort.

If you select Persistent or switch mid-chat, Railyard refines a working
brief from your request and verified constraints, leaving your message
and picker intact. It preserves the objective, limits and past attempts
across follow-ups. Every step needs a check and a finite budget. Both
optimization and execution require a host-enforced absolute deadline
before Persistent dispatch. The selector itself cannot terminate a worker.

The startup guide and Orchestrate carry this check. When the host hides
effort, Railyard still checks eligible long assignments before recommending
Persistent. In Codex, review changed plugin hooks in `/hooks` or Settings
→ Hooks if prompted. No per-message prompt hook is required.

Check the chosen model and the actual launch tool. The native picker, CLI
and CE adapter can offer different efforts. If the mode is optional and
unavailable, keep the engine and use supported ordinary effort with
verifiable checkpoints. Report a missing required mode before dispatch.

Give workers observable acceptance checks and let them change tactics
within their assigned scope and permissions. For motion or sound, inspect
an authorized recording on a supported route. Use only permitted frames or
transcripts as alternatives. Report any evidence gaps and retain required
tests and measurements.

## Scope

Orchestrate handles assignment, dependency order, authorized placement, and
synthesis. A worker runs bounded commands over approved SSH when useful and
honors local-only constraints. Create a user-visible task only for a permitted
provider, tenant, audience, and data class. CE owns review settlement and CI
for each applicable shipping lane.

## Source

Ships in the `railyard` plugin.

## Proof point

An actual orchestrated run records each lane's placement, readiness, returned evidence, and terminal state against the agreed acceptance criteria. Record the model and effort when the destination provides them.
