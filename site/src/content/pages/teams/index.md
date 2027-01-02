---
title: Direct a product team
description: Coordinate an ongoing initiative with Railyard's nine specialists in standalone Codex or Claude Code, or pair Railyard with a T3 Code captain.
has_children: true
---
# Direct a product team

For a single assignment, use [Orchestrate](/skills/orchestrate/). For a continuing initiative in standalone Codex or Claude Code, use [Manage](/skills/manage/). **You’re the director.** Set priorities, reserve key decisions, and decide what counts as accepted. The current conversation acts as product manager (PM), keeping the roadmap and recruiting specialist roles only as the work needs them.

Using T3 Code? Pair Railyard with a [T3 Code captain](/teams/t3/) instead — see [how standalone teams and T3 Code captains compare](/teams/t3/#compare-your-options) and [how to migrate](/teams/t3/#migration).

Start in a fresh project chat after [installation](/start/install/). Prompts here use Codex; in Claude Code replace `$railyard:manage` with `/railyard:manage`.

## From a fix to a milestone

Suppose you [fixed retries](/delivery/lifecycle/) for new orders. What about the ones customers already lost? A product question remains even if the code shipped.

```text
$railyard:manage Plan recovery of earlier orders after webhook outages.
Compare automatic replay with a queue for human review. Recommend
the first milestone and have someone independent challenge the plan.
Keep a private checkpoint. Planning only. No edits to the product,
customer contact or replay. Bring the replay decision back to me.
```

Expect a decision brief you can act on immediately. Whenever a PM, coordinator, or captain asks you for a decision, it provides standalone context on what is asked and why it matters, concrete options with the pros, cons, and impact of each choice, and its recommendation with reasoning.

An illustrative checkpoint might read like this.

| Item | State |
| --- | --- |
| First milestone | Identify orders that lack a receipt without replaying any. |
| Ownership | PM holds the plan. Engineering traces missing IDs. Independent review is waiting for that trace. |
| Acceptance | Report missing, duplicate and uncertain cases separately on a synthetic batch. Verify no writes to the receiver. |
| Decision | Replay is on hold. Director must choose between manual review and automation. |
| Next event | Trace returned or explicit resume. One review left in the agreed budget. |

You can change direction without restarting the initiative.

```text
Keep replay on hold. Prioritize a read-only report for support staff.
Show the revised checks, who is still working, and what can stop.
Stay in planning. I will decide whether to build it.
```

When ready, authorize the next outcome and its limits. Each writing worker runs in an isolated checkout, one integration owner combines parallel work, and a fresh reviewer challenges the integrated result.

## Dynamic specialist recruitment

Railyard does not require fixed team presets or repository team config files. The PM starts lean — one Software Engineer, or an Architect or Researcher first if the path is ambiguous — and recruits any of the [nine specialists](/skills/manage/#choose-a-specialist) on demand as the work hits their domain.

| Work | Default model fit |
| --- | --- |
| Implementation and repairs | Opus Medium (raise effort on harder work) |
| Bounded research | Helium Medium |
| Broad investigation and reverse engineering | Regular Gemini Neon High |
| Architecture, design, security, quality, and independent review | Astra High (always fresh for reviews and assessments) |

These are starting preferences; any eligible model can fill a role. Override a role for one request in chat, or set standing personal overrides in `~/.config/railyard/routing-override.md`. Use `railyard.off` ([Config](/skills/config/)) to disable Railyard in a repository.

```text
$railyard:manage For this review only, use Astra High. Leave standing overrides alone.
```

## Pause and resume

```text
$railyard:manage Pause new assignments. Record remaining limits,
active work, decisions and holds. Tell me what can still run,
what will wake you, and where to resume.
```

Return to the original conversation and checkout when possible.

```text
$railyard:manage Resume order recovery from the current checkpoint.
Reconcile owners and results first. Keep replay on hold.
Tell me what changed before starting anything else.
```

A different chat needs an authorized [handoff](/skills/manage/#what-survives-a-handoff), a current record, and one exclusive PM claim. A checkpoint saves state; [whether work continues](/why-railyard/#what-keeps-working-after-i-leave) depends on the host.
