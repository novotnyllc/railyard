---
name: setup
description: "Assigned Railyard host setup, dependencies, hook checks and fleet enrollment. Start new requests through Orchestrate."
---

# Railyard Setup

Inventory first. Propose only missing items. Route breakage to
`railyard:doctor`. A local installation needs no fleet configuration.

## 1. Inventory (read-only)

- Plugins per harness (`claude plugin list`, `codex plugin list --json`):
  versions of `railyard`, `roundhouse`, `agent-utilities`, and
  `compound-engineering` as selected; marketplaces `novotnyllc/marketplace`
  and `EveryInc/compound-engineering-plugin` when relevant.
- Fleet config (fleet setup only): `ROUNDHOUSE_CONFIG`, else
  `${XDG_CONFIG_HOME:-$HOME/.config}/roundhouse/config.json`; use that one
  resolved path throughout.
- Tooling: `gh` auth, `gh-stack` and its agent skills, `tmux`, `jq`, `node`;
  optionally `chezmoi` and `op`.
- Credentials installed plugins need, by presence only (`gh auth status`,
  `op` sign-in, keys named in installed skills' docs), with where to set a
  missing one (dotfiles environment or 1Password). Never read or print a
  value, or ask the user to paste a secret.

Summarize present/missing in one table before proposing anything.

## 2. Install selected dependencies

Railyard itself needs only Node. Use the harness's plugin manager per its
current help, preserve disabled plugins and hooks, leave cache files
unmodified, and verify installed-and-enabled state rather than cache
presence.

- **Compound Engineering:** check that selected delivery workflows use
  version 3.38.2 or newer, then confirm the selected skills are exposed
  (`compound-engineering:ce-commit-push-pr`; `ce-babysit-pr` as review and CI
  owner) and report any missing one with its fix.
- **Roundhouse and craft skills:** only for authorized fleet/account work or
  their domain; presence alone enrolls, syncs, or routes nothing.
- **Other tools** (`gh-stack`, Xcode/Tart, 1Password, tmux, fleet YAML
  tooling): only for the selected operation.

The setup request authorizes only the work it names; installing Railyard is
not consent to install anything else. With the concrete operation prepared,
ask only for missing scope or new authority.

After a Codex update, verify the installed version and startup hook command and
hash. Verify that the hook supplies the routing and publishing guidance. Keep the hook
disabled if the user has not authorized enabling it.

## 3. Optional enrollment

For authorized fleet setup only, follow [fleet setup and sync](references/fleet.md).
Leave declined options and existing settings intact.

- Signing (`certify-ssh-node`) and privilege-broker enrollment each need
  their own consent naming the exact host, even inside a larger flow.
- Keep secrets out of config, and leave Compound Engineering unmodified.
- Other machines change only through the consented `roundhouse:fleet-hosts`
  flow, which owns adding, enrolling, and removing hosts.

## 4. Readiness report

End with one table for the selected scope: each prerequisite, host, and
config item, its state (installed / enrolled / configured / skipped by choice
/ missing), and the exact next command for anything deferred. When all
required items are green, report the host delivery-ready. Name
[Orchestrate](../orchestrate/SKILL.md) for explicit Railyard requests,
coordinated, long or complex tasks and authorized repository delivery.
Keep routine questions and short standalone tasks in chat.
