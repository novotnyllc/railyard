---
name: handoff
description: "Move live work to another thread or resume it there. Use only when the user explicitly asks to hand off this thread, save a handoff snapshot or resume from a handoff. Not for routine continuation, compaction or replacing a worker inside the current thread."
---

# Handoff

Codex `$railyard:handoff create` · Claude Code `/railyard:handoff create`.
Elsewhere explicitly invoke the discovered Handoff skill or supply this file
from the installed plugin.

A handoff is a short private Markdown file that points at live state. The
repository, PRs, threads and checkpoints remain the source of truth. This
skill needs no other plugin.

## Commands

- `create [focus]`, also the bare invocation. Settle the work, release
  ownership and write a handoff another thread can take over. Follow
  [create](references/create.md).
- `snapshot [focus]`. Write a backup while this thread keeps working. Stop
  nothing, release nothing and set `transfer_state` to `snapshot-only`.
  Follow [the snapshot rules](references/create.md#snapshot).
- `resume [slug | path | keywords]`. Check live state, claim the handoff and
  continue. Follow [resume](references/resume.md).

A focus narrows the summary and next steps. It never hides live workers,
holds or unsettled effects.

## Profiles

Set `role` to what this thread mainly does. Add the body sections for every
profile that applies, since one thread can manage, coordinate and ship. If
this thread holds an initiative claim, record and transfer it whatever the
role. That covers a local checkpoint or an external tracker.

| Role | Adds to the core |
| --- | --- |
| `manage` | Initiative checkpoint, decisions, roadmap pointer and T3 parent |
| `orchestrate` | Units, workers, worktrees, integration owner and remaining budget |
| `deliver` | PRs, reviewed head, holds, watch, repair budget and delivery tail |
| `direct` | Nothing further |

A worker executing an assigned stage returns its result to its coordinator.
It hands off only its own thread and only when the user asks there.

## Rules

- A handoff transfers existing scope. It grants no new authority, approval
  or destination. Label what the user said separately from what you inferred.
- Keep one owner. After releasing, make no further changes from this thread
  unless the user resumes the work here.
- Leave out credentials, tokens, secret values, hidden reasoning and
  unrelated history. Name where a secret is kept, never its value.
- Preserve uncommitted work. Record a worktree instead of cleaning it.
- Honor `railyard.off`. The helper refuses to run there.
- Creating a handoff never starts a new thread by itself. See
  [one-step launch](references/create.md#new-thread-or-machine).

## Helper

The [helper](scripts/handoff.mjs) needs Node 24 on a POSIX system. Run it
from the project.

```sh
handoff="$plugin/skills/handoff/scripts/handoff.mjs"
node "$handoff" create imports < "$private_body"
node "$handoff" list
node "$handoff" read imports
node "$handoff" claim imports lead-2 --harness codex --thread "$thread_id"
# Only for a verified dead owner
node "$handoff" recover imports lead-3 --expect-generation "$dead_claim_generation"
```

Files go in `railyard/handoffs/` inside the Git common directory, shared by
linked worktrees. Outside Git they go in a private directory under
`~/.railyard/handoffs/`. Pass `--dir` on every call for another agreed
private directory. Never switch stores to get around an error.

## Finish

After `create` or `snapshot` report what stopped, what is still running and
what needs attention. End with exactly one copyable command for the active
harness, using the returned slug, or the absolute path when the next thread
starts elsewhere.

```text
/railyard:handoff resume <ref>
```

In Codex write `$railyard:handoff resume <ref>` instead.
