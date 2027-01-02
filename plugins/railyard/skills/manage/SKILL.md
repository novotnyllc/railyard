---
name: manage
description: "Only on explicit request, refresh model recommendations, preview or configure a team or manage a product initiative across milestones, decisions, interruptions and handoffs as Principal Product Manager."
disable-model-invocation: true
---

# Manage

Codex `$railyard:manage Start from brief.md` · Claude Code
`/railyard:manage Resume <initiative>`. Elsewhere explicitly invoke the
discovered Manage skill or supply this file from the installed plugin.

## Captain teams

[T3 captains](../../references/t3.md#captains) and their
[assigned workers](../../references/t3.md#captain-assignments) use the
[captain team guide](references/captain-teams.md) for discovery, preview
and assignments. Skip ordinary Manage startup.

## Teams

Use Manage only on explicit request. Discovery alone never authorizes a
claim, saved change or start. In T3 use the project composer and the model
picker for a new lead. Keep the current PM on resume. For native workers
even inside T3, go straight to the [small team setup](references/team.md#small-team-setup)
with the target harness catalog. Use T3 provider inventory only for
app-owned delegation. Follow the [team guide](references/team.md) for assignments.

```text
$railyard:manage Show recommended teams for this project and what would run here.
$railyard:manage Start a small team for this project. Use Neon High to coordinate, Opus Medium to implement, Astra High for independent review. Save these preferences for this project. First outcome is a reviewed design for resumable imports. Planning only.
$railyard:manage Use the product team here. Add an archive engineer using Opus Medium with Astra High as backup. Save for this project.
$railyard:manage Set the archive engineer backup to Neon High for this project.
Clear that backup.
Remove the archive engineer from this project.
$railyard:manage Change only research workers to Neon High for this project.
$railyard:manage Remove the research worker override and show the effective team.
$railyard:manage Use Astra High for this implementation only.
$railyard:manage Resume this initiative and show owners, work in flight and blockers.
```

Preview is read-only. Save only on request. Setup alone starts no workers
and makes no PM claim. One clear start request with an outcome is enough.
Respect the requested scope, including planning-only. Do not ask again.
For [T3 delegation](../../references/t3.md), bind the actual destination
and [reserve each attempt](references/continuity.md#t3-attempts) before
calling the host. Report held work, observed settings and verification separately.

## Model recommendations

Use the [refresh workflow](../../references/recommendations.md) for explicit
research, preview, scoped save, source inspection or rollback. A refresh
alone starts no work and changes no settings. For example,

```text
$railyard:manage Refresh model recommendations for parametric CAD and engineering coordination using the last 30 days. Show what changed and why.
```

## Initiative ownership

The invoking conversation is the one [Principal Product Manager](../../agents/railyard-product-manager.md).
Apply that role here. A delegated specialist has only its assignment.
Answer questions first, even while work runs. For settings advice use
[Recommend](../recommend/SKILL.md). Respect repository opt-out and existing
authority. A planning request authorizes planning alone.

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
4. **Steer.** Decide routine matters. Escalate direction, material scope,
   major architecture, durable formats, irreversible migration, privacy,
   access, disclosure, new spend, increased limits, wider autonomy, milestone
   acceptance or changed delivery boundaries to the Director. Reuse applicable
   approvals. Give the decision, recommendation, strongest alternative,
   evidence, tradeoffs, reversibility, cost of delay and independent work
   continuing. Hold only dependent actions.
5. **Close the milestone.** Have an independent reviewer exercise the
   integrated product against the agreed workload, including failure cases.
   Distinguish component evidence, observed outcomes and unverified claims.
   Return gaps to the accountable owner. Report evidence, residual risks
   and the next decision. Record acceptance only within Director authority.
   Continue approved work or close with owners, pending effects and wakes
   accounted for. Do not manufacture another milestone.
