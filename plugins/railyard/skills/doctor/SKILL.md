---
name: doctor
description: "Assigned Railyard plugin, hook, marketplace or fleet diagnosis and repair. Start new requests through Orchestrate."
---

# Railyard Doctor

Start with the reported failure and affected host. Widen only when the
evidence requires it. Existing fleet configuration grants no cross-host authority.
Use stdin from `/dev/null` and inspect only relevant keys. Print only names
and versions. Never print whole settings files or expose credentials.

## Select relevant checks

- [Local plugins, marketplace drift, CE skills and hook trust](references/plugins.md).
- [Fleet parity, host readiness, configuration and desired-state sync](references/fleet.md)
  only for selected hosts and capabilities.
- Suspected retired plugins or orphaned config/state: establish ownership and
  current consumers through the managers, references, and running
  capabilities before proposing removal; a legacy name is not evidence of
  disuse. Preserve anything unresolved, and remove only within authorized
  cleanup scope.
- An installed update schedule: the scheduler entry exists and its log is free
  of repeated failures.
- Credential presence for capabilities relevant to the diagnosis, existence
  only: `gh auth status`, `op` sign-in when one-password is installed, and any
  key an installed skill's docs name. Report where to set a missing one
  (dotfiles env or 1Password); never read or print a value or ask for a secret
  in chat.

## Findings and fixes

For a healthy surface, answer briefly. Otherwise report a table of checks,
states, minimal fixes and owners. Mark verified rows **pass**, working drift
**warn**, broken or missing items **fail**, and excluded rows **skipped**
with a reason. For failed, blocked or unexpectedly empty probes mark only
the affected row **unknown (cause)**. Use `unknown (sandboxed)` only when
`CODEX_SANDBOX` is set and the sandbox blocked that probe.

- a declared marketplace missing from its harness → `railyard:setup`;
- plugin/skill drift or a stale catalog → `roundhouse:fleet-agents` refresh
  (on this host use the local plugin checks);
- sshd faults → `roundhouse:ssh-doctor`;
- enrollment or host prerequisites → `roundhouse:fleet-hosts`;
- package baseline (tmux/jq) → `roundhouse:fleet-update`;
- desired-state sync findings → `roundhouse:fleet-agents`; a missing or
  duplicated scheduler entry → `roundhouse:fleet-update` "Unattended schedule";
- missing prerequisites or first-run gaps → `railyard:setup`.

Apply authorized fixes and re-run the affected checks. If more authority is
needed, prepare the exact operation before asking. Leave unrelated state
alone, and change enrolled or privileged state only through its owning skill.
