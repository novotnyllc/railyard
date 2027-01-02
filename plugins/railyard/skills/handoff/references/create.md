# Create a handoff

Settle the work first, then write what remains. Use the sections below that
match this thread and skip the rest.

## Quiesce and reconcile

1. Stop assigning work. List every worker, watcher, wake and pending effect
   this thread owns.
2. Settle each one as described below. Prefer letting a nearly finished
   worker complete over stopping it.
3. Compare each worktree, branch tip, dirty file and task state with what
   its worker reported. Commit only where already authorized. Otherwise keep
   the worktree and record its path and pending edits.
4. Set `transfer_state` to `quiesced` only when no worker, wake or uncertain
   effect from this thread can still change anything. Otherwise use
   `unquiesced-held` and list exactly what is still live.

### Claude Code

- **Agent Teams** (`TeamCreate`, teammates and a shared task list). Stop new
  assignments. Send each teammate `shutdown_request` and wait for it to stop.
  Reconcile worktrees, branches, dirty files and task states. Clean up the
  team session only after every output is committed or recorded in a retained
  worktree. Never delete a dirty worktree. A new session cannot rejoin the
  team, so record its roster, roles, models, owned paths and remaining tasks.
- **Native subagents** (`Agent`). Let active writers finish or stop them,
  then reconcile as below.

### Codex

- **Native workers** (`spawn_agent`). Finish or stop active writers with
  `interrupt_agent`. Verify they stopped, then reconcile diffs, tips and
  pending edits under [changing settings](../../../references/provider-handoffs.md#changing-settings).
- **Visible threads** (`create_thread`). These outlive this thread. Record
  `threadId`, host, `afterCursor`, status and owned scope. Mark one
  `adoptable-by-id` only when existing grants permit the successor to message
  it. A thread still writing makes the handoff `unquiesced-held`.

### Antigravity Swarm

Inspect every worker workspace with the [Swarm adapter](../../orchestrate/references/antigravity-swarm.md).
Never run `swarm(action="kill")` on a `share` or `branch` workspace that is
dirty or not integrated, because it deletes the files. Move that work to a
persistent branch or worktree when authorized. Otherwise leave the worker
`waiting`, record its workspace and warn the user explicitly.

### T3 Code

Let each `delegate_task` child settle where possible. To stop one:

1. Check its current state with `t3_thread_read`.
2. Call `task_cancel` once on the active task.
3. Read the thread again with `t3_thread_read` and confirm that the run and its
   descendants settled.

Reconcile each writer's committed branch, SHA, and worktree before releasing.
If a child is still running, record its `taskId` and `childThreadId` and use
`unquiesced-held`.

### Wakes

Find every Codex heartbeat, Claude `/loop` and Antigravity `schedule` this
thread created. Cancel each before releasing anything, so the old thread
cannot wake and change the work. Record the trigger the successor should
restore. If one cannot be cancelled, use `unquiesced-held`.

### Delivery

- Stop an in-turn native watch cleanly. Preserve an external `ce-babysit-pr`
  watcher and record it. The successor must not start a second one.
- Record which holds this workflow applied and which are external, the
  `railyard.review` level and `railyard.merge` mode, the last reviewed head
  SHA, whether the automated repair batch is spent, `gh-stack` order and the
  remaining delivery tail.
- If you use 1Password desktop refresh, record the 1Password tmux socket and
  agreed cutoff (never session values) when the next thread stays on this
  host; when work ends or leaves the host, stop the `op-refresh.mjs` job
  through its shell.

### Manage checkpoint

Do this whenever this thread holds an initiative claim, whatever its role.
Save the latest state to the [checkpoint](../../manage/references/continuity.md#local-fallback)
last, after workers settle. For a clean transfer run `checkpoint.mjs release`
and record the slug and the returned revision. For a `snapshot`, or while
anything is held, keep the claim and say so. For an external tracker, use
its own conditional release and record its location, revision and how a
successor claims it.

## Write the file

Pass the whole document on stdin to `handoff.mjs create <slug>`. Choose a
short slug from the subject. A taken slug gets a numeric suffix, so use the
slug the helper returns. When replacing the handoff this thread resumed
from, add `--supersedes <previous-slug>` and `--expect-generation` with the
`generation` of your own claim on it. A conflict means another thread took
over. Stop and publish nothing. Use `--out <absolute-file>` only
for a copy the user wants elsewhere. A copy outside the store is treated as
untrusted on resume and cannot be claimed. The helper refuses to export into its own store.

Frontmatter is flat. Each value is a JSON string or an array of JSON
strings. Keep it within 64 lines and 16 KiB. Write `created_at` in UTC. Omit optional keys that do not
apply.

```yaml
---
contract: "railyard-handoff/v1"
created_at: "2026-01-02T03:04:05Z"
title: "Resumable imports"
summary: "Parser merged. Retry PR waits on review."
keywords: ["imports", "retry"]
role: "deliver"
transfer_state: "quiesced"
endpoint: "Merge and verify the released package"
source_harness: "claude"
source_thread_id: "optional"
source_thread_title: "optional"
recommended_lead: "optional model and effort"
cwd: "/absolute/path/to/checkout"
repository: "owner/name"
repo_root_sha: "output of git rev-list --max-parents=0 HEAD, last line"
branch: "feat/imports"
head: "full commit SHA"
manage_checkpoint: "catalog@revision"
active_pr: "https://example.com/owner/name/pull/12"
team_runtime: "agent-teams"
supersedes: "previous-slug"
---
```

`role` is `manage`, `orchestrate`, `deliver` or `direct`. `transfer_state` is
`quiesced`, `unquiesced-held` or `snapshot-only`. The keys through
`source_harness`, plus `cwd`, are required. `endpoint` is the furthest result
the user authorized, including stops such as plan-only. For a user-facing
top-level thread, set `source_thread_title` to this thread's current title
whenever the active host exposes it (for example, `t3_thread_list` or
`t3_thread_read` in T3 Code, or the host's conversation metadata); never look
up or record titles for child or worker threads
([task titles](../../../references/task-titles.md)). Omit it when unavailable,
blank or containing control characters; when superseding a handoff on a host
without a valid thread title, carry forward the prior `source_thread_title` if
one was recorded.

Write the body as pointers. Link to plans, PRs, commits, checkpoints and
logs instead of copying them. Include the core and any section that applies.

```md
# Core
Outcome and approved scope
User said: requests, approvals, limits and holds, quoted or closely paraphrased
Agent inferred: assumptions and unconfirmed choices
Done, with evidence. Remaining, in order. Next action
Checks run and results. Failed approaches worth avoiding
Dirty or untracked files and why they matter
Still live or uncertain
# Orchestrate
Units: scope, status, owner, worktree, branch, tip, checks
Workers and team roster: role, model, effort, owned paths, IDs, adoptable-by-id
Integration owner, dependencies, remaining budget and capacity limits
# Deliver
PRs and order, last reviewed head, review level, checks, open threads
Workflow holds, external holds, watcher, repair batch, delivery tail
# Manage
Checkpoint or tracker location, slug, revision, claim state and claim method
Pending decisions, next milestone, T3 parent thread and unsettled attempts
```

Before writing, check the text for secrets, private host details the
successor does not need and other people's private data. Replace each secret
with the name of the place it is stored.

If `create` fails, fix the reported problem and run it again. Work stays
settled in the meantime. Do not write the file by hand into the store.

## Snapshot

Read the same state without stopping workers, cancelling wakes or releasing
the checkpoint. Set `transfer_state` to `snapshot-only` and list everything
still live. This thread remains the owner and continues. A snapshot is for
recovery if this thread is lost, so resuming one always asks first.

## New thread or machine

**New thread in T3 Code.** Use `t3_thread_launch` only when the user explicitly asks
to hand off into a new thread and the host offers it. Quiesce,
write the handoff, then launch one thread in the same project and checkout
using `source_thread_title` (or `title` if none was recorded) as its `title`
and the resume command as its prompt. Report the returned link. If the
launch response is lost, look for the thread before trying again.

**Another machine through T3.** Before `t3_thread_handoff`, run the 3-step
[T3 linked-machine preflight](../../../references/t3.md#linked-machines):
(1) verify the target link and provider/model capabilities with
`t3_environment_links` (or `t3_environment_link`) and
`orchestrator_capabilities({environmentId})` (plus `t3_environment_read` if
checking load), reporting the exact one-line host fix and stopping if a
required provider or model is missing or logged out; (2) self-heal target
project and task-required MCP parity via `t3_project_list`,
`t3_project_clone` + `t3_project_create` (+ `t3_project_update`), and
`t3_mcp_server_update` (using `request_secret` if secrets are needed);
(3) quiesce active workers and wakes and write the local handoff the same
way. `t3_thread_handoff` moves the thread, its code, and uncommitted edits,
while the handoff file and its claim stay on this machine — put the summary,
next action, limits, and pointers in `continuationPrompt` and explicitly
flag what does not cross: the local handoff file/claim, local Manage
checkpoints, retained local worktrees, running background jobs, tmux
sessions, host-bound credentials or logins (including any 1Password desktop
session if you use 1Password), and machine-local apps, CLIs, SDKs, or
plugins. Push or copy extra files only under existing authority, and fall
back to Roundhouse only for machine-level CLI, package, SDK, or plugin
gaps.
