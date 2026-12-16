---
name: config
description: "Assigned repository settings for Railyard on/off and pre-push review. Start new requests through Orchestrate."
---

# Railyard Config

Run from the repository or pass `--repo <dir>`. Set `SKILL_DIR` to this
skill directory. The script prints effective settings after each change.

| Request | Command |
| --- | --- |
| Show settings | `node "$SKILL_DIR/scripts/config.mjs"` |
| Turn Railyard off here | `node "$SKILL_DIR/scripts/config.mjs" off` |
| Turn it back on | `node "$SKILL_DIR/scripts/config.mjs" on` |
| Pre-push review level | `node "$SKILL_DIR/scripts/config.mjs" review full\|light\|checks` |

Local Git config covers all worktrees. New sessions pick up changes.
Separate clones and submodules use their own settings. Repository values
override `git config --global railyard.review <level>`.

- `off` replaces startup guidance with a notice.
- `light` (default) adds independent review to repository checks. Review
  the whole first change, then affected behavior for routine repairs.
- `full` adds Thermos, a read-only `codex exec` review and evidence accounting.
- `checks` runs repository checks only.

See [review scope and escalation](../../references/whole-candidate-review.md).
