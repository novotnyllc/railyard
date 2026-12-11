# Antigravity Swarm adapter

Load this adapter when a wave runs on Antigravity's `/swarm` message board.
Wave partitioning, briefs, and the delivery endpoint come from
[orchestrate](../SKILL.md). Queue mechanics live in
[merge queues](../../../references/merge-queues.md), loaded only when the
target repository configures one.

## Modes

- **Coordinator (`/swarm /orchestrate ...`).** The coordinator owns wave
  partitioning, owned and forbidden paths, worktree assignment, dependency
  order, publication, and integration. It does not run a standalone `ce-work`
  over the whole plan. Workers execute their slice and report on the board.
- **Single agent (no `/swarm`).** Use native subagents or direct execution.
  Call board tools only when the user invoked `/swarm` or an active swarm
  requires them.

Plan in a regular thread first. `/swarm /orchestrate` executes an agreed plan
or spec; it is not an open-ended planning surface.

## Coordinator title

Rename the coordinator thread at kickoff where the harness supports it, for
example through the `conversations` skill's update operation on the current
conversation ID. Use the `🐝` badge with the status prefixes in
[task titles](../../../references/task-titles.md): `⏳🐝 <initiative>` while
executing, then `❓🐝`, `⚠️🐝`, `🚀🐝`, or `✅🐝` as the overall state changes.

## Workers

- Give each worker one unit, its owned and forbidden paths, and a persistent
  worktree outside `/tmp`.
- A worker that runs a multi-step unit itself invokes
  `compound-engineering:ce-work mode:return-to-caller <unit statement with
  owned paths and acceptance checks>` in its worktree, never the whole plan
  path. It commits locally and returns branch, head SHA, and verification;
  the coordinator owns the PR unless the brief delegates publication for that
  lane.
- A thin wrapper worker that only launches a CLI follows
  [CLI workers and lanes](cli-workers-and-lanes.md) and spends two or three
  turns per unit. Choose [model and effort](../../../references/agent-coordination.md#model-and-effort)
  on the surface doing the work. A lightweight Swarm wrapper can launch
  a supported Astra `persistent` CLI worker and wait on its result.
- Workers report `@coordinator [done] <summary>` with branch, head SHA, files
  changed, and verification results, or a clearly flagged blocker.

## Waiting

- Use `swarm_wait(since=<last_seen_seq>)` instead of polling `read_board`.
  Pass the highest sequence you actually read, not the board head, so posts
  that arrived while you worked wake you at once.
- Use `mentions_only: true` when waiting on a specific reply and
  `mentions_only: false` when free to act on any board activity.
- When the wait is for something that will not post to the board, such as CI
  or a remote job, pair it with `schedule(..., TimerCondition="never")` at 6–15
  minute intervals matched to the check's length.

## Rate limits and stale model metadata

- After a `429 RESOURCE_EXHAUSTED`, `swarm(action="models")` can still show
  full quota for a model family. Do not switch workers into that family again
  on the strength of the listing; keep wrappers on a healthy model and route
  heavy work through a CLI lane with verified headroom.
- Move an affected waiting worker, or yourself, with
  `swarm(action="model", name=..., model=...)` rather than `kill` plus `add`,
  which loses its history.
- `swarm(action="kill", ...)` deletes `share` and `branch` workspaces,
  including dirty, untracked, and ignored files that a preserved branch
  cannot recover. Before any `kill`, apply the
  [worktree ownership](../../../references/agent-coordination.md#worktree-ownership)
  checks to the worker's workspace: its verified output is integrated and it
  has no uncommitted changes or untracked or ignored files. Killing a worker
  whose workspace is user-owned needs separate authorization. If a check
  fails, leave the worker in place and report its workspace and reason.
- Once those checks pass, retire idle workers with no open PR so board
  broadcasts do not wake them into retry loops.

## Cleanup

Retire finished workers only after the pre-`kill` checks above pass, then
remove task-created worktrees under
[worktree ownership](../../../references/agent-coordination.md#worktree-ownership).
