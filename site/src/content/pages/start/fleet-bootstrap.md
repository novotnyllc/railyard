---
layout: default
title: Bootstrap a fleet
parent: Start here
nav_order: 4
---

# Bootstrap a fleet

Use this path when you want machines to share signed settings and updates. For a read-only inventory, [inspect a single machine](/start/first-machine/) instead.

## Prepare the first machine

Start with an empty private Git remote. On the trusted first machine, install Bash, Git, OpenSSH, `jq`, `jj` 0.43 or later, Mike Farah’s `yq` v4, and the Roundhouse CLI. Make sure `roundhouse` is on your `PATH`.

Give this machine a permanent name in [your machine map](/roundhouse/configuration/#example-machine-map), such as `sponsor`. Mark its transport as `local` on this host. A map containing only remote machines can pass validation and then fail at seeding. Check the local entry before creating signing keys.

```sh
roundhouse validate-config
```

## Create host 1

Run these steps separately. **Stop on any failure** and check what changed before retrying. First initialize the colocated store, local pins and scaffold. This leaves signing and history unset.

```sh
roundhouse fleet-init
```

Check the store location. Once you authorize enrollment, create the node key at `~/.ssh/roundhouse_node_ed25519` and commit the initial signed roster.

```sh
roundhouse fleet-enroll
```

Record the resulting `store_id` privately. Replace the example URL with the intended private remote. This command adds or changes `origin`.

```sh
roundhouse fleet-set-remote git@code.example:fleet/store.git
```

Confirm the destination and check privacy before sharing anything.

```sh
roundhouse fleet-verify-remote
```

The probe requires an authentication refusal. An unauthenticated read indicates a public remote. An unreachable remote leaves privacy unverified. Stop in either case.

After successful verification, authorize discovery and seed the host records.

```sh
roundhouse fleet-seed
```

Check `hosts/<name>.yaml` and `applied/<name>.yaml` for packages, platform and groups. Declare plugins and skills separately. If you intend to stage updates, confirm the designated canary’s group in its signed host file. An empty canary group skips the wait.

## Verify the remote before sharing

On each target, confirm that the store has the intended private `origin` and run `roundhouse fleet-verify-remote` there. On SSH targets, `remote-posture` can report `ok` even when `origin` is absent. Stop before sync until the actual remote is verified.

## Share settings across machines

Edit `fleet.yaml` **in the store**. Promote only the settings that other machines should share. Leave host-specific facts under `hosts/`.

```sh
store="${ROUNDHOUSE_FLEET_STORE:-${XDG_CONFIG_HOME:-$HOME/.config}/roundhouse/store}"
"${EDITOR:-vi}" "$store/fleet.yaml"
```

Use `roundhouse fleet-doctor` to check local health. Resolve findings before the first supervised `roundhouse fleet-run --fast`, which can apply changes and publish evidence. Inspect `roundhouse fleet-pending` for alerts. [Enable scheduled runs](/roundhouse/operating/#cadence-and-schedulers) separately on each host that should update automatically.

## Add the next machine

On the enrolled sponsor, verify the target’s SSH alias, `expected_hostname`, and `expected_user` in the machine map. Confirm the target has the required tools and private store access. With enrollment authorized, run the following command using the target’s configured name.

```sh
roundhouse fleet-add host-a
```

The sponsor checks identity, has the target generate its key and prove possession, and publishes the roster change. On a fresh host, `fleet-add` handles the clone and initial seed. If the roster was published but seeding failed, follow the reported recovery steps to verify the remote, fetch that enrollment commit, and rerun `fleet-seed`. Avoid creating a second clone.

Check [fleet readiness](/skills/fleet-readiness/) for the new host. See [enrollment and TOFU](/roundhouse/security/enrollment-and-tofu/) for the trust window or [store recovery](/roundhouse/store-recovery/) for an existing store.
