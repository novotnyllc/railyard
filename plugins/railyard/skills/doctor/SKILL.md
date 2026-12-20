---
name: doctor
description: "Assigned Railyard plugin, hook, marketplace or fleet repair and diagnosis. Start new requests through Orchestrate."
---

# Railyard Doctor

Start with the reported failure and host. Expand only on evidence and
within authority. Fleet config grants no cross-host access. Redirect stdin
from `/dev/null`. Inspect relevant keys only and print only names, versions and check states.
Check required credentials by presence (`gh auth status`, `op` sign-in for
one-password, documented keys). Direct missing secrets to dotfiles or
1Password. Never read, print or solicit values.

## Choose checks and owners

- For Codex check [compact skill paths and step model switching](references/codex-features.md).
- [Local plugins, marketplace, CE and hook trust](references/plugins.md),
  including [Ponytail activation](references/plugins.md#ponytail).
  Route missing marketplaces and first-run prerequisites to `railyard:setup`.
- [Fleet parity, readiness and sync](references/fleet.md) for selected hosts
  and capabilities only.
- For scheduled updates verify the entry and check logs for repeated failures.
- Before proposing retirement check managers, references and active consumers.
  Preserve unresolved items regardless of name. Removal requires cleanup authority.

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
