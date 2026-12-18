# Antigravity Swarm adapter

Use board tools only for an invoked or active Swarm. Apply
[merge queues](../../../references/merge-queues.md) only when configured for
the target.

## Modes

Use [the shared plan contract](../../../references/agent-coordination.md#plan-execution)
and [board launch mapping](../../../references/worker-surfaces.md#launch). Without a board,
use native subagents where available. With or without a board, shell out to
other authorized harnesses such as Codex, Claude Code or OpenCode as needed.
Never launch `agy` workers from Antigravity. Report missing routes before work.

## Coordinator title

At kickoff use the harness title tool where available with
[status and bee badge](../../../references/task-titles.md), e.g. `⏳🐝 <initiative>`.

## Workers

- Give each worker one unit, its owned and forbidden paths, and a persistent
  worktree outside `/tmp` when writing. Mark it as an assigned stage.
  Workers execute and report without re-entering Orchestrate or
  redispatching the unit.
- Implement directly by default. Only a worker assigned an explicit or required CE implementation stage invokes
  `compound-engineering:ce-work mode:return-to-caller <unit statement with
  owned paths and acceptance checks>` in its worktree, never the whole plan
  path. Commit locally only when authorized and return the result to the
  designated publisher. A brief alone cannot authorize publication. The
  publisher must verify [publication authority](../../../references/publication-authority.md)
  before any external write. Push-only excludes all PR creation.
- A thin wrapper worker that only launches a CLI follows
  [CLI workers and lanes](cli-workers-and-lanes.md) and spends two or three
  turns per unit. Choose [model and effort](../../../references/agent-coordination.md#model-and-effort)
  separately for the wrapper and its worker. A low-effort wrapper can launch
  a supported Astra `persistent` CLI worker after
  [prompt validation](../../../references/persistent.md) and wait on its result.
- Report `@coordinator [done] <summary>` with the requested evidence or flag
  a blocker. Reviewers return findings only. Planning workers return the
  requested artifact. For code changes, include branch, head SHA, files
  changed, and verification results.

## Waiting

Use `swarm_wait(since=<last_seen_seq>)` with the highest sequence actually
read so intervening posts still wake you. Set `mentions_only: true` for a
specific reply, false for any activity. For external events with no board
notification pair with `schedule(..., TimerCondition="never")` every 6–15
minutes according to check duration.

## Rate limits and stale model metadata

- Preserve required models on retries, including wrappers. If no authorized
  route supports the required model and effort, report the blocker.
- After a `429 RESOURCE_EXHAUSTED`, `swarm(action="models")` can still show
  full quota for a model family. Do not switch workers into that family again
  on the strength of the listing. Use a qualified CLI lane with verified headroom.
- When the model is open, move an affected waiting worker with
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
## Cleanup

After the checks above, retire idle workers with no open PR to prevent
broadcast retry loops. Follow [worktree ownership](../../../references/agent-coordination.md#worktree-ownership)
for task-created worktrees.
