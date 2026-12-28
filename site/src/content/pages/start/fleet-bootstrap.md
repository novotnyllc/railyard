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

Replace the example URL with your private remote. Run each command separately and stop on any failure. Enrollment creates a node key on this host and commits the first signed roster.

```sh
ROUNDHOUSE_STORE_URL=git@code.example:fleet/store.git

roundhouse fleet-init
roundhouse fleet-enroll
roundhouse fleet-set-remote "$ROUNDHOUSE_STORE_URL"
roundhouse fleet-verify-remote
roundhouse fleet-seed
```

`fleet-init` creates the colocated store, repository-local pins, and scaffold while leaving signing and history unset. `fleet-enroll` mints `~/.ssh/roundhouse_node_ed25519`, writes the signing identity, and commits `trust/signers.yaml`. That roster commit is the genesis and produces the `store_id`. `fleet-set-remote` adds or moves `origin`. `fleet-seed` turns discovery into `hosts/<name>.yaml` and `applied/<name>.yaml`, recording packages, platform, and groups. Declare plugins and skills separately. If you intend to stage updates, confirm the designated canary’s group in its signed host file, such as `hosts/sponsor.yaml`. An empty canary group skips the wait.

The privacy probe requires an authentication refusal before the first push. A remote that serves unauthenticated content is public. An unreachable remote leaves privacy unverified.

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
