---
name: doctor
description: "Assigned Railyard plugin, specialist, hook, marketplace or fleet repair and diagnosis. Start new requests through Orchestrate."
---

# Railyard Doctor

Start with the reported failure and host. Expand only on evidence and
within authority. Fleet config grants no cross-host access. Redirect stdin
from `/dev/null`. Inspect relevant keys only and print only names, versions and check states.
Check required credentials by presence (`gh auth status`, `op` sign-in for
one-password, documented keys). Direct missing secrets to dotfiles or
1Password. Never read, print or solicit values.

## Choose checks and owners

- Check all installed harnesses together (Codex via `codex plugin list --json`,
  Claude Code via `claude plugin list --json`, and Antigravity via
  `agy plugin list --json`) and report version, enablement, or specialist drift
  cleanly across them.
- For Codex check [compact skill paths and step model switching](references/codex-features.md).
- For missing T3 Code captain guidance across installed harnesses or Codex
  captain mode, [verify the instruction block](../setup/SKILL.md#t3-captain-setup)
  in the captain's directory and check each harness's plugin and repository
  opt-out separately.
- [Local plugins, marketplace, CE and hook trust](references/plugins.md),
  including [Ponytail activation](references/plugins.md#ponytail).
  Route missing marketplaces and first-run prerequisites to `railyard:setup`.
- [Fleet parity, readiness and sync](references/fleet.md) for selected hosts
  and capabilities only.
- For scheduled updates verify the entry and check logs for repeated failures.
- Before proposing retirement check managers, references and active consumers.
  Preserve unresolved items regardless of name. Removal requires cleanup authority.

## Specialists

On a general Codex check or a role issue, run the active plugin's
[agent tool](../../scripts/agents.py) from the intended project on POSIX
with Python 3.11+. Use `python3 "<plugin-root>/scripts/agents.py" check`.
Pass through `--project [PATH]` for a project inventory. Report installed
and available versions separately from project overrides. A targeted
`check --role railyard-engineer` checks the effective file across user
and project layers. Add `--min-version X.Y.Z` only when a known older
release can satisfy that requirement. Exit 1 signals drift or unmet
compatibility. Exit 2 means validation or inspection could not complete.

With Doctor `--fix`, run `sync` in the same scope and recheck. Respect
`--dry-run`. Inspect `sync --dry-run` for recovery and any following update.
Removal skips interrupted roles. For a known original, recover with an
authorized sync and preview removal again. Unresolved configuration
references stop changes before recovery.
Preserve edited, newer and unmanaged files, conflicting declarations,
symlinks and ambiguous recovery files for manual reconciliation. Avoid
following external configuration references. Never replace an intentional
override with a fallback. For an explicitly authorized uninstall, preview
`remove --dry-run` with the requested scope and role, then use `remove`
and confirm absence. Include obsolete roles only within cleanup authority.

Check actual discovery in a fresh session with the intended project trust,
profile and plugin state. Confirm the selector and active role when the
client exposes them. Report file validation separately from activation.
For Claude Code and Antigravity diagnose the native plugin instead.

## Report and repair

Answer briefly when healthy. Otherwise tabulate checks, status, smallest fixes
and owners. Use **pass** for verified, **warn** for working drift, **fail**
for missing or broken items, **skipped** with a reason for exclusions.
Failed, blocked or unexpectedly empty probes make only that row **unknown
(cause)**. Use `unknown (sandboxed)` only if `CODEX_SANDBOX` is set and
the sandbox blocked the probe.

Apply authorized fixes and retest affected checks. Change enrolled or privileged
state only through its owner. Prepare the exact operation before asking for
missing authority. Preserve unrelated state.
