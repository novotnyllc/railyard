# Agent completion and waiting

Dispatch a bounded scope, then do independent work without duplicating the
child's assignment. Ask the child to report completion, a blocker, or a
dependency that needs attention, and carry the same rule into any
descendant's brief. Children do not poll the parent for more work, and the
parent does not ask for repeated status.

## Codex plan execution

`$railyard:orchestrate <plan-path>` requests execution. Resolve “this plan”
from the conversation. If the intended plan is unclear, ask which one.
Read the current plan and respect explicit limits and prerequisites.

Keep the current chat as the user's coordinator and sole integration owner.
Use native subagents proactively for independent research, implementation,
and verification. With effort open, prefer Astra High for coordination.
Apply [model and effort](#model-and-effort) per assignment.

Map dependencies, shared contracts, and runtime resources before dispatch.
Group small related units. Run independent work together when the time
saved outweighs setup and integration costs. Size the group to ready units
and available capacity. Keep tightly coupled work together. Give each concurrent writer a
[worktree and branch](#worktree-ownership) and verify the base commit
before edits. Pass relevant plan details directly if the file is untracked.

Use [CE's implementation routing](../skills/deliver/references/ce-call-adapter.md#implementation-engine)
for CE Work. Split each assignment once. For one PR, collect bounded
handoffs and verify the combined change. Each PR has one publisher.
Resume [Deliver](../skills/deliver/SKILL.md#before-every-push) at review
and publication without routing implementation again. Sequence multiple
PRs by dependency. Respect local-only and other early stops before publication.

## Model and effort

When the assignment leaves model choice to you, prefer the latest enabled
Astra (6.3 or newer) for substantive work, including planning, implementation,
UI, debugging, synthesis and integration. Keep the current coordinator.
Honor explicit choices, project settings, native inheritance rules and CE's
engine selection. Use direct tools or a lighter worker such as Sol for mechanical steps.
A specialist or another authorized family can cover a specific need or
limited capacity. Follow the [review policy](whole-candidate-review.md) for
independent review.

Use the configured effort when one applies. When effort is open, choose
from the launch route's supported options:

| Effort | Good fit |
| --- | --- |
| **Medium** | Everyday implementation, documentation and routine debugging |
| **High** | Architecture, complex features or UI, and substantial review |
| **xHigh or Max** | Especially difficult bounded problems |
| **Ultra** | Complex work where automatic parallel delegation helps. Avoid duplicating a split the coordinator already owns |
| **Persistent** | Difficult iteration with repeatable feedback, such as optimizing against a benchmark or verifying a migration. Give one owner acceptance checks and a stop condition |

Check quota before starting or extending expensive runs. Use normal waits for CI,
quota resets and other idle time. Persistent effort grants no extra
authority, background execution or guaranteed resumption. For a Persistent
assignment, compare each attempt with the acceptance check. Stop on success,
an agreed limit or a blocker that prevents further progress. Return the best
verified result and any remaining gap.

Verify that both the model and the launch tool support the chosen effort.
Check the actual native picker, CLI or CE adapter on the destination. Each
route can expose different options for the same model. If a required model
or effort is unavailable, stop and report the blocker before dispatch. If
the effort is a preference, keep the selected engine and use supported
ordinary effort with explicit checkpoints and handoffs. Do not bypass CE
with a direct CLI launch. Preserve the delivery endpoint on every handoff.

## Worker briefs and evidence

Give workers an outcome, observable acceptance checks, dependencies, owned
paths, permissions, publication authority and a stop condition. Let workers
change tactics after a failed approach within owned paths and permissions.
Preserve project conventions and approval boundaries. Continue independent
work around a blocker and report the dependency that needs attention.

For motion, interaction or sound, inspect a short authorized recording when
the active tool supports it and the route permits the data. Use only
permitted screenshots, frames or transcripts as fallbacks. If none qualify,
report the gap without sharing the data. State what remains unverified.
Keep the required tests and measurements for pass/fail decisions.

## Worktree ownership

When writers work concurrently in one repository, assign each writer a
separate Git worktree and branch before edits, even for disjoint files. Count
the coordinator as a writer when it edits. A shared checkout is fine for
read-only work. Name each writer's owned paths and the paths it must not
touch. Keep one integration owner and integrate each verified result before
publishing the combined change.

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
