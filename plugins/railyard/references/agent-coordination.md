# Agent completion and waiting

After dispatch, continue independent coordination only. Workers and descendants
report completion, blockers and dependencies. Avoid duplicate assignments,
polling for work or repeated status requests.

## Codex plan execution

`$railyard:orchestrate <plan-path>` requests execution. Resolve the intended
plan from the conversation, asking if unclear. Read it and respect its
limits and prerequisites.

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

For Recommend and direct Orchestrate, check the [live lead settings](persistent.md#human-selected-effort),
user restrictions and [role requirements](#model-and-effort).
Assess what the lead must decide. Repository count and ordered steps alone
do not raise effort. A routine change followed by a prescribed marketplace
repin stays Medium. Resolving conflicting requirements across components
or choosing a migration sequence with rollback tradeoffs warrants High.
A worker needing different effort does not require a lead change. Check
workers [separately](provider-task-routing.md#changing-settings).
Reassess on a follow-up or resume without relaunching for ordinary steering.

- Honor pins and role requirements. A non-Astra lead cannot select models.
  Apply the fixed Astra 6.3 High handoff for that decision when permitted
  and available. Return the original request for reassessment without dispatch.
- Compare both directions. Choose the lowest supported effort preserving
  quality. For complex coordination recommend Astra 6.3 High from Low or
  from unnecessary Max or Persistent. Drop High to Medium for routine
  assignments or Low for mechanical dispatch. Keep a close fit to avoid churn.
- For adaptive work [check Persistent](persistent.md#select-the-execution-owner)
  including verified support and a team cutoff. Use a Persistent lead when
  worker results determine successive assignments. Use a Persistent worker
  when one owner iterates and keep coordination bounded. If unavailable, keep the
  same goal and offer a bounded alternative only where permitted.
- If settings cannot be verified or a required change conflicts with a fixed
  choice, explain what is missing and stop. Avoid relaunch loops.

For Recommend or a suggested relaunch, give the exact model and effort
and one short reason outside **one code block**.
Inside it put the ready-to-run request with the original objective, progress,
checks, limits and endpoint. Preserve brainstorming, investigation,
plan-only or review-only intent. If the goal leaves the stage open,
ask only when the answer changes the proposed work.
For Persistent include the next checkpoint, remaining budget, deadline,
stopping conditions and handoff. No placeholders or invented authority.

For ordinary questions and short standalone tasks, give a direct prompt
unless orchestration was requested. For coordinated, long or complex work
and repository delivery, use `$railyard:orchestrate` in Codex, `/railyard:orchestrate` in Claude Code
and the verified skill command elsewhere. Only for authorized Antigravity
Swarm use `/swarm /orchestrate Execute <plan-path>` with the real path.
If context pressure warrants compaction and the client supports it,
put `/compact` first on its own line. Tell the user to submit it separately
before the request where required. Avoid repeated compaction. Stop after
the recommendation and verify the live choice on the next invocation.

## Model and effort

Use Astra 6.3 (`gpt-6.3-astra`) **high** for complex coordination and
decomposition. For sustained coordination check [Persistent](persistent.md#select-the-execution-owner).
Apply user and harness restrictions at every depth.

Before every dispatch, follow-up, resume and phase change, even with the
same worker, reassess model and effort. Set both explicitly for retries,
repairs, wrappers and helpers too. Use [safe handoffs](provider-task-routing.md#changing-settings)
when inherited values differ. If Codex forks inherit both settings, use
`fork_turns="none"` with explicit model and effort for a different model or
effort where permitted. Brief-only workers cannot publish. Before assigning a fresh worker check the
checkpoint, running jobs and publisher authority.

With any coordinator, require Astra 6.3 for model selection, brainstorming,
planning, design decisions and every review, including adversarial passes.
Use **high** for bounded decisions and independent review, **xhigh** for
architecture, substantial plans and complex or adversarial reviews,
**max** for exceptional difficulty with justification over high or xhigh.
Apply [review policy](whole-candidate-review.md) and verify settings even
for nested CE workers. Never fall back to Sol, another model or lower
effort under quota pressure.

When the model is open, honor explicit choices, native inheritance and
CE's engine selection. Default to Astra for routine implementation within
a coupled assignment. [Balance independent work](provider-task-routing.md#bounded-workers)
across eligible native workers. Assign integration and acceptance decisions
to Astra 6.3 **high**. Use the lowest sufficient effort. Raise it for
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
permissions. Preserve conventions and approvals. Report dependencies and
continue independent work around blockers.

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

## Tool behavior

Use the active schema for the relevant surface. CE's existing watcher owns PR
review and CI. The coordinator owns dependencies. Adding a substitute watcher,
timer, automation or visible task requires user authorization.

| Surface | Coordination |
| --- | --- |
| Codex native | Consume pushed results. Use native waits where available. Resume idle agents with the host’s continuation tool. A message alone cannot wake them. |
| Codex visible | Batch `wait_threads` within tool limits using task ID, host and latest `afterCursor` across waits. Zero timeout is a snapshot. Commentary cannot wake waits, so message blockers directly. Reserve `read_thread` for missing context or recovery. |
| Claude Code | Top-level sessions can background children. Nested coordinators issue concurrent foreground `Agent` calls because background notices go to the top level. Use `Monitor` only with documented wake behavior. |
| Antigravity | Follow [Swarm waiting](../skills/orchestrate/references/antigravity-swarm.md#waiting) on a board. |
| Remote | Prefer streams, callbacks or native waits, then bounded log or result checks with backoff. |

## User-visible tasks

A coordinator can open a task when it serves the authorized work or a
user-raised initiative. Report worker-discovered side issues instead.
A visible task is never a way to get a different model. No separate request
is needed within the following limits.

- Check title, brief, attachments, and inherited history. By default a new
  non-forked task must use the current provider, tenant, account, and audience
  (shared no more widely), existing session data and a data class allowed by
  owner policy. Every fork, even on the same account, copies retained context
  and needs a destination and data-class check. For forks and any different
  destination require owner-controlled policy permitting provider, tenant,
  audience, and data class. Block an unknown or unpermitted destination.
- Follow carrier creation and archive rules. While Roundhouse's Codex Desktop
  remote-control carrier archives the tasks it completes, do not select it
  even via a provider bridge unless the user requests that operation.
- Verify creation, messaging and waits in the live schema. Bind messages
  and waits to the returned task ID and provider metadata. Stop on missing
  or mismatched identity under [provider routing](provider-task-routing.md).
  Do not create a task as a probe or trial-spawn one.
- Send only necessary context, never credentials, tokens, or recovery material.
  A new task does not add a second PR or CI watcher or replace missing waits.
  Archiving or deleting user tasks or their worktrees needs separate authorization.

Report title and native link or ID. If creation is unavailable, return a
short starter prompt.
