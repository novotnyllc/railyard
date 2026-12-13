---
layout: default
title: Fleet hosts
parent: Skills
nav_order: 16
---

# Fleet hosts

Use this Roundhouse skill to add, retire or restore a machine. Start with a read-only check before changing membership.

```text
Check whether host-a can join the fleet for web-app builds.
Verify SSH identity and list missing tools, permissions and
store access. Stop before enrollment or installation.
```

## Add a host

1. Confirm reachability, `expected_hostname` and `expected_user` in the [machine map](/roundhouse/configuration/). Run `roundhouse validate-config`.
2. If the host needs privileged APT maintenance, review the [one-time approval](/roundhouse/security/privilege-isolation/) on Linux or WSL. Install only authorized prerequisites and check the [agent tools](/skills/fleet-agents/) and [checkout](/skills/fleet-projects/).
3. For signed settings, grant the machine its own credential scoped to the private store. Keep secrets out of URLs. [Bootstrap the first machine](/start/fleet-bootstrap/) with `fleet-enroll`. For a later durable member, the enrolled sponsor runs `roundhouse fleet-add host-a` after approval. The target generates its own key and proves possession.
4. Ask [Fleet readiness](/skills/fleet-readiness/) to assess the actual build. Check the signed roster, target inventory and remaining blockers separately.

## Retire or restore a host

With authorization, transfer live work and clean up managed artifacts while access still works. Revoke any privilege grants, SSH trust and store credentials. Account for shared secrets and any related environments on the same physical machine.

`roundhouse fleet-remove HOST` changes the local roster and host files. A subsequent run publishes the retirement and peers enforce it on their next fetch. The command leaves the machine and its credentials intact. Update the machine map and validate it again.

To restore a host, review what the store can reconstruct. You still need fresh authentication and machine identity. See [store recovery](/roundhouse/store-recovery/) for lost hosts, renewal and reparenting.
