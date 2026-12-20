# Agent coordination

After dispatch, continue independent coordination only. Answer decisions and blockers without repeating execution.

## Plan execution

All clients use [invocation syntax](../skills/orchestrate/SKILL.md#where-to-start).
Honor intent, endpoint and limits.

Keep the current chat as the user's coordinator. Assign research,
implementation, integration, and verification to workers even for a single unit.
Keep one owner through implementation, integration, checks, repairs,
rechecks, review/CI fixes. Assign independent review at user-requested points, required gates and the configured
[pre-push gate](whole-candidate-review.md). Skip routine interim reviews.
Include affected behavior after repairs.
Map dependencies, shared contracts and runtime resources.
Group coupled work and parallelize independent units within capacity in
[worktrees](#worktree-ownership). Include untracked plan facts.

Only when explicitly requested or repository-required, apply [CE implementation routing](../skills/deliver/references/ce-call-adapter.md#implementation-engine).
For one PR, assign one delivery worker to verify
the combined change and own publication. Resume [Deliver](../skills/deliver/SKILL.md#before-every-push)
at review and publication without routing implementation again. Honor local-only and other stops. For one PR, commit
prerequisites to the integration branch before dependent units branch.
For multiple PRs, land prerequisite changes first.

## Recommend a relaunch

Any lead can assess its own fit and apply prescribed routes. In Antigravity, keep Gemini 4
Neon High for a routine rebase through authorized delivery. Keep matched leads. Stop on unknown settings or conflicts.
For Recommend, adaptive work or material mismatch use [lead checks and copyable prompt](lead-relaunch.md).

## Model and effort

Use Astra 6.3 (`gpt-6.3-astra`) **high** for complex coordination and
decomposition. For sustained coordination check [Persistent](persistent.md#select-the-execution-owner).
Apply user and harness restrictions at every depth.

Before every dispatch, follow-up, resume and phase change, even with the
same worker, reassess model and effort. Recheck eligibility and authority
against the original request and current restrictions. Apply both to retries,
repairs, wrappers and helpers. For an unchanged continuation reuse verified
evidence while valid. Recheck changed inputs, failures and expired readings.
Use [safe handoffs](provider-handoffs.md#changing-settings)
when inherited values differ. Brief-only workers cannot publish.
Before assigning a fresh worker check checkpoint, running jobs and publisher authority.

Default to Astra 6.3 for discretionary model selection, brainstorming,
planning, design, acceptance and review. Only an
explicit model named by the original user for a specific assignment
[overrides](worker-inputs.md#host-projection) that default for that pass.
Preserve independence, effort, access and separate gates.

Running `route.mjs` and following its decision are routine coordination.
Report the blocker for that unit and continue independent work.
Use **medium** for routine independent review, **high** for decisions,
architecture, substantial plans and complex or adversarial reviews.
Pin **xhigh** only on explicit request or a documented gap High cannot resolve.
Reserve **max** for exceptional difficulty.
Named Fable 5.2 reviews use Medium/High defaults.
Apply [review policy](whole-candidate-review.md) and verify settings even
for nested CE workers. Never substitute a model or lower effort under quota pressure.

When the model is open, honor explicit choices, native inheritance and
any explicitly selected CE engine. Run the [worker router](provider-task-routing.md#bounded-workers). Prescribed integration, access checks and mechanical
publication can use Low.
Use [native v2](native-selection.md) effort rules when enabled.
Otherwise set the lowest sufficient effort explicitly. Escalate reasoning gaps exposed by checks.
Justify High and above against the [next lower effort](quota-aware-execution.md#check-progress).

| Effort | Fit |
| --- | --- |
| **Low** | Mechanical edits, lookups and simple checks |
| **Medium** | Routine implementation with strong checks, documentation and debugging |
| **High** | Complex implementation, difficult debugging or consequential changes |
| **Ultra** | Automatic parallel delegation before the coordinator splits complex work |
| **Persistent** | Sustained work with repeatable feedback, one owner, acceptance checks and a stop condition |

For v1 use [verified routes](provider-task-routing.md#reuse-verified-routes)
for both the model and the launch tool. If a required model or effort is unavailable or unverified, stop and report before dispatch.
For unsupported optional modes keep the selected engine and use supported
ordinary effort with explicit checkpoints. Preserve the endpoint. Never bypass a required CE engine with a direct CLI launch.

## Worker briefs and evidence

Brief the authorized endpoint, assigned stage, current goal, owned paths, constraints, checks and stops. Narrow steps preserve eligible ownership.
Name tasks at dispatch. Leave child [titles](task-titles.md) alone. Apply [readiness](../skills/orchestrate/references/readiness.md) and [Persistent preflight](persistent.md) as needed. Workers never re-enter Orchestrate or redispatch.

Reuse confirmed tool identities, facts and verified evidence on unchanged inputs. Ask the owner to close gaps. Rerun only for changed inputs, missing or contradictory evidence or mandated independent checks. Send changes once. Resume eligible owners, otherwise hand off after [verified release](provider-handoffs.md#checkpoint-evidence). Keep stable instructions first and check [cache evidence](quota-aware-execution.md#manage-context). For every handoff (native and same-host), supply missing rules and only the context needed, never credentials. Caller authority and endpoint are upper bounds. Workers report changes, failures and completion as filtered decisions, failing assertions and private log paths. [Batch reports](worker-surfaces.md#tool-behavior).

Verify [publication authority](publication-authority.md) independently. Only the coordinator sequences dependencies. Workers may change tactics within owned paths and permissions but cannot issue holds or approvals to one another.

For motion, interaction or sound inspect a short authorized recording if tooling supports it and routing permits the data, otherwise only
permitted screenshots, frames or transcripts, or report the
gap without sharing data. Preserve required tests and measurements.

## Worktree ownership

Give each writing lane a separate Git worktree and branch before edits,
even for disjoint files. A shared checkout is fine for read-only work.
Specify owned and forbidden paths. Assign one integration worker.
Verify path, branch and base commit. Keep worktrees and evidence outside temporary
directories. Block writes without isolation. Claim the lane atomically before dispatch.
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

Yield only with guaranteed resumption on child events, never in-turn
notifications ([native follow-up](worker-surfaces.md#tool-behavior)). Otherwise wait with long timeouts, re-arming
until complete. Poll only for concrete recovery
or when the carrier lacks events and waits, with a deadline and backoff.

## User-visible tasks

Before creating or forking a task, verify destination, data and retained
history under the [visible task checks](worker-surfaces.md#user-visible-tasks).
