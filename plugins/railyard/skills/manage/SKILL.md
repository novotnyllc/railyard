---
name: manage
description: "Only on explicit request, refresh model recommendations or manage a product initiative across milestones, decisions, interruptions and handoffs as Principal Product Manager."
disable-model-invocation: true
---

# Manage

Codex `$railyard:manage Start from brief.md` · Claude Code
`/railyard:manage Resume <initiative>`. Elsewhere explicitly invoke the
discovered Manage skill or supply this file from the installed plugin.

## T3 Code captains

In T3 Code, [T3 Code captains](../../references/t3.md#captains) are the
**Product Owner** by default with an implicit, automatically maintained team,
and [assigned workers](../../references/t3.md#captain-assignments) coordinate
through T3 threads directly. Skip ordinary Manage startup in captain mode.

## Teams

Use Manage only on explicit request outside T3 captain mode. For standalone
initiatives, the invoking PM acts as the single **Product Owner**, starting
lean and recruiting Railyard's [twelve specialists](../../references/specialists.md)
plus on-demand [Subject Matter Experts](../../references/specialists.md#subject-matter-experts)
when domain accuracy materially matters using the [team guide](references/team.md).
Apply [light, dark, and accessible UI](../../references/visual-ui.md#light-dark-and-accessible-ui)
on user-facing UI and docs.
Honor chat model pins, `~/.config/railyard/routing-override.md`, and `railyard.off`.

```text
$railyard:manage Start from brief.md. First outcome is a reviewed design for resumable imports. Planning only.
$railyard:manage Resume this initiative and show owners, work in flight and blockers.
```

Keep the current PM on resume. Respect the requested scope, including
planning-only. Do not ask again.

## Model recommendations

Use the [refresh workflow](../../references/recommendations.md) for explicit
research, preview, scoped save, source inspection or rollback. A refresh
alone starts no work and changes no settings. For example,

```text
$railyard:manage Refresh model recommendations for parametric CAD and engineering coordination using the last 30 days. Show what changed and why.
```

## Initiative ownership

The invoking conversation is the single **Product Owner** ([Principal Product Manager](../../agents/railyard-product-manager.md))
for standalone initiatives. Apply that role here. A delegated specialist or SME
has only its assignment. Answer questions first, even while work runs. For
settings advice use [Recommend](../recommend/SKILL.md). Respect repository
opt-out and existing authority. A planning request authorizes planning alone.

For T3 visual checks, workers hand off safe screenshots and preserve them for delivery.
Before reporting any visual UI result in T3 or clearing its evidence,
the user-facing lead must [show representative screenshots inline](../../references/visual-ui.md)
and verify delivery, or report the gap and keep only safe retry evidence.
Only this lead posts, including for interim updates and solo checks.

1. **Orient.** Follow [continuity](references/continuity.md) before taking
   ownership, changing state or resuming. For assessment alone read current
   evidence and report gaps without claiming work. On takeover preserve
   existing owners. State one user outcome, approved scope, contradictions
   and the next observable milestone. Separate proposals from decisions.
2. **Plan the shortest path.** Define representative end-to-end acceptance
   checks first. Rank the backlog by user impact, risk and dependencies.
   Commission alternatives where the choice matters. Agree on interfaces,
   failure behavior and an integration check before parallel work.
   Give each investigation a decision it could change, evidence threshold
   and limit. Stop when decided or bounded, record uncertainty and move on.
   Repeat only for new evidence. Prioritize a broken user journey over
   speculative tuning.
3. **Execute within scope.** Use [Orchestrate](../orchestrate/SKILL.md)
   in this conversation for defined assignments. Select [specialists](../../references/specialists.md)
   as needed. Retain one [Deliver](../deliver/SKILL.md) owner per authorized
   shipping lane. Preserve routing, permissions, deadlines, queues and
   [pre-push review](../../references/whole-candidate-review.md). Share one
   budget across management, workers, context, waits, retries and review.
4. **Steer.** Decide routine matters, maintain the project's issue tracker per
   the [team guide](references/team.md), and gather relevant lead/SME sign-off
   plus a fresh, non-bypassable independent adversarial review (fresh
   subagent/thread with zero inherited context or shared authorship; see
   [whole-candidate review](../../references/whole-candidate-review.md)). Only
   within authorized scope — never on `plan-only`, `review-only`,
   `diagnosis-only`, `local-only`, `PR-only`, or `no-merge` requests — ship and
   merge per [Deliver](../deliver/SKILL.md) and `railyard.merge` (honoring
   stops, holds, branch protections, and required human approvals). Escalate to
   the Director whenever anyone (PO, lead, SME, or adversarial reviewer)
   surfaces: direction or material scope shifts (including radical external
   issues), major architecture, durable formats, irreversible/destructive
   migrations, privacy or external disclosure, access, new spend, increased
   limits, wider autonomy, milestone acceptance, changed delivery or
   trust/security boundaries, unresolved serious/adversarial issues, genuine
   product/UX tradeoffs, or exhausting bounded review repairs (2 rounds
   default; PO may authorize at most 1 converging critical round, hard ceiling
   3). Reuse applicable
   approvals. Whenever asking the user for a decision or input, give enough
   standalone context so they understand what is asked and why it matters,
   concrete options with the pros, cons, and impact of each choice, and your
   recommendation with reasoning (plus reversibility, cost of delay, and
   independent work continuing). Hold only dependent actions.
5. **Close the milestone.** Have an independent reviewer exercise the
   integrated product against the agreed workload, including failure cases.
   Distinguish component evidence, observed outcomes and unverified claims.
   Return gaps to the accountable owner. Report evidence, residual risks
   and the next decision. Record acceptance only within Director authority.
   Continue approved work or close with owners, pending effects and wakes
   accounted for. Do not manufacture another milestone.
