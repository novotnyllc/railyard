---
layout: default
title: Operating
parent: Roundhouse
nav_order: 3
---

# Operate a Roundhouse fleet

Start with a [configured machine](/roundhouse/configuration/) and [private store](/start/fleet-bootstrap/). These commands assume the `roundhouse` launcher is on your `PATH`. An agent can also use the installed plugin’s `scripts/roundhouse`.

## Investigate a held change

Run these read-only commands on the enrolled host. Replace the example item with the one you’re investigating.

```sh
roundhouse fleet-doctor
roundhouse fleet-pending
roundhouse fleet-explain plugins.railyard
```

Doctor checks the local store. Pending lists open alerts across the fleet. Explain shows the layers that determined the local value. Check the winning layer and desired value. For a plugin, check the marketplace version and source commit separately. A digest of the setting alone cannot identify the installed release.

## Review and apply one item

Use the matching command only after reviewing the proposed change. Replace `ITEM` with the full item name and quote a specific reason.

| Decision | Command |
| --- | --- |
| Defer locally | `roundhouse fleet-review ITEM hold "REASON"` |
| Alert the fleet | `roundhouse fleet-hold ITEM "REASON"` |
| Approve the current setting digest | `roundhouse fleet-review ITEM pass "REASON"` |

A changed digest needs another review. Let the next normal run enforce the [canary policy](/roundhouse/security/canary-evidence/). Inspect the result in the [host journal](/roundhouse/store/#receipt-paths).

Use `roundhouse fleet-apply ITEM` only for an explicitly authorized local application after a matching pass. This manual path can bypass the normal canary wait. It does not support operated Windows hosts. The next run publishes local changes.

## Cadence and schedulers

Enrollment leaves scheduling to the operator. To opt in on an approved host, run `roundhouse fleet-schedule install`. Check both jobs with `roundhouse fleet-schedule status`. `roundhouse fleet-schedule uninstall` removes only Roundhouse’s own scheduled jobs. Previously applied changes remain in place.

By default, the fast pass runs about every 20 minutes with up to five minutes of jitter. The full pass runs about every 12 hours with up to 90 minutes of jitter.

Hosts normally use their platform scheduler. A local machine configured with `"scheduler": "external"` relies on an outside scheduler to start fast and full passes. Stop that external routine or supervisor separately and verify that no new runs start.

```plaintext
macOS   launchd user agent
Linux   systemd user timer
WSL     systemd user timer in the WSL environment
Windows Task Scheduler user task
```

A fast pass refreshes marketplaces whose upstream moved and reconciles changes. A full pass refreshes every configured plugin marketplace and adds package maintenance, evidence retention, and health checks.

## Membership and rollback

Choose the command that matches your task. These operations change signed history.

| Task | Command |
| --- | --- |
| [Enroll a new machine](/start/fleet-bootstrap/#add-the-next-machine) | `roundhouse fleet-add HOST` |
| Retire a machine | `roundhouse fleet-remove HOST` |
| Rebuild a lost host | `roundhouse fleet-reconstitute HOST` |
| Revert a desired item | `roundhouse fleet-rollback ITEM` |

[Retire a host](/skills/fleet-hosts/) only after authorized cleanup and access revocation. `fleet-remove` changes the local roster and host files. The next run publishes the retirement and peers enforce it on their next fetch. It leaves the machine, grants and credentials in place.

Rollback changes desired settings through a signed revert and preserves the evidence. It cannot undo previous machine changes on its own. Check the next run and actual machine state. It normally follows review and canary gates. The exceptional `--now` option bypasses the canary only after additional history checks and records an alert. A project rollback stops management of the project without restoring a previous checkout.

For renewal, reparenting and checkpoints, see [store recovery](/roundhouse/store-recovery/).

## Operator bounds

By default, a run removes at most five items or 25% of the current set, whichever is smaller. See [shared policy](/roundhouse/configuration/#configure-shared-policy) and [canary evidence](/roundhouse/security/canary-evidence/) for rollout limits.
