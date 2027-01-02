---
name: setup
description: "Assigned Railyard host setup, specialists, dependencies, hooks and fleet enrollment. Start new requests through Orchestrate."
---

# Railyard Setup

Inventory the selected host read-only. Show present and missing items in
one table. Propose only gaps. Route breakage to `railyard:doctor`.

- For Codex check [compact skill paths and step model switching](../doctor/references/codex-features.md).
- Check versions across all installed harnesses — `codex plugin list --json`,
  `claude plugin list`, and `agy plugin list --json` — for Railyard (plus
  selected Roundhouse, Agent Utilities, and Compound Engineering plugins),
  verifying installed/enabled version parity. Check relevant marketplaces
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

T3 Code uses all installed harnesses (Codex, Claude Code, and Antigravity)
across captain and delegated worker threads. Installed Railyard covers Claude
Code and Antigravity automatically; adding the compact
[captain instructions](references/t3-captain.md) once to the effective
`AGENTS.md` for the captain's working directory bridges Codex (where T3 Code
can disable Codex plugins in captain mode) so every installed harness keeps
the same defaults.

One all-harnesses setup request handles everything automatically for the
target project:
- Check all installed harnesses together — Codex (`codex plugin list --json`),
  Claude Code (`claude plugin list`), and Antigravity (`agy plugin list --json`)
  — for installed/enabled Railyard version parity, and sync standalone Codex
  specialists when Codex is installed.
- Check inherited and local instructions for both the current heading
  `## Railyard for T3 Code captains` and the legacy heading
  `## Optional Railyard teams for T3 captains`, including files shadowed by
  `AGENTS.override.md` at the same level.
- Skip an identical active current block.
- Detect any pristine legacy (`0.55.0` `## Optional Railyard teams for T3 captains`)
  or pristine older shipped (`0.56.0`/`0.57.0`/`0.58.0` `## Railyard for T3 Code captains`)
  block and replace it in place automatically instead of appending.
- Report user-customized, duplicate, or shadowed blocks and stop before editing
  them — never overwrite customized blocks silently, append a second copy, or
  create an `AGENTS.override.md`. If neither block is present, append the cue
  preserving existing rules.
- Detect and clean up any obsolete `railyard.team` git config
  (`git config --unset-all railyard.team`) when present.
- Honor dry runs. Use `${CODEX_HOME:-$HOME/.codex}` only for requested
  user-wide setup. Leave T3's `captain-instructions.md` untouched because it
  replaces the host brief.

Verify the cue in a fresh session before claiming readiness: when Codex is
installed, filter `codex debug prompt-input --disable plugins` in memory from
the same checkout and Codex home for the block before the first request. Never
print or save raw prompt data.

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
