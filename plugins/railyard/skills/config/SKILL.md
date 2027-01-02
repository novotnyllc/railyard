---
name: config
description: "Assigned Railyard repo on/off, team, pre-push review and PR merge settings. Start new requests through Orchestrate."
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

[Personal recommendations](../../references/recommendations.md) are
independent of project settings. Refresh them explicitly through Manage.

## Project team

For explicit [Manage team requests](../manage/references/team.md), run
`node "$SKILL_DIR/scripts/config.mjs" team show` in the verified checkout.
It returns `team` and `revision` (`absent` before first creation). Stop if off.
No setting is needed for ordinary use.

On an explicit project save, pass the inspected revision, a sparse edit
and current catalog as JSON on stdin to `team update`. For example,

```json
{"revision":"absent","patch":{"template":"product","roles":{"engineer.archive":{"model":"opus","effort":"medium","backup":{"model":"astra","effort":"high"}}}},"models":[{"model":"anthropic/claude-opus-5-6","provider":"anthropic","levels":["medium"]},{"model":"gpt-6.3-astra","provider":"openai","levels":["high"]}]}
```

For native teams inside T3 use the target harness catalog in preview and
update. Follow the [small team recipe](../manage/references/team.md#small-team-setup).
Only for [app-owned T3 workers](../../references/t3.md) pass the live
capabilities object as `models`. Preview a separate lead picker with
`leadModels`. Save only explicit preferences, never launch settings.
For [Captain teams](../manage/references/captain-teams.md) the assigned thread
uses the captain's catalog and returns the refreshed preview.

Use `null` to remove a role, mode or template override. Within a role
`"backup":null` means no backup. Use `"backup":"inherit"` to reset it.
For a full requested reset send only `{"revision":"…"}` to `team reset`.
Updates share one local `railyard.team` in the common Git config. They
exclude included configs and preserve unrelated entries. On conflict
read again, reconcile with the returned state and reapply only outstanding
authorized edits. Never remove a competing lock. Preview the effective team
and report changes. No Git checkout means no project save.
