---
name: config
description: "Assigned Railyard repo on/off and pre-push review settings. Start new requests through Orchestrate."
---

# Railyard Config

Run `node "$SKILL_DIR/scripts/config.mjs"` from the repository or add
`--repo <dir>`. Set `SKILL_DIR` to this directory. With no action it shows
effective settings. Each action prints the result.

- `off` replaces startup guidance with a notice. `on` restores it.
- `review light` (default) requires repository checks and independent review
  of the whole first change, then affected behavior for routine repairs.
- `review full` adds Thermos, an independent [read-only Codex reviewer](../../references/worker-surfaces.md#launch) and evidence accounting.
- `review checks` runs repository checks alone.

Local Git settings override `git config --global railyard.review <level>`
across worktrees in new sessions. Separate clones and submodules have their
own settings. See [review scope](../../references/whole-candidate-review.md).
