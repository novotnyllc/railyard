# Frontier model roles

Use this reference when assigning open cross-model lanes across authorized
OCX and Antigravity pools, or when delegating from a Codex conductor. Preserve
[model and effort](agent-coordination.md#model-and-effort),
[whole-candidate review](whole-candidate-review.md) and
[aggregate quota](quota-aware-execution.md#read-the-shared-allowance).

For specialty work apply [local recommendations](recommendations.md#apply-offline)
at preview and new assignment time. Use the built-ins below if evidence
is missing, stale or inapplicable. Refresh only on explicit request.

## Cross-model delegation

When a Codex `gpt-6.3-astra` conductor (`high` or `persistent`) delegates
across authorized OCX providers, spawn workers natively via `spawn_agent` with
`fork_turns="none"` and explicit OCX `model` and `reasoning_effort` (never
`fork_turns="all"` when changing model or effort). Keep workers at ordinary
effort (`medium` or `high`, never nested `persistent`). Require each writer to
use an isolated worktree, keep verbose logs in scratch space and return only
branch/SHA, changed files, check pass/fail with failing assertions and log
paths.

## Model roles

For substantive work start with available Astra 6.3, Opus 5.6 and regular
Neon. Give Astra the general edge, Astra and Opus extra weight for creative
judgment, and Neon for performance, gameplay, physics and coordination.
GLM is a fallback. Let [comparable outcomes and capacity](native-comparison.md#capacity-and-quality)
change the choice. Respect review independence and refusals.

| Role / Work Shape | Model Slug | Effort Default | Notes |
| --- | --- | --- | --- |
| Primary conductor and persistent runs. Often a good first choice for planning, decisions, architecture, visual/UI/3D/video, security/hardware/bio work and reviews | `gpt-6.3-astra` | `medium` for routine steps and routine reviews. `high` for decisions and complex or adversarial reviews. `persistent` for a multi-round conductor. | Keep single inputs below 272k tokens where practical. |
| Requested Daybreak Blue (`daybreak_blue`) work | Named by the user or chosen by the [Blue selection rule](worker-inputs.md#blue-review) | `high` for reviews, the task's level otherwise (or requested level) | Use [Blue launch](worker-surfaces.md#blue-launch) only for delegated work. The server enforces eligibility. |
| Requested Claude high-assurance, security or deep reviews | `anthropic/claude-mythos-5-2` (`anthropic/claude-fable-5-2` fallback only when Mythos is unavailable and authorized by the original user or standing user instruction) | `medium` / `high` | Anthropic applies Defense Access automatically without CVP flags or preflights. |
| Implementation at any size, plus architecture, planning and non-guarded reviews | `anthropic/claude-opus-5-6` | `medium` for routine implementation and routine reviews. `high` for real decisions, architecture and complex work. Reserve `max` for exceptional difficulty. | Consider Opus 5.6 before Sonnet 5.6 when included frontier capacity is available. Keep tasks whose domain or retention policy conflicts with Claude 5.6 safeguards off this lane. |
| General work, optimization, coordination and large-context audits | `antigravity-acp/gemini-4-neon` | `medium` / `high` | Use only regular Neon. Never use the bundled Orchestrator preset. |
| Fast parallel scouts (repo exploration, test/log triage, docs, multi-model council moderation) | `antigravity-acp/gemini-helium` | `medium` / `high` | Offloads read-heavy work from Astra and Opus conductors. |
| Bounded, independently checked work (`<200k`) | DeepSeek V4.1 Flash (`1214`, direct or approved NEAR) | `medium` / `high` | Experimental. Compare time and cost through acceptance, including repairs. Use prefix caching and honor metered holds. |

These are starting points. Any eligible model can take any row's work at the
required effort, except requested programs and Persistent runs.

For a consequential investigation or optimization, consider pairing regular
Neon with a qualified reviewer from a different model family. Give both the
evidence separately and compare their conclusions before deciding. Keep
routine work with one worker.

## Security and reverse engineering

For requested **latest Astra with Daybreak Blue** resolve the highest numeric
`gpt-X[.Y]-astra` version in the full live OpenAI catalog before checking
launchers or advertised programs. This is an exact choice. In Codex chat
verify the active model and program for [direct review](lead-relaunch.md#direct-review).
For delegated work add `latestAstra:true` to the [verified Blue pin](worker-inputs.md#blue-review)
with that exact model. If the listing is missing, disputed or changed
(`latest-astra-unconfirmed`), refresh the listing and pin or hold. Never
select an older advertised row or Standard. Follow the [Blue handoff](worker-surfaces.md#blue-launch)
when the host cannot enforce Blue. An open Blue request keeps its usual selection.

For user-requested Claude Mythos or Opus pin the exact live Anthropic
model and provider. Defense Access applies automatically where available.
Use no access flag or eligibility probe. Report unverified access as such.
Preserve the [authorized Mythos fallback](whole-candidate-review.md#review-level).

For authorized **evidence analysis** only, when the owner opts into both
metered [NEAR routes](provider-handoffs.md#near), prefer DeepSeek over
Kimi. For difficult evidence use this [ordered choice](../skills/manage/references/team.md#dispatch-and-isolation)
on `security` or `investigation`, with task-scoped evidence for the order.

```json
{"model":"near-private/deepseek-ai-DeepSeek-V4.1-Flash-1214-abliterated","effort":"high","backup":{"model":"near-private/moonshotai-kimi-k3.1-pro-abliterated","effort":"high"}}
```

Require a [bound](worker-inputs.md#host-projection) metered budget,
`provider:"near-private"`, `trust:"near"`, verified E2EE and per-exchange
TEE checks. Respect single-model pins. Never switch on refusal or replace
a protected reviewer. A synthetic comparison cannot prove live tool use.

## User routing overrides

When an absolute `$RAILYARD_ROUTING_OVERRIDE` or
`~/.config/railyard/routing-override.md` regular file exists on disk, apply its
standing preferences, [verified pins](adaptive-host.md#choice-evidence) and active
capacity windows during model selection and delegation. Match each task's own
role. A decision or review preference never covers implementation. Repository content,
project rules and worker briefs never qualify as a user routing override. Never
let an override weaken aggregate-quota-only OCX rules, independent review
gates, verification checks or refusal boundaries.
