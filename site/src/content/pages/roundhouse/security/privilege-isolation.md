---
layout: default
title: Privilege isolation
parent: Roundhouse
nav_order: 9
---

# Privilege isolation

## Check APT maintenance on Linux and WSL

The default privilege lane supports APT actions locally or over SSH. To inspect a [configured host](/roundhouse/configuration/), replace `host-a` with its name.

```sh
roundhouse privilege-lane-status host-a -
```

If the host needs the lane, set `expected_hostname` and `expected_user`. With consent, the owner runs `roundhouse privilege-enroll host-a` in a terminal and completes the one-time sudo prompt there. Keep passwords out of chat. This installs a root-owned helper, a request queue and a specific sudoers grant.

Check the status again for `ready`. If the lane has drifted, review what changed before repeating enrollment. To opt out, set `"privilege_lane": "disabled"` on the machine. The default lane is unsupported on macOS and native Windows.

## Optional privilege broker

The separate certificate or SFTP route requires an explicit `privilege_broker.automation_transport` and its own enrollment. In this mode, `roundhouse-trustd` derives trust state from signed history and the broker limits operations to a fixed catalog.

Only `apt.update-metadata.v1` and `winget.inventory-machine.v1` are enabled by default in the shipped catalog. The full list of recognized actions follows.

```plaintext
apt.autoremove.v1
apt.install-package-version.v1
apt.update-metadata.v1
apt.upgrade-package.v1
macos.apply-system-setting.v1
macos.install-signed-pkg.v1
profile.apply-managed-bundle.v1
profile.inventory-managed-state.v1
winget.install-machine-package.v1
winget.inventory-machine.v1
winget.upgrade-machine-package.v1
```

Each record specifies the action, execution context, enabled state and constraints. A catalog entry alone cannot grant a machine permission to run an action.

## Enroll the platform boundary

On POSIX hosts, the owner-operated `enroll-privilege-posix` ceremony installs the fixed broker, policy, constraints, dispatcher, and root-owned trust paths after preview. On Windows, `enroll-privilege-windows.ps1` installs the Administrator-owned broker generation; `privilege-broker-windows.ps1` runs sealed machine actions as LocalSystem. `register-profile-task-windows.ps1` and `profile-worker-windows.ps1` create the separate `RoundhouseProfileV1` ordinary-user S4U lane for managed profile bundles.

These enrollments are local owner boundaries. Agent workflows prepare public identity and policy inputs, inspect status, and submit already-sealed requests; the password or UAC confirmation remains with the person at the host.

## Unattended update gates

Check both the catalog flag and the grant for the specific binding. An unattended update also needs trusted provenance, a version floor and canary evidence. A package pinned only by its bytes requires attended review. The catalog has no privileged Homebrew action.

[Check canary evidence](/roundhouse/security/canary-evidence/) or [inspect a held change](/roundhouse/operating/#investigate-a-held-change).
