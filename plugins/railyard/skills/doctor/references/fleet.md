# Fleet checks

Route SSH faults to `roundhouse:ssh-doctor`, enrollment and host prerequisites
to `roundhouse:fleet-hosts`, package baselines (tmux/jq) and missing or
duplicate schedules to `roundhouse:fleet-update` ("Unattended schedule").
Use `roundhouse:fleet-agents` for sync and fleet plugin, skill or catalog drift.

## Requested fleet parity

Use the plugin probe if listed by `roundhouse --help`. Otherwise reuse
the `roundhouse:fleet-agents` inventory drift report.

## Configuration

- Fleet config, when in scope: resolve `ROUNDHOUSE_CONFIG`, else
  `${XDG_CONFIG_HOME:-$HOME/.config}/roundhouse/config.json`, and run
  `validate-config` under the same environment. No config is valid for
  local-only use. Check SSH aliases for affected hosts.

## Affected hosts

Use `roundhouse:fleet-readiness` for the go/no-go (including the WSL interop
lane), `roundhouse:fleet-inventory` for executor staleness, and
`roundhouse:ssh-doctor` or `roundhouse:fleet-hosts` for reachability and
certificate enrollment. If a Windows interop launch fails while SSH is
healthy, check `/proc/sys/fs/binfmt_misc/WSLInterop` on the WSL side to
separate "interop disabled" from "target missing".

## Desired-state sync

Check selected hosts with a `hosts/<name>.yaml` only if sync is in scope.
Skip this check if no store exists.

Run the installed Roundhouse CLI's `fleet-doctor` and `fleet-pending`, and
evaluate them per `roundhouse:fleet-agents` "Desired-state sync". Report each
relevant `fleet-doctor` row by name with its evidence. `fleet-pending` lists
fleet-wide items; filter to the selected scope and do not treat other hosts'
rows as authority to fix them. Add these agent-computed checks, which the CLI
does not report:

- Last successful run within twice the host's cadence, from its journal. A
  Windows interactive-session-only entry that is stale while logged off is
  expected; report it by name as such.
- Exactly one scheduler entry on the host; two is a finding (racing runners).
- Before `fleet-unlock` on a stale run-lock, confirm no runner is live by
  checking the scheduler entry and running processes.
- Co-ownership with any detected second sync engine, and store size within
  budget.
