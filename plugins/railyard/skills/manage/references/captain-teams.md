# Captain teams

For [T3 captains](../../../references/t3.md#captains) and their
[assigned workers](../../../references/t3.md#captain-assignments).
Delegate directly in T3 by default, even without Manage or a saved team.
Skip discovery on opt-out. For work spanning roles,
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

For backup decisions, pass the captain's actual call arguments as
`capabilityRequest` alongside `models` in the Railyard input. Use a fresh,
unfiltered `orchestrator_capabilities` call with `{"refresh":true}` and
the actual `environmentId` if specified. Respect T3's call limits.
Search filters models before T3 counts `omittedModels`. Missing request
evidence, a search, omissions or restricted access leave the backup on
hold. Never reconstruct the arguments or combine listings.

**Assigned thread.** From the intended checkout run
`node "$plugin/skills/manage/scripts/team.mjs" captain` with JSON on stdin.
Use the captain's snapshot as `models` and its actual settings as `lead`,
for example `{"model":"gpt-6.3-astra","provider":"openai","effort":"high"}`.
Use [team preview](team.md#preview-and-setup) for `leadModels`,
`initiative` and non-Git scope. Keep your own catalog and lead out.
For proposed work include [deliverables](../../../references/native-selection.md#deliverables)
by role, for example `"outputs":{"engineer.webhook":["tests"],"review":["finding"]}`.
Use `adversarial-finding` for an adversarial review. Omit `outputs` to inspect
settings alone. Only named work gets targets. Recheck when the work changes.
Separate findings from other work and design decisions from edits.
For security assessments use a fresh isolated worktree.
An incompatible PM cannot cover a restricted role. Report the conflict.
Return the revision, applicable roles, sources, specialist choices, targets,
backups and gaps. For “my saved team” require a saved configuration in
this clone. Reconcile any change since discovery before assignment.
For an explicit project save use
[Config](../../config/SKILL.md#project-team) with the inspected revision and
repeat the lookup. Preview or setup alone starts no role work. For a start,
prepare a self-contained brief per needed role. Children inherit no parent history.
Check [specialists](../../../references/specialists.md#eligibility) in the
destination. Return each permitted verified body and version or report
activation gaps. Include team template and revision, role and component,
effective settings, task pins, allowed backups, approvals and stop conditions.

**Captain.** For an authorized start, check the revision, permissions,
budget, user pins and each proposed `target` against the current host.
Pass the matching provider instance, driver, model and `options` to
`delegate_task`. Include the brief, scope, dependencies, remaining review
rounds, checks, evidence and any authorized PR watch in `task`.
Repeat the captain assignment and publication limit on follow-ups.
Choose T3's supported role by deliverable.
For a regression test give `engineer.webhook` the Software Engineer brief
and T3 role `test`. For independent review use `review`, the Quality Lead brief,
original request and reachable candidate. PM coverage keeps decisions here
and sends research or implementation to a thread. Reuse eligible owners with `t3_thread_send`
and commission independent review in a fresh thread. Match reports to
task, owner, run and candidate revision. Resolve stale or conflicting
evidence with owners. Report verified results, gaps and links together.

Hold blocked, ambiguous or unverified requirements. Treat omissions as
unknown. Resolve access or catalog problems before reconsidering a backup.
A listed backup alone never authorizes substitution. Apply the
[backup rules](team.md#responsibilities-and-changes) before dispatch.
A preview grants no launch authority or proof of execution. Keep the existing
PM and claim. On resume reconcile owners, active work and evidence before
assigning more. Never create a competing checkpoint or treat a captain lookup
as a [managed reservation](continuity.md#t3-attempts).
