---
name: setup
description: "Assigned Railyard host setup, specialists, dependencies, hooks and fleet enrollment. Start new requests through Orchestrate."
---

# Railyard Setup

Inventory the selected host read-only. Show present and missing items in
one table. Propose only gaps. Route breakage to `railyard:doctor`.

- For Codex check [compact skill paths and step model switching](../doctor/references/codex-features.md).
- Check versions with `claude plugin list` or `codex plugin list --json`
  for Railyard and selected Roundhouse, Agent Utilities and Compound
  Engineering plugins. Check relevant marketplaces
  `novotnyllc/marketplace` and `EveryInc/compound-engineering-plugin`.
- Check Node and [Ponytail](../doctor/references/plugins.md#ponytail) for each selected harness.
  Check other tools for the selected operation
  (`gh`, `gh-stack` and its skills, tmux, jq, chezmoi, op, Xcode/Tart, fleet YAML).
  Check credential presence only (`gh auth status`, `op` sign-in, documented
  keys). Direct missing secrets to dotfiles or 1Password. Never read,
  print or solicit values.
- For authorized fleet setup include [fleet inventory and enrollment](references/fleet.md).
  Local installation needs no fleet config. Plugin presence grants no
  enrollment, sync or routing authority.

## Install and verify

Include upstream Ponytail in authorized Railyard dependency setup. For
individual installs change only named items. Prepare the exact operation before asking for
missing authority. Follow current plugin manager help. Preserve disabled
plugins, hooks, settings and caches. Verify installed and enabled status.

Ordinary delivery needs no CE. Only for requested or required CE stages verify Compound Engineering 3.38.2 or newer and the selected skills. Check `compound-engineering:ce-commit-push-pr` for CE publication and `ce-babysit-pr` for CE settlement. Report missing skills and fixes. Leave CE unmodified.

## T3 captain setup

T3 Code owns captains; Codex is one provider that can run a captain thread.
Only when setting up a T3 Code captain on Codex — where T3 Code can disable
Codex plugins in captain mode — add the [captain instructions](references/t3-captain.md)
once to the effective `AGENTS.md` for the captain's working directory.
Check inherited and local instructions for both the current heading
`## Railyard for T3 Code captains` and the legacy heading
`## Optional Railyard teams for T3 captains`, including files shadowed by
`AGENTS.override.md` at the same level. Skip an identical active current block.
Report legacy, older, customized, duplicate or shadowed blocks and stop before
editing them; on an explicitly authorized upgrade of a pristine legacy block,
replace it in place instead of appending. Never overwrite silently or append a
second copy. If neither block is present, append the text itself, preserving
existing rules. Never create an override.
Honor dry runs. Use `${CODEX_HOME:-$HOME/.codex}` only for requested
user-wide setup. Leave T3's `captain-instructions.md` untouched because
it replaces the host brief.

Verify the cue in a fresh session before claiming readiness. From the same
checkout and Codex home, filter `codex debug prompt-input --disable plugins`
in memory for the block before the first request. Never print or save raw
prompt data. Direct T3 work or captains on non-Codex providers need no
`AGENTS.md` setup.

## Specialists

For full Codex setup or an authorized specialist install, run the active
plugin's [agent tool](../../scripts/agents.py) from the intended project.
Use POSIX and Python 3.11+. Preserve the existing home, provider and
authentication. Default to `${CODEX_HOME:-$HOME/.codex}/agents/`.
For Setup `--project`, append `--project` to each command to target
`./.codex/agents/`. Supply an explicit project path when requested.
Keep any `--role` selection throughout.

```sh
python3 "<plugin-root>/scripts/agents.py" sync --dry-run
python3 "<plugin-root>/scripts/agents.py" sync
python3 "<plugin-root>/scripts/agents.py" check
```

Honor dry runs. Sync installs missing roles and updates only known pristine
older releases. Repeat after plugin upgrades. A project install leaves a
slot empty when it would mask a newer, edited, unmanaged or uncertain
inherited definition. Resolve conflicting aliases before retrying.
See [Doctor](../doctor/SKILL.md#specialists) for conflicts,
removal and verification.

Claude Code and Antigravity use plugin agents. Verify them through the
selected client after plugin installation or update. Skip Codex file
management for other clients.

## Readiness

After Codex updates verify installed version, startup hook command, hash
and routing and publishing guidance. Enabling the hook requires authorization.

Report each selected prerequisite, host and setting in one table with state
(installed, enrolled, configured, skipped by choice or missing) and exact
deferred commands. Declare delivery readiness only when all requirements
pass. Point to [Orchestrate](../orchestrate/SKILL.md) for explicit Railyard,
coordinated, long or complex work and authorized repository delivery.
Keep questions and short standalone work direct.
