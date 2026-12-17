# Agent coordination

After dispatch, continue independent coordination only. Workers report
completion and blockers. Avoid duplicate assignments,
polling and repeated status requests.

## Plan execution

All clients use [invocation syntax](../skills/orchestrate/SKILL.md#where-to-start).
Honor intent, endpoint and limits.
A planning or review request alone
authorizes neither execution nor publication.

Keep the current chat as the user's coordinator. Assign research,
implementation, integration, and verification to workers even for a single unit.
Map dependencies, shared contracts and runtime resources. Group coupled work.
Parallelize independent units within capacity. Give each writing lane a
[worktree and branch](#worktree-ownership) and verify the base commit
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
same worker, reassess model and effort. Apply both to retries, repairs, wrappers and helpers. Use [safe handoffs](provider-handoffs.md#changing-settings)
when inherited values differ. Brief-only workers cannot publish.
Before assigning a fresh worker check checkpoint, running jobs and publisher authority.

Require Astra 6.3 for discretionary model selection,
brainstorming, planning and design decisions. Delegate those judgments to Astra workers.
Default every review, including adversarial passes, to Astra 6.3. Only an
explicit model named by the original user for a specific review
[overrides](worker-inputs.md#host-projection) that default for that pass.
Preserve independence, effort, access and separate gates.

Running `route.mjs` and following its decision are routine coordination.
Report the blocker for that unit and continue independent work.
Default to **high** for bounded decisions and independent review, **xhigh** for
architecture, substantial plans and complex or adversarial reviews,
**max** for exceptional difficulty.
Named Fable 5.2 reviews use Medium/High defaults.
Apply [review policy](whole-candidate-review.md) and verify settings even
for nested CE workers. Never substitute a model or lower effort under quota pressure.

When the model is open, honor explicit choices, native inheritance and
CE's engine selection. Run the [worker router](provider-task-routing.md#bounded-workers). Prescribed integration, access checks and mechanical
publication can use Low. Separate acceptance decisions, which require Astra.
Use [native v2](native-selection.md) effort rules when enabled.
Otherwise set the lowest sufficient effort explicitly. Escalate reasoning gaps exposed by checks.
Reassess before retrying at the same effort after transient failure.
Justify High and above against the [next lower effort](quota-aware-execution.md#check-progress).

| Effort | Fit |
| --- | --- |
| **Low** | Mechanical edits, lookups and simple checks |
| **Medium** | Routine implementation with strong checks, documentation and debugging |
| **High** | Complex implementation, difficult debugging or consequential changes |
| **Ultra** | Automatic parallel delegation before the coordinator splits complex work |
| **Persistent** | Sustained work with repeatable feedback, one owner, acceptance checks and a stop condition |

Check quota before costly runs or extensions. For v1 use [verified routes](provider-task-routing.md#reuse-verified-routes)
for both the model and the launch tool. If a required model or effort is
unavailable or unverified, stop and report the blocker before dispatch.
For unsupported optional modes keep the selected engine and use supported
ordinary effort with explicit checkpoints. Preserve the endpoint. Never bypass CE with a direct CLI launch.

## Worker briefs and evidence

Authorize the assigned stage only. Specify expected
output, owned paths, relevant tests, dependencies, permissions, known constraints and
stop condition. Reuse current facts and existing owners. Group related
questions. Separate fact gathering from decisions and independent review.
Apply [shared guidance](../skills/orchestrate/references/readiness.md) and
[Persistent preflight](persistent.md) when applicable. Require evidence.
Workers and helpers never re-enter Orchestrate or redispatch the assignment.

For every handoff (native and same-host), send only the
context needed, never credentials. Caller authority and endpoint are upper
bounds. Verify [publication authority](publication-authority.md) independently.
Only the coordinator sequences dependencies. Workers cannot issue holds or
approvals to one another. Workers may change tactics within owned paths and
permissions. Report dependencies. Continue independent work.

For motion, interaction or sound inspect a short authorized recording if
the tool supports it and the route permits the data. Otherwise use only
permitted screenshots, frames or transcripts. If unavailable, report the
gap without sharing data. Preserve required tests and measurements.

## Worktree ownership

Give each writing lane a separate Git worktree and branch before edits,
even for disjoint files. A shared checkout is fine for read-only work.
Specify owned and forbidden paths. Assign one integration worker.
Verify path, branch and base. Keep worktrees and evidence outside temporary
directories. Reuse suitable harness worktrees or `compound-engineering:ce-worktree`.
Block writes without isolation. Claim the lane atomically before dispatch.
Transfer only after [verified release](provider-handoffs.md#checkpoint-evidence).
Keep the claim through timeout or uncertain effects.

After writers stop, clean task-created worktrees and local and remote branches.
Recheck tips before deletion. Verify integration into the intended base.
For squashes match the merged PR head and confirm the squash on base.
Delete an unintegrated task-only tip only with explicit authorization
and verified obsolescence or supersession. Preserve active, shared, user-owned, protected, dirty,
untracked, ignored or uncertain work. Remove worktrees without force.
Verify cleanup. Report retained paths and reasons.
Task archival and process cleanup require separate authorization.

## When the coordinator has nothing else to do

Yield only with guaranteed resumption on child events. In-turn notifications
are insufficient. Otherwise wait with long timeouts, re-arming
until complete. Timeout leaves work pending. Poll only for concrete recovery
or when the carrier lacks events and waits, with a deadline and backoff.
Retain ownership and verify artifacts before acceptance.

Use [client wait mapping](worker-surfaces.md#tool-behavior) for wake and resume.

## User-visible tasks

Before creating or forking a task, verify destination, data and retained
history under the [visible task checks](worker-surfaces.md#user-visible-tasks).
