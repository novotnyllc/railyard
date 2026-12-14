# Agent completion and waiting

After dispatch, continue independent coordination only. Do not duplicate
worker assignments. Have workers and descendants report completion, blockers
or dependencies. Children do not poll for work, and parents do not request
repeated status.

## Codex plan execution

`$railyard:orchestrate <plan-path>` requests execution. Resolve “this plan”
from the conversation. If the intended plan is unclear, ask which one.
Read the current plan and respect explicit limits and prerequisites.

Keep the current chat as the user's coordinator. Assign research,
implementation, integration, and verification to workers, including when
the plan has a single unit. Apply [model and effort](#model-and-effort) per
assignment.

Map dependencies, shared contracts, and runtime resources before dispatch.
Group small related units. Run independent work together when the time
saved outweighs setup and integration costs. Size the group to ready units
and available capacity. Keep tightly coupled work together. Give each concurrent writer a
[worktree and branch](#worktree-ownership) and verify the base commit
before edits. Pass relevant plan details directly if the file is untracked.

Use [CE's implementation routing](../skills/deliver/references/ce-call-adapter.md#implementation-engine)
for CE Work. Split each assignment once and collect bounded handoffs. For
one PR, assign one delivery worker to verify the combined change and own
publication. Have that worker resume [Deliver](../skills/deliver/SKILL.md#before-every-push)
at review and publication without routing implementation again. Sequence
multiple PRs by dependency. Respect local-only and other stops.

## Model and effort

Default to Astra 6.3 (`gpt-6.3-astra`) **high** for coordination and
decomposition. Apply user and harness restrictions, including Astra-only
rules, at every depth. Select effort explicitly for every dispatch.
Confirm inherited values match before dispatch. For max, explain
why high or xhigh cannot solve the problem.

With any coordinator, require Astra 6.3 for model selection, brainstorming,
planning, design decisions and every review, including adversarial passes.
Use **high** for bounded decisions and independent review, **xhigh** for
architecture, substantial plans and complex or adversarial reviews,
**max** for exceptional difficulty. Apply the
[review policy](whole-candidate-review.md) to independent reviews.
Verify required settings even for nested CE workers.
Never fall back to Sol, another model or lower effort under quota pressure.

When the model is open, respect explicit choices, native inheritance and
CE's engine selection. Default to Astra for routine implementation.
[Balance independent work](provider-task-routing.md#bounded-workers)
across eligible native workers. Assign integration and acceptance decisions
to Astra 6.3 **high**. Choose the lowest sufficient effort per assignment.
Raise it for reasoning gaps exposed by checks. Keep the same effort on a
transient failure.

| Effort | Good fit |
| --- | --- |
| **Low** | Mechanical edits and simple checks |
| **Medium** | Routine implementation, documentation and debugging |
| **High** | Complex implementation, difficult debugging or consequential changes |
| **Ultra** | Automatic parallel delegation before the coordinator splits complex work |
| **Persistent** | Long optimization with measurable, repeatable feedback. Give one owner acceptance checks and a stop condition |

Check quota before expensive runs or extensions. Persistent grants no extra
authority or guaranteed resumption. Verify attempts. Stop at success, limits or blockers. Report gaps.

Use [existing evidence](provider-task-routing.md#reuse-verified-routes)
for both the model and the launch tool at the destination. If a required
model or effort is unavailable or unverified, stop and report the blocker
before dispatch. For optional modes, keep the selected engine and use
supported ordinary effort with explicit checkpoints. Preserve the endpoint.
Do not bypass CE with a direct CLI launch.

## Worker briefs and evidence

Mark each brief as an assigned worker stage. Apply the
[Persistent prompt preflight](persistent.md) when relevant. Specify the outcome, observable
checks, dependencies, owned paths, permissions, publication authority and stop
condition. Require workers and helpers to return evidence and never re-enter
Orchestrate or redispatch the same assignment.

For every handoff, including native and same-host workers, forward only the
context needed, never credentials. The caller's authority and
endpoint are upper bounds. Verify [publication authority](publication-authority.md)
independently. Only the coordinator sequences dependencies.
Workers cannot issue holds or approvals to one another.

Workers may change tactics within owned paths and permissions. Preserve
project conventions and approvals. Continue independent assigned work around
blockers and report dependencies.

For motion, interaction or sound, inspect a short authorized recording when
the active tool supports it and the route permits the data. Use only
permitted screenshots, frames or transcripts as fallbacks. If none qualify,
report the gap without sharing the data. State what remains unverified.
Keep the required tests and measurements for pass/fail decisions.

## Worktree ownership

When writers work concurrently in one repository, assign each writer a
separate Git worktree and branch before edits, even for disjoint files.
A shared checkout is fine for read-only work. Name each writer's owned
paths and the paths it must not touch. Assign one integration worker to
combine verified results before publishing the change.

Place worktrees and durable evidence on a persistent path outside `/tmp`,
which a reboot can clear, such as a sibling `<repo>-worktrees/<branch>`
directory.

Reuse a suitable harness-managed worktree when a writer already has one. For
setup, follow `compound-engineering:ce-worktree` when available. It prefers the
harness tool and falls back to Git when necessary. Verify the path, branch,
and intended base before edits, including when the harness creates the tree
on dispatch. If isolation is unavailable, serialize the writes.

After the writer stops, remove a worktree created by this task only when its
output is verified as integrated and the tree is clean of changes and untracked
files, including ignored files. Use normal removal or the harness's cleanup
operation without force. Preserve user-owned, active, unmerged, dirty, and
untracked work. Report the path and reason for each task-created worktree left
behind. Task archival and process cleanup require separate authorization.

## When the coordinator has nothing else to do

1. End or yield the turn only when the harness guarantees resumption on the
   child's event. A notification delivered during an active turn does not
   prove it can wake an ended one.
2. Otherwise use a blocking event wait with a substantial timeout. Handle
   delivered events and re-arm while owned work remains. A timeout is neither
   completion nor failure, and never a reason to dispatch a duplicate.
3. Poll only when the carrier has no event or wait surface, or a concrete
   recovery question needs a status check. Set a deadline and back off on
   unchanged state.

Before ending a turn with work outstanding, establish the resume path and keep
ownership. Verify returned artifacts before accepting completion.

## Tool behavior

| Surface | Coordination |
| --- | --- |
| Codex native subagents | Consume pushed messages and final results. When blocked, use `wait_agent` if exposed; it wakes on mailbox activity. Do not loop over `list_agents`, log files, or status requests. |
| Codex user-visible tasks | Use `wait_threads` with the returned task ID, host ID, and latest cursor as `afterCursor`. Batch independent targets within the tool's limit. Use a nonzero timeout; `timeoutMs: 0` is a one-off snapshot. |
| Claude Code subagents | A top-level session can background children and use native completion notifications. A subagent that coordinates its own children launches them as foreground (blocking) `Agent` calls issued together: a nested background child's completion notice goes to the top-level session, not to it. Use `Monitor` or another wait capability only when it is exposed and documents the needed wake-up behavior. |
| Antigravity Swarm board | Use `swarm_wait(since=<last_seen_seq>)` rather than polling the board. For waits that will not post to the board, such as CI, pair it with `schedule(..., TimerCondition="never")` at a relaxed interval. See the [Swarm adapter](../skills/orchestrate/references/antigravity-swarm.md). |
| Remote or provider workers | Prefer the carrier's completion stream, callback, or native wait; fall back to bounded result/log inspection with backoff. |

A `wait_threads` cursor suppresses already-delivered results; keep it across
waits. Commentary does not wake `wait_threads`, so a time-sensitive blocker
needs a direct message to its owner. Use `read_thread` only for missing context
or a concrete problem.

For native Codex children, `send_message` delivers coordination but does not
start an idle agent; use `followup_task` to resume one. Other harnesses use
their documented resume or message operation. The active tool schema wins over
these examples.

Keep one completion owner: the orchestrator handles child dependencies, and
CE's existing watcher owns PR review and CI. Do not create another watcher,
timer, automation, or user-visible task to stand in for a missing completion
mechanism without user authorization.

## User-visible tasks

A coordinator may create a user-visible task or thread, such as a Codex
`create_thread` or `fork_thread` task, an Antigravity conversation, or a
Claude Code session, when it serves the authorized work or an initiative
the user raised. Examples are spinning off an unrelated initiative the user
raises mid-wave, which is its own authorization, or a carrier that needs its
own task. Side issues a worker discovers go in its report, not a new task. A
visible task is never a way to get a different model. No separate request is
needed, within these limits:

- **Destination boundary.** Everything the task carries counts: title, brief,
  attachments, and inherited history. Unless the owner's instructions say
  otherwise, the default policy permits a new, non-forked task at a
  destination with the current session's provider, tenant, account, and
  audience (shared no more widely), receiving only data already present in
  this session, when owner policy also permits that data class for the new
  task. Matching provider, tenant, account, and audience alone is not enough.
  Bind follow-up to the returned task ID and provider metadata; stop
  follow-up when that task or identity metadata is missing or disagrees with
  the approved destination, as in
  [provider task routing](provider-task-routing.md). Every fork, even on the
  same account, copies attachments and inherited history into a separately
  retained task, so it needs the same
  destination and data-class check as any other destination. Any other
  destination, and every fork, needs an owner-controlled policy, such as user
  or repository instructions, that permits its provider, tenant, audience, and
  data class. Block an unknown or unpermitted destination.
- **Carrier rules.** A carrier's own task-creation and archive rules also
  apply. While Roundhouse's Codex Desktop remote-control carrier archives the
  tasks it completes, do not select it to create a task here, including
  through a provider-task bridge; use it only when the user asks for that
  carrier's operation.
- **Verified capability.** Discover the creation, messaging, and wait
  capabilities from the live tool schema. Bind later messages and waits to
  the returned task ID and provider metadata. Do not create a task as a probe
  or trial-spawn one.
- **Secret-free handoff.** Send only the context the task needs, never
  credentials, tokens, or recovery material.
- **One owner per watch.** A new task does not add a second PR or CI watcher
  or replace a missing wait mechanism.
- **Cleanup.** Archiving or deleting user tasks or their worktrees needs
  separate authorization.

Report each created task with its title and native link or ID. Where the
harness cannot create one, hand back a short starter prompt instead.
