# Agent coordination

After dispatch, continue independent coordination only. Workers and descendants report
completion, blockers and dependencies. Avoid duplicate assignments,
polling and repeated status requests.

## Plan execution

On all clients follow the [invocation syntax](../skills/orchestrate/SKILL.md#where-to-start).
Confirm execution intent, plan, prerequisites and limits. Resolve ambiguity [before asking](../skills/orchestrate/references/readiness.md#before-asking-the-user).
A planning or review request alone
authorizes neither execution nor publication.

Keep the current chat as the user's coordinator. Assign research,
implementation, integration, and verification to workers even for a single unit.
Map dependencies, shared contracts and runtime resources. Group coupled work.
Parallelize independent units within capacity. Give concurrent writers a
[worktree and branch](#worktree-ownership) each and verify the base commit
before edits. Include needed facts from untracked plans.

Apply [CE implementation routing](../skills/deliver/references/ce-call-adapter.md#implementation-engine).
Split each assignment once. For one PR, assign one delivery worker to verify
the combined change and own publication. Resume [Deliver](../skills/deliver/SKILL.md#before-every-push)
at review and publication without routing implementation again. Sequence
PRs by dependency and honor local-only and other stops. For one PR, commit
prerequisites to the integration branch before dependent units branch.
For multiple PRs, land prerequisite changes first.

## Recommend a relaunch

On direct invocation compare live lead settings with the work in both
directions. Any lead can assess its own fit and apply prescribed worker
routes. Keep a suitable lead through delivery. In Antigravity, keep Gemini 4
Neon High for a routine rebase through authorized delivery. A worker setting
never requires a lead change. Stop on unknown lead settings or conflicting pins.
For Recommend, adaptive work or a material mismatch, apply the
[lead checks and copyable prompt](lead-relaunch.md).

## Model and effort

Use Astra 6.3 (`gpt-6.3-astra`) **high** for complex coordination and
decomposition. For sustained coordination check [Persistent](persistent.md#select-the-execution-owner).
Apply user and harness restrictions at every depth.

Before every dispatch, follow-up, resume and phase change, even with the
same worker, reassess model and effort. Set both explicitly for retries,
repairs, wrappers and helpers too. Use [safe handoffs](provider-handoffs.md#changing-settings)
when inherited values differ. Brief-only workers cannot publish.
Before assigning a fresh worker check the checkpoint, running jobs and publisher authority.

With any coordinator, require Astra 6.3 for discretionary model selection,
brainstorming, planning and design decisions. Delegate those judgments to Astra workers.
Default every review, including adversarial passes, to Astra 6.3. Only an
explicit model named by the original user for a specific review
[overrides](worker-inputs.md#host-projection) that default for that pass.
Preserve independence, effort, access and separate gates.

Running `route.mjs` and following
its verified result are routine coordination. For missing routes,
report the specific blocker for that unit and continue independent work.
Use **high** for bounded decisions and independent review, **xhigh** for
architecture, substantial plans and complex or adversarial reviews,
**max** for exceptional difficulty with justification over high or xhigh.
Apply [review policy](whole-candidate-review.md) and verify settings even
for nested CE workers. Never substitute a model or lower effort under quota pressure.

When the model is open, honor explicit choices, native inheritance and
CE's engine selection. Run the [worker router](provider-task-routing.md#bounded-workers)
on the current operation. Prescribed integration, access checks and mechanical
publication can use Low. Separate acceptance decisions, which require Astra.
Use the lowest sufficient effort. Raise it for
reasoning gaps exposed by checks. Retain the same effort after a transient
failure only if still appropriate.

| Effort | Fit |
| --- | --- |
| **Low** | Mechanical edits and simple checks |
| **Medium** | Routine implementation, documentation and debugging |
| **High** | Complex implementation, difficult debugging or consequential changes |
| **Ultra** | Automatic parallel delegation before the coordinator splits complex work |
| **Persistent** | Sustained work with repeatable feedback, one owner, acceptance checks and a stop condition |

Check quota before costly runs or extensions. Use [verified routes](provider-task-routing.md#reuse-verified-routes)
for both the model and the launch tool. If a required model or effort is
unavailable or unverified, stop and report the blocker before dispatch.
For unsupported optional modes keep the selected engine and use supported
ordinary effort with explicit checkpoints. Preserve the endpoint. Do not bypass CE with a direct CLI launch.

## Worker briefs and evidence

Mark each assigned worker stage with outcome, checks, dependencies, owned
paths, permissions, publication authority and stop condition. Apply
[Persistent preflight](persistent.md) where relevant. Require evidence.
Workers and helpers never re-enter Orchestrate or redispatch the assignment.

For every handoff, including native and same-host workers, send only the
context needed, never credentials. Caller authority and endpoint are upper
bounds. Verify [publication authority](publication-authority.md) independently.
Only the coordinator sequences dependencies. Workers cannot issue holds or
approvals to one another. They may change tactics within owned paths and
permissions. Preserve conventions and approvals. [Check each blocker](../skills/orchestrate/references/readiness.md#before-asking-the-user).
Report dependencies and continue independent work around blockers.

For motion, interaction or sound inspect a short authorized recording if
the tool supports it and the route permits the data. Otherwise use only
permitted screenshots, frames or transcripts. If unavailable, report the
gap without sharing data. Preserve required tests and measurements.

## Worktree ownership

Give concurrent writers in one repository a separate Git worktree and branch
before edits, even for disjoint files. A shared checkout is fine for read-only
work. Specify owned and forbidden paths. Assign one integration worker to
combine verified results before publication.

Keep worktrees and durable evidence outside temporary directories. Reuse
suitable harness worktrees or use `compound-engineering:ce-worktree` where
available. Verify path, branch and base. If isolation is unavailable,
serialize the writes.

After the writer stops, remove a worktree created by this task only when its
output is verified as integrated and it has no changes or untracked files,
including ignored files. Use Git or harness cleanup without force. Preserve
user-owned, active, unmerged, dirty, and untracked work. Report the path and
reason for every retained task worktree. Task archival and process cleanup
require separate authorization.

## When the coordinator has nothing else to do

Yield with pending work only when the harness guarantees resumption on child
events. An in-turn notification alone cannot guarantee resumption. Otherwise
block on an event wait with a substantial timeout. Handle events and re-arm
until complete. Timeout leaves work pending. Poll only for concrete recovery
or when the carrier lacks events and waits, with a deadline and backoff.
Retain ownership and verify artifacts before acceptance.

Use the [client wait mapping](worker-surfaces.md#tool-behavior) when a
carrier needs specific wake or resume handling.

## User-visible tasks

Before creating or forking a task, verify destination, data and retained
history under the [visible task checks](worker-surfaces.md#user-visible-tasks).
