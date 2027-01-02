# Local plugin checks

- Marketplace registration. Claude declares marketplaces with
  `jq -r '.extraKnownMarketplaces // {} | keys[]'
  "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json"`; compare with
  `claude plugin marketplace list --json` (`.[].name`). Codex declares them as
  table headers, read as bare names with `grep -oE '^\[marketplaces\.[^]]+\]'
  "${CODEX_HOME:-$HOME/.codex}/config.toml" | sed -E 's/^\[marketplaces\.//; s/\]$//'`; compare with
  `codex plugin marketplace list --json` (`.marketplaces[].name`). A missing
  declared name fails. Use `railyard:setup` with
  `claude plugin marketplace add <source>` or
  `codex plugin marketplace add <source>`. Compare each harness separately.
- Plugin versions, for `railyard`, `roundhouse`, `agent-utilities`, and
  Compound Engineering when selected:
  - Installed: `claude plugin list --json` (`.[] | {id, version}`, with
    `id` as `name@marketplace`), `codex plugin list --json`
    (`.installed[] | {pluginId, enabled, version}`), and `agy plugin list --json`
    for Antigravity installs. Check all installed harnesses together for
    version and enablement parity.
  - Catalog: each marketplace clone. Claude:
    `<installLocation>/.claude-plugin/marketplace.json`, from the Claude
    marketplace list. Codex: `<root>/.agents/plugins/plugin-versions.json`,
    from `.marketplaces[].root`. Where an entry's `version` is null or the
    file is absent, read the plugin manifest at its source path in the clone.
  - Warn on version mismatch, stale install or stale catalog. Claude fix:
    `claude plugin marketplace update <marketplace>`, then
    `claude plugin update <name>@<marketplace>`. Codex fix:
    `codex plugin marketplace upgrade <marketplace>`. Recheck before using
    `codex plugin add <name>@<marketplace>` for a remaining gap. Deliberate pins and staged
    upgrades are not faults.
- Compound Engineering is optional. Check only requested or required stages, including
  `ce-babysit-pr` for a CE watch. Absence is healthy for native delivery.
- In Codex, verify trust for each enabled Railyard hook. Check that
  `SessionStart` supplies startup guidance and `UserPromptSubmit` reminds
  ordinary top-level T3 agents to check for completion, excluding captains
  and assigned workers. For managed Codex and Claude
  calls check both `PreToolUse` and `PostToolUse`. Ordinary calls stay silent.
  Antigravity imports startup and tool hooks but skips the prompt reminder.

- For worker routing check the current installation's Orchestrate scripts
  on Node 24. Follow the [host protocol](../../../references/provider-task-routing.md#host-protocol)
  to continue after an upgrade. Report missing components only if still unresolved.

## Ponytail

For each selected harness verify the marketplace and plugin source against
[`DietrichGebert/ponytail`](https://github.com/DietrichGebert/ponytail),
then check installed version, enabled state and skill. Stop on a source mismatch.
For authorized setup or repair run only missing steps. Use the selected
scope (the Claude example uses the user scope). Preserve deliberate
pins, disabled hooks, opt-outs and personal defaults.

| Harness | Missing marketplace | Missing plugin |
| --- | --- | --- |
| Codex | `codex plugin marketplace add DietrichGebert/ponytail` | `codex plugin add ponytail@ponytail` |
| Claude Code | `claude plugin marketplace add DietrichGebert/ponytail` | `claude plugin install ponytail@ponytail --scope user` |
| Antigravity | None | `agy plugin install https://github.com/DietrichGebert/ponytail` |

Check Node on the hook PATH. In Codex and Claude check `SessionStart`,
`SubagentStart` and `UserPromptSubmit`. In Codex inspect `/hooks` after
updates, even for an unchanged version. Replacing a Git checkout can
invalidate approval. Review changes through native controls with authority.
Never bypass trust or reinstall a healthy plugin.

Verify actual Ponytail instructions in a fresh session and its next real
worker. A skill listing alone proves discovery. Mark unobserved activation
unknown. A stale parent may still miss hooks after repair. Preserve its work
and pass the [task guidance](../../../references/smallest-system.md) through
the existing brief. On Antigravity check `agy plugin list` and use the installed
Ponytail skill directly.

Railyard 0.49.3 and later install a `SessionStart` hook on Antigravity.
Earlier versions converted no hooks and need a reinstall. Verify that a fresh
session received "Railyard routing and publishing" (in T3, "Railyard
(except T3-designated captains)") or the `railyard.off`
notice. Otherwise mark activation unknown.
