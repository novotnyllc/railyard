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

Only if T3 designates you captain, follow its instructions and skip the
ordinary workflow below. Delegate directly in T3 by default, even without
Manage or a saved team. Skip discovery on opt-out. For work spanning roles,
the first assigned project thread can also return team options. Offer a
fit once without delaying work or adopting it. This read-only lookup
requires no Manage invocation. For another project resolve `target.projectId`
with `t3_project_list`. Identify the repository in multi-root projects.

**Discovery.** Have one approved thread verify the intended checkout and
run `node "$plugin/skills/manage/scripts/team.mjs" list` from there using
the active plugin. Return the project, template names and purposes, scope,
revision and saved choice. The clone's `railyard.team` can contain overrides
without a template (`savedTemplate: null`). Revision `absent` means no saved team.
Use `{"nonGit":true}` on stdin only for known non-Git projects. Stop on a
list request. For a named team use its exact ID as `initiative.template`.
If the requested project, team or support is missing or ambiguous, hold
that request and clarify through `message_user`. Never substitute Small.

**Preview.** For a team request give the project thread the outcome,
limits, current captain model, provider and known effort, and your current
`orchestrator_capabilities` response. Keep private catalog data within
the approved destination. Reuse that thread for changes and resume.

**Assigned thread.** Follow [captain assignments](../../references/t3.md#captain-assignments).
From the intended checkout run
`node "$plugin/skills/manage/scripts/team.mjs" captain` with JSON on stdin.
Use the captain's snapshot as `models` and its actual settings as `lead`,
for example `{"model":"gpt-6.3-astra","provider":"openai","effort":"high"}`.
Use [team preview](references/team.md#preview-and-setup) for `leadModels`,
`initiative` and non-Git scope. Keep your own catalog and lead out.
Return the revision, applicable roles, sources, specialist choices, targets,
backups and gaps. For “my saved team” require a saved configuration in
this clone. Reconcile any change since discovery before assignment.
For an explicit project save use
[Config](../config/SKILL.md#project-team) with the inspected revision and
repeat the lookup. Preview or setup alone starts no role work. For a start,
prepare a self-contained brief per needed role. Children inherit no parent history.
Check [specialists](../../references/specialists.md#eligibility) in the
destination. Return each permitted verified body and version or report
activation gaps. Include team template and revision, role and component,
effective settings, task pins, allowed backups, approvals and stop conditions.

**Captain.** For an authorized start, check the revision, permissions,
budget, user pins and each proposed `target` against the current host.
Pass the matching provider instance, driver, model and `options` to
`delegate_task`. Include the brief, scope, dependencies, remaining review
rounds, checks, evidence and any authorized PR watch in `task`.
Choose T3's supported role by deliverable.
For a regression test give `engineer.webhook` the Software Engineer brief
and T3 role `test`. For independent review use `review`, the Quality Lead brief,
original request and reachable candidate. PM coverage keeps decisions here
and sends research or implementation to a thread. Reuse eligible owners with `t3_thread_send`
and commission independent review in a fresh thread. Match reports to
task, owner, run and candidate revision. Resolve stale or conflicting
evidence with owners. Report verified results, gaps and links together.

Hold blocked, ambiguous or unverified requirements. Treat omissions as
unknown. A listed backup alone never authorizes substitution. Apply the
[backup rules](references/team.md#responsibilities-and-changes) before dispatch.
A preview grants no launch authority or proof of execution. Keep the existing
PM and claim. On resume reconcile owners, active work and evidence before
assigning more. Never create a competing checkpoint or treat a captain lookup
as a [managed reservation](references/continuity.md#t3-attempts).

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
