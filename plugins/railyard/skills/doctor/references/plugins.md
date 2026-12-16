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
    `id` as `name@marketplace`) and `codex plugin list --json`
    (`.installed[] | {name, marketplaceName, version}`).
  - Catalog: each marketplace clone. Claude:
    `<installLocation>/.claude-plugin/marketplace.json`, from the Claude
    marketplace list. Codex: `<root>/.agents/plugins/plugin-versions.json`,
    from `.marketplaces[].root`. Where an entry's `version` is null or the
    file is absent, read the plugin manifest at its source path in the clone.
  - Warn on version mismatch, stale install or stale catalog. Claude fix:
    `claude plugin marketplace update <marketplace>`, then
    `claude plugin update <name>@<marketplace>`. Codex fix:
    `codex plugin marketplace upgrade <marketplace>`, then
    `codex plugin add <name>@<marketplace>`. Deliberate pins and staged
    upgrades are not faults.
- Compound Engineering: the selected skills are exposed, including
  `ce-babysit-pr` when watching a PR.
- Codex hook trust: verify the current hash of Railyard’s startup hook when
  enabled and check that it supplies the expected delivery guidance.

- For worker routing verify the active Orchestrate skill has adjacent
  `scripts/route.mjs`, `scripts/recovery.mjs` and `scripts/quota.mjs`
  on Node 24. If resolution or protocol version 1 fails, resolve that
  skill again once. Report the missing component and reload the matching
  plugin. Never search stale versions or launch an inherited substitute.
