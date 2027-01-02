---
name: config
description: "Assigned Railyard repo on/off, pre-push review and PR merge settings. Start new requests through Orchestrate."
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
- `merge manual` (default) opens a ready PR, settles required checks and
  automated reviews, resolves valid findings, prevents automatic landing, and
  hands back for merge approval unless merge was explicitly requested.
- `merge auto` merges through the repository's normal process after required
  checks and automated reviews settle and valid findings are resolved, while
  honoring explicit holds, stops, branch protection and required human
  approvals.
- `review reset` and `merge reset` remove the repository's local override so
  the personal global default (or built-in default) applies again.

Local Git settings override `git config --global railyard.review <level>` and
`git config --global railyard.merge <mode>` across worktrees in new sessions.
Separate clones and submodules have their own settings. See
[review scope](../../references/whole-candidate-review.md) and
[merge endpoints](../deliver/SKILL.md#endpoint).

Personal routing overrides live in `~/.config/railyard/routing-override.md`.
[Personal recommendations](../../references/recommendations.md) are
independent of project settings; refresh them explicitly through Manage.
