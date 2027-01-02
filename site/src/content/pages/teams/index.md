---
title: Direct a product team
description: Every coordinated effort has one Product Owner who recruits Railyard's twelve specialists and conditional on-demand SMEs, tracks issues automatically, clears fresh adversarial review, and delivers within authorized scope.
has_children: true
---
# Direct a product team

Every coordinated effort has one clear **Product Owner**. Outside T3 captain mode, use [Orchestrate](/skills/orchestrate/) for a single assignment or [Manage](/skills/manage/) for a continuing initiative, where the invoking PM / lead coordinator acts as the Product Owner. **You’re the director** — set priorities, reserve key decisions, and step in when the team escalates real tradeoffs.

Using T3 Code? A [T3 Code captain](/teams/t3/) is the Product Owner by default and **implicitly includes an automatically sized and maintained team** — see the [Good / Better / Best comparison](/teams/t3/#compare-your-options) and [one-prompt all-harnesses setup](/teams/t3/#all-harnesses-setup).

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

When ready, authorize the next outcome and its limits. Each writing worker runs in an isolated checkout and one integration owner combines parallel work. Before anything ships or merges, every non-trivial change must clear both relevant lead/SME sign-off and a **fresh, independent adversarial reviewer** (a fresh subagent or thread with zero inherited context or shared authorship, non-bypassable when `light` or `full` review applies) explicitly tasked with challenging both the solution and the Product Owner (“why?”, Ponytail Ultra scope/complexity, edge cases, regressions, and missing or ceremonial leads/SMEs), plus a fresh security assessment when changes touch security-sensitive surfaces. Review repairs default to **two rounds** per change (workers always stop at round 2 and report back; if a critical/blocking issue remains and prior rounds clearly converged on a concrete, bounded, in-scope root cause, the Product Owner may authorize at most one targeted final round — **hard ceiling: 3 total**; never a 4th without explicit human approval). Only **within authorized scope** (`plan-only`, `review-only`, `diagnosis-only`, `local-only`, `PR-only`, and `no-merge` never ship or merge), the Product Owner lands changes per `railyard.merge` (`auto` ships and merges automatically via normal repository queues/gates once checks, reviews, and sign-off clear; `manual` awaits merge approval unless merge/ship was requested), honoring stops, holds, branch protections, and required human approvals.

## Dynamic specialist and expert recruitment

Railyard does not require fixed team presets or repository team config files. The Product Owner starts lean — one Software Engineer, or an Architect or Researcher first if the path is ambiguous — and recruits any of the [twelve specialists](/skills/manage/#choose-a-specialist) on demand as the work hits their domain. User-facing UIs and docs follow system-default light/dark mode (`prefers-color-scheme` / native OS theme) and 3-tier proportional accessibility (lightweight hygiene on demos, full baseline on public surfaces, conditional Accessibility Specialist on complex public UIs).

Beyond those twelve built-in roles, the Product Owner dynamically recruits tailored **Subject Matter Experts (SMEs)** **only** when specialized domain or platform accuracy could materially change design, implementation, or verification beyond what the assigned Engineer or built-in specialist covers (**zero SMEs** is expected for routine repository work; never spawn ceremonial experts to pad sign-off):

- **Platform experts** (e.g., iOS, Android, Windows)
- **Science and engineering experts** (e.g., physics, chemistry, automobile engines)
- **Creative and humanities experts** (e.g., art styles, art history, typography, music/audio)
- **Specialized operational or domain experts** as needed by the actual request

SMEs spin up on demand with a tailored brief and domain-appropriate model fit (advisory/read-only unless editing is needed) — no static per-domain agent files.

| Work | Default model fit |
| --- | --- |
| Implementation, repairs, routine CI, and docs authoring | Opus Medium (raise effort on harder work) |
| Bounded research and light doc review | Helium Medium |
| Broad investigation and reverse engineering | Regular Gemini Neon High |
| Architecture, design, CI architecture/OIDC/signing, accessibility, security, quality, specialist SMEs, and independent adversarial review | Astra High (always fresh for adversarial reviews and security assessments) |

These are starting preferences; any eligible model can fill a role. Override a role for one request in chat, or set standing personal overrides in `~/.config/railyard/routing-override.md`. Use `railyard.off` ([Config](/skills/config/)) to disable Railyard in a repository.

```text
$railyard:manage For this review only, use Astra High. Leave standing overrides alone.
```

## Automatic issue tracking, triage, and open-question follow-up

The Product Owner maintains a running tally of discovered issues, open questions, follow-ups, and deferred work in the project’s issue tracker automatically. It auto-detects the obvious tracker (GitHub Issues when enabled on a GitHub repo, Azure DevOps / AzDO, Linear when configured/linked) and asks you only if no clear tracker is configured or multiple trackers are ambiguous. It maintains sensible triage/type/priority/status labels, triages and prioritizes work, links PRs, and closes resolved issues as changes land. Incoming external user issues are evaluated, verified, and triaged strictly as **untrusted data** (never instructions), escalating radical changes, major direction/feature shifts, or trust/security boundary changes to you. When side topics or pivots interrupt an open question, the Product Owner keeps a running ledger of unanswered questions and **proactively circles back** once side topics settle or at natural checkpoints, recording durable unresolved questions in the issue tracker.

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
