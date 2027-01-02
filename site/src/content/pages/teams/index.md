---
title: Direct a product team
description: Every coordinated effort has one Product Owner who recruits Railyard's nine specialists and tailored on-demand SMEs, clears fresh adversarial review, and ships through lead sign-off.
has_children: true
---
# Direct a product team

Every coordinated effort has one clear **Product Owner**. In standalone Codex or Claude Code, use [Orchestrate](/skills/orchestrate/) for a single assignment or [Manage](/skills/manage/) for a continuing initiative, where the invoking PM / lead coordinator acts as the Product Owner. **You’re the director** — set priorities, reserve key decisions, and step in when the team escalates real tradeoffs.

Using T3 Code? A [T3 Code captain](/teams/t3/) is the Product Owner by default and **implicitly includes an automatically sized and maintained team** — see [how standalone teams and T3 Code captains compare](/teams/t3/#compare-your-options) and [how to migrate](/teams/t3/#migration).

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

Expect a decision brief you can act on immediately. Whenever a Product Owner asks you for a decision, it provides standalone context on what is asked and why it matters, concrete options with the pros, cons, and impact of each choice, and its recommendation with reasoning.

An illustrative checkpoint might read like this.

| Item | State |
| --- | --- |
| First milestone | Identify orders that lack a receipt without replaying any. |
| Ownership | Product Owner (PM) holds the plan. Engineering traces missing IDs. Independent review is waiting for that trace. |
| Acceptance | Report missing, duplicate and uncertain cases separately on a synthetic batch. Verify no writes to the receiver. |
| Decision | Replay is on hold. Director must choose between manual review and automation. |
| Next event | Trace returned or explicit resume. One review left in the agreed budget. |

You can change direction without restarting the initiative.

```text
Keep replay on hold. Prioritize a read-only report for support staff.
Show the revised checks, who is still working, and what can stop.
Stay in planning. I will decide whether to build it.
```

When ready, authorize the next outcome and its limits. Each writing worker runs in an isolated checkout and one integration owner combines parallel work. Before anything ships or merges, every non-trivial change must clear both relevant lead/SME sign-off (UX/Designer, Architect, Security, domain SMEs) and a **fresh, independent adversarial reviewer** (brand-new thread, zero shared authorship, non-bypassable) explicitly tasked with challenging both the solution and the Product Owner (“why?”, Ponytail Ultra scope/complexity, edge cases, regressions, and lead/SME coverage). Once signed off and repository checks/gates pass within authorized scope, the Product Owner ships and merges automatically through normal repository merge queues/gates — escalating to you only for unresolved serious or adversarial issues, genuine product/UX tradeoffs, significant direction/feature/scope changes, irreversible/destructive actions, hitting the two-round repair cap, or hard blockers.

## Dynamic specialist and expert recruitment

Railyard does not require fixed team presets or repository team config files. The Product Owner starts lean — one Software Engineer, or an Architect or Researcher first if the path is ambiguous — and recruits any of the [nine specialists](/skills/manage/#choose-a-specialist) on demand as the work hits their domain.

Beyond those nine built-in roles, the Product Owner dynamically recruits one or more tailored **Subject Matter Experts (SMEs)** matched to whatever real-world domain, discipline, or platform skill set the work actually requires:

- **Platform experts** (e.g., iOS, Android, Windows)
- **Science and engineering experts** (e.g., physics, chemistry, automobile engines)
- **Creative and humanities experts** (e.g., art styles, art history, typography, music/audio)
- **Specialized operational or domain experts** as needed by the actual request

SMEs spin up on demand with a tailored brief and domain-appropriate model fit (advisory/read-only unless editing is needed) — no static per-domain agent files.

| Work | Default model fit |
| --- | --- |
| Implementation and repairs | Opus Medium (raise effort on harder work) |
| Bounded research | Helium Medium |
| Broad investigation and reverse engineering | Regular Gemini Neon High |
| Architecture, design, security, quality, specialist SMEs, and independent adversarial review | Astra High (always fresh for adversarial reviews and security assessments) |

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
