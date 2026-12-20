---
name: setup
description: "Assigned Railyard host setup, dependencies, hooks and fleet enrollment. Start new requests through Orchestrate."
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

After Codex updates verify installed version, startup hook command, hash
and routing and publishing guidance. Enabling the hook requires authorization.

Report each selected prerequisite, host and setting in one table with state
(installed, enrolled, configured, skipped by choice or missing) and exact
deferred commands. Declare delivery readiness only when all requirements
pass. Point to [Orchestrate](../orchestrate/SKILL.md) for explicit Railyard,
coordinated, long or complex work and authorized repository delivery.
Keep questions and short standalone work direct.
