# Agent coordination

After dispatch, continue independent coordination only. Answer decisions and blockers without repeating execution.

## Plan execution

All clients apply [smallest system](smallest-system.md).
Honor intent, endpoint and limits.

Keep the current chat as the user's coordinator. Assign research, planning,
implementation, integration, and verification to workers even for a single unit.
Delegate repo `rg`/`sed` source/log reads to workers.
Keep one owner through implementation, integration, checks, repairs,
rechecks, review/CI fixes. Assign independent review at user-requested points, required gates and the configured
[pre-push gate](whole-candidate-review.md). Skip routine interim reviews.
Include affected behavior after repairs.
Map dependencies, shared contracts and runtime resources.
Group coupled work and parallelize independent units within capacity in
[worktrees](#worktree-ownership), keeping shared contracts under few domain owners (not per-file lanes) and specialist review/verification separate. Include untracked plan facts.

Apply [CE](../skills/deliver/references/ce-call-adapter.md#implementation-engine) only when requested or repo-required.
For one PR, assign one delivery worker to verify the combined change and own publication, resuming [Deliver](../skills/deliver/SKILL.md#before-every-push) without routing implementation again. Honor stops. For one PR, commit prerequisites to the integration branch before dependent branches; for multiple PRs, land prerequisite changes first.

## Recommend a relaunch

Any lead can assess its own fit and apply prescribed routes. In Antigravity, keep Gemini 4
Neon High for a routine rebase through authorized delivery. Keep matched leads; stop on unknown settings or conflicts.
Use [lead checks](lead-relaunch.md) for Recommend, adaptive work or mismatch.

## Model and effort

Use Astra 6.3 (`gpt-6.3-astra`) **high** for complex coordination and
decomposition ([Persistent](persistent.md#select-the-execution-owner) for sustained roles).
Apply user and harness restrictions at every depth.

Before every dispatch, follow-up, resume and phase change, even with the
same worker, reassess model and effort. Recheck eligibility and authority
against the original request. Apply both to retries, repairs, wrappers and helpers.
For unchanged continuation reuse verified evidence while valid; recheck changed
inputs, failures and expired readings. Use [handoffs](provider-handoffs.md#changing-settings)
when inherited values differ.
Before a fresh worker check checkpoint, running jobs and publisher authority.

Any authorized lead can choose worker models and effort.
Default to Astra 6.3 for brainstorming,
planning, design, acceptance and review. Only an
explicit model named by the original user for a specific assignment
[overrides](worker-inputs.md#host-projection) that for that pass;
preserve independence, effort, access and gates.

Running `route.mjs`/`select-packet.mjs` (no JS REPL macros) and following its decision are routine coordination;
report the blocker for that unit and continue independent work.
Use **medium** for routine independent review, **high** for decisions,
architecture, substantial plans and complex or adversarial reviews,
**xhigh** only on explicit request or a documented gap High cannot resolve,
**max** for exceptional difficulty.
Named Fable 5.2 reviews use Medium/High defaults.
Apply [review policy](whole-candidate-review.md) and verify nested CE workers. Never substitute a model or lower effort under quota pressure. Use [frontier roles](frontier-model-roles.md#model-roles) when open.

When the model is open, honor explicit choices, native inheritance and
any explicitly selected CE engine via [worker router](provider-task-routing.md#bounded-workers); integration and mechanical
publication can use Low.
For [outputs](native-selection.md#deliverables) set the lowest sufficient effort explicitly. Escalate reasoning gaps exposed by checks.
Justify High and above against the [next lower effort](quota-aware-execution.md#check-progress).

| Effort | Fit |
| --- | --- |
| **Low** | Mechanical edits, lookups, simple checks |
| **Medium** | Routine implementation with strong checks, docs, debug |
| **High** | Complex implementation, hard debugging, consequential work |
| **Ultra** | Automatic parallel delegation before coordinator splitting |
| **Persistent** | Sustained: repeatable feedback, one owner, acceptance checks, stop condition |

Check [launch evidence](provider-task-routing.md#launch-evidence)
for both the model and the launch tool; if a required model or effort is unavailable or unverified, stop before dispatch.
For unsupported modes keep the selected engine with ordinary effort with explicit checkpoints; never bypass CE with direct CLI.

## Worker briefs and evidence

Brief the authorized endpoint, assigned stage, current goal, owned paths, constraints, checks, stops and [Ponytail guidance](smallest-system.md) once per fresh context or changed instruction.
Pass the [verification guidance](smallest-system.md#verification) with relevant prior results. Name the risk each extra check covers. Prefer completion events over repeated status probes.
Name tasks at dispatch; leave child [titles](task-titles.md) alone. Apply [readiness](../skills/orchestrate/references/readiness.md) and [Persistent](persistent.md) as needed. Workers never re-enter Orchestrate or redispatch.

Use hub-and-spoke messaging: workers message only the coordinator (forbid peer `send_message` unless brief-authorized for one checkpoint/unblock payload) and return results in their final message; coordinators batch follow-ups and skip acks. On fan-out, optionally share one revision-specific orientation artifact (entry points, contracts, check or code-graph MCP) within the same scope/data boundary.

Reuse confirmed tool identities, facts and verified evidence on unchanged inputs. Ask the owner to close gaps. Rerun only for changed inputs, missing or contradictory evidence or mandated independent checks. Send changes once. Resume eligible owners, otherwise hand off after [verified release](provider-handoffs.md#checkpoint-evidence) (checking [context/compaction signals](quota-aware-execution.md#compaction)). Keep stable instructions first and check [cache evidence](quota-aware-execution.md#manage-context). For every handoff (native and same-host), supply only the context needed, never credentials. Caller authority and endpoint are upper bounds. Workers report changes, failures and completion as filtered decisions, failing assertions and private log paths. [Batch reports](worker-surfaces.md#tool-behavior).

Only the coordinator sequences dependencies. Workers may change tactics within owned paths and permissions but cannot issue holds or approvals to one another.

For motion, interaction or sound use an authorized recording if tooling supports and routing permits the data, otherwise only
permitted screenshots, frames or transcripts, or report the
gap without sharing data. Preserve required tests and measurements.

## Worktree ownership

Give each writing lane a separate Git worktree and branch before edits,
even for disjoint files; a shared checkout is fine for read-only work.
Set owned/forbidden paths. Assign one integration worker.
Verify path, branch and base commit; avoid temp dirs.
Block writes without isolation. Claim atomically;
transfer only after [verified release](provider-handoffs.md#checkpoint-evidence),
keeping claims through timeout or uncertain effects.

After writers stop, clean task-created worktrees and local and remote branches.
Recheck tips before deletion, verifying integration into the intended base;
for squashes match the merged PR head and confirm the squash on base.
Delete an unintegrated task-only tip only with explicit authorization
and verified obsolescence or supersession. Preserve active, shared, user-owned, protected, dirty,
untracked, ignored or uncertain work. Remove worktrees without force.
Verify cleanup and report retained paths and reasons.
Task archival and process cleanup require separate authorization.

## When the coordinator has nothing else to do

Yield only with guaranteed resumption on child events, never in-turn
notifications ([native follow-up](worker-surfaces.md#tool-behavior)). Otherwise batch `wait_agent` with long yields (30–60s+ within limits) and backoff—never 1–5s `wait`/`write_stdin`/`list_agents` polls. Poll only for recovery or waitless carriers, with deadline and backoff.

## User-visible tasks

Before creation or fork verify destination, data and history per [visible tasks](worker-surfaces.md#user-visible-tasks).
