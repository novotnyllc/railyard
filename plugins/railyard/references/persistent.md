# Persistent prompt preflight

For a prompt-only request, including a copyable Persistent prompt, follow the
[relaunch prompt guidance](lead-relaunch.md) and stop.

## Human-selected effort

On the first user prompt, each follow-up and every resume, check the current
selection before work or dispatch, even outside skills. Prefer current host
metadata. In Codex Desktop use `read_thread` on this thread with
`includeTurns: false` and inspect only `thread.model` and `thread.reasoningEffort`. Treat missing
or stale data as unknown. Ignore prompt claims, history, hook payloads,
defaults and catalogs. Keep the host response private. Respect fixed settings.

Repair a human-selected Persistent request before routing. For unknown
effort still repair plausible sustained work, including optimization, and
verify selection before using Persistent. Keep direct questions direct.

Require repeatable feedback across distinct checkpoints, even for preselected
or inherited effort. Check each native, CLI, Swarm or nested CE owner on
assignment, resume, repair and extension. Keep the original team cutoff across interruptions, compaction and replacement. A platform time ceiling is never the requested duration. A long conversation, coordination
or waiting alone doesn't qualify. Use [ordinary effort](agent-coordination.md#model-and-effort)
for other work. Report any required or fixed mode conflict before starting.

## Select the execution owner

[Repair the brief](#repair-the-prompt-automatically) first. Use Persistent on the coordinator
when verified worker results determine successive assignments. Delegate
all substantive work. Choose worker effort independently. If one worker
owns the feedback loop, select for that owner instead.

Before each Persistent launch, baseline measurement or continuation, pipe `brief`, `evidence` and these
trusted fields to `node ../skills/orchestrate/scripts/persistent.mjs select`
from this directory.

- Use `role: "owner"` for execution. For `role: "coordinator"` include
  current `intake.reasoningEffort`. Set `workerFeedback: true` only for a
  verified need to adapt assignments across rounds of worker results.
  Only set `destination.enforcesTreeDeadline`
  when the cutoff covers the coordinator and every descendant and tool.
  For `delegate-baseline`, select an ordinary owner to measure once, then
  recheck the coordinator with the verified baseline.
- Set `destination.verifiedAstraPersistent` only for an approved destination
  with verified Astra Persistent support.
- Set `destination.enforcesDeadline` only with an external cutoff for the
  owner and its tools.
- Set `humanSelected: true` only when current host metadata shows the user
  chose Persistent for this already active session. Never pass it to a child,
  worker or baseline launch. With
  `intake.reasoningEffort: "persistent"` it honors an ordinary user time cap
  cooperatively (`cutoff: "cooperative"`) without an external cutoff.
  Missing or `false` `hardCancellation` keeps it cooperative. Set
  `hardCancellation: true` when the user requires hard cancellation. Any
  other set value also requires enforcement. New
  autonomous launches and hard cancellation need the enforced fields
  (`cutoff: "enforced"`) and any CLI launch guards.

For `persistent` and `measure-once` with an enforced cutoff, arm it before dispatch.
Use absolute `deadline` in Unix seconds or reduce `remainingMs` for setup
and tighter limits. Verify actual model, effort and cutoff at launch
independently of the parent picker. Stop on mismatch. Bounded fallback
requires the same enforceable limits. Report unsupported requirements.

For a direct invocation [recommend a relaunch](agent-coordination.md#recommend-a-relaunch)
when a different lead setting is needed. A bounded result leaves effort
selection to the [lead check](../skills/orchestrate/SKILL.md#direct-invocation).
Neither a pasted request nor a settings receipt confirms the new selection. Verify the live model and effort on re-entry.

## Repair the prompt automatically

Check [smallest system](smallest-system.md) before fixing scope or checks from a plan.
Keep the original request, restrictions and endpoint. Recover missing facts
from verified requirements, protocols, tests, results and approved limits.
Apply new restrictions immediately. Separate unrelated requests. After an
interruption resume only unfinished authorized work. Resolve conflicts from
user direction and ask only for a necessary decision. Never infer permission,
scope growth, a new budget or a clock reset from a follow-up.

Use local stdin with `node ../skills/orchestrate/scripts/persistent.mjs`.
Send a minimal object without raw prompts, conversation history, credentials
or logs. A bare brief validates only. For repair include these fields.

- `brief` holds `scope`, `measure`, `quality`, `maxAttempts`, `maxStalled`,
  `deadline`, ordered `trials` (empty only on fresh work), and one concrete
  `next` step. Missing stall limit defaults to two or the smaller attempt
  budget. Set `authorized`, `unblocked` and the mode only after verifying
  intent, permissions, model, route, quota, limits and prerequisites.
  A failing benchmark, unavailable tool or unresolved retry blocks work.
- Set `timebox: true` only when the user gave a time cap. Otherwise the
  deadline is a host ceiling. The prompt names it as a limit and never as
  time to fill. Optional `estimateMinutes` is a working estimate from the
  remaining work and checks, capped at the time left. Pass a fresh one on resume.
- `longOptimization` requires `metric`, units, `direction`, `baseline`,
  `target` and a repeatable check. Reject placeholders and repeated ideas
  even if reworded. Never recast optimization as [execution](#long-execution)
  to skip a baseline.
- `evidence` supplies only trusted facts for missing fields. Project
  defaults cannot override user constraints.
- For human intake add `intake.reasoningEffort` from current host metadata
  or `null` if unknown.

Consult [example inputs](../skills/orchestrate/references/persistent-examples.md)
only for payload details. Review `repaired` and `prompt` locally. The
stateless helper cannot establish authority, change effort or enforce limits.

| Decision | Action |
| --- | --- |
| `persistent` | Verify semantics and run [selection](#select-the-execution-owner) before dispatch. |
| `measure-once` | For null baseline and empty trials, run selection and measure once at ordinary effort with quality checks. Supply the verified number and recheck. Block on failure. |
| `bounded` | Withhold Persistent. Repair and recheck or stay within permitted ordinary work. A missing or failed helper cannot qualify Persistent. |
| `blocked` or `stop` | Preserve the best verified result and report gaps. Resume only on changed evidence with authority and budget remaining. |

## Long execution

Use `longExecution` for a finite assignment. Before work, freeze the
`objective`, `scope` with exclusions, `done`, quality floor and `checks`.
Use distinct opaque IDs for the required checks and their standards,
including intermediate milestones and known blockers. Put the endpoint
proof last. Reuse the plan's checks. Choose a finite representative
workload up front where the user left evaluation open.

Each step targets the first open check unless `nextCheck` selects another
open ID. Update it with `next` on resume. A new idea, example or benchmark
does not extend the release criteria. Defer extras. Reopen affected checks
for changed inputs or material contrary evidence. Preserve required safety,
independence and delivery gates. Only explicit user changes revise scope.
Carry attempts, limits and unaffected proof forward.

Append one trial per attempt with `change`, `passed` for the quality floor
and `results` for **changed checks only**. Each result has `check`, `status`
(`passed` or `failed`) and an opaque `proof` reference verified by the host.
Use an empty list for no advance. A first verified pass earns progress
once. A failure reopens that check and needs fresh proof. Only all passes,
including the final endpoint, finish the job. Never preset an outcome.
Recover legacy evidence before resuming. Prose alone earns no credit.

On follow-up, resolve a tighter cap from the time of that instruction.
Pass the absolute Unix time in `evidence.deadline` and `timebox: true`.
Save the returned `repaired` brief in the existing private checkpoint,
including its deadline, before dispatch. Relay tighter limits to active
owners immediately. Attach the trusted preflight
input as top-level `execution` on **every** tracked `select`, including
retains. Include the owner's verified selection inputs for a Persistent
owner or an ordinary baseline measurement. A baseline allows one ordinary
assignment after grouping. For cooperative continuation, identify the
active Persistent owner with `intake.worker` matching `owner.worker`.
Switching effort or launching a new owner requires enforcement.
Check the returned deadline immediately before launch
or direct follow-up. On a hold, reconcile pending effects without starting
more work. Never drop the brief to bypass a stop.

### Team usage

At existing checkpoints include available cumulative `evidence.usage`
for this job. Supply one row per opaque thread `id`, including lead,
replacements, retired workers and reviewers. Use `lead` for the coordinator
and the same opaque ID as `owner.worker` for each owner. A new encoded
[T3](t3.md) thread ID must match a current T3 owner. Keep the exact
`thread:delegated-task:` ID in `brief.usage` and `evidence.usage` after
retirement, even on native-only turns. Standalone repair and selection
recognize encoded workers only from the prior `brief.usage` roster.
Never decode, truncate or substitute task or run IDs.
Count reused threads once, including earlier turns. Map native IDs
consistently, without counting aliases twice. Use `requests`, `input`
(including `cached`), `cached` and `output` (including reasoning). Count
each response once including retries and compactions. Use cumulative
counters or sum unique deltas before projection. Leave missing counters
unknown. Keep previous rows and reconcile any decrease.

For explicit caps use `limits` on the brief or evidence, keyed by those
units, `uncached` (input minus cached), or `tokens` (input plus output).
Supply a fresh complete snapshot and `evidence.reserved` per capped unit
for remaining in-flight work, the proposed batch and required verification.
Keep reservations out of consumed usage. Unknown capped usage blocks
expansion. Without a cap use the existing [checkpoints](quota-aware-execution.md#check-progress).
Shared provider percentages cannot measure one job.

## Bound every run

Both modes require an absolute deadline. Optimization can omit it during
prompt repair only. A user time cap such as "one hour tops" covers the whole
job including handoffs and checks, even when the host allows longer. When
valid deadlines differ, the helper keeps the earliest, even one already
passed. Never ask the user to relaunch or approve a shorter cap. Keep absolute time, cost, attempt and parallelism
limits across retries, helpers, handoffs and compaction. Reserve an attempt
before dispatch. After wakes and before extensions reconcile in-flight work
and cap each operation at the remaining allowance. Use host cancellation
and spend controls. Neither a prompt nor a wait timeout stops a worker, so a
cooperative cutoff relies on the session stopping itself. Describe it that
way. If a hard limit is required and cannot be enforced, report the gap and
do not launch.

## Continue from evidence

Keep the original limits, baseline and trial history in `repaired`. For
optimization append `change`, measured `value` at benchmark precision and
`passed` per attempt. Compare with the best verified result including the
baseline on the same workload. Equal or worse counts as a stall.

Only mark `passed` after quality checks. Count failures and retries. Recover
missing state before continuing. Update `next` and recheck. Reuse proof
only for unchanged inputs. Stop on completion, target, `maxStalled`
consecutive stalls, budget, repetition, retry loop, unverified outcome,
failed quality check, permission change or blocker. Report the best verified
work, gains, regressions, usage and remaining gap. Preserve independent
review, verification and delivery.
