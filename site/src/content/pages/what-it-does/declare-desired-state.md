---
layout: default
title: Declare desired state
parent: Practices
nav_order: 5
---

# Declare desired state

Your development group needs one tool version. One machine needs an exception. Check which value each would receive before applying either.

## Try it

```plaintext
fleet.yaml
os/macos.yaml
groups/development.yaml
hosts/<machine>.yaml
```

```text
Use Roundhouse to compare the group default and host exception.
Show both resolved values and where each came from. Plan only.
```

## The run

If the exception masks the group default, check that it applies only to the selected host. Verify a second host still inherits the group value before approving a rollout.

## What happens

The four-layer fold resolves one value per item. Maps merge by key, scalar values replace as a unit, and an explicit `absent` value removes an item from the effective set. Before applying it, each host reviews the resolved digest.

## What to verify

The [Roundhouse convergence guide](/roundhouse/convergence/) names the canary-to-downstream evidence flow and the `journal/<machine>/` plus `applied/<machine>.yaml` records that prove what each host did.

## Next

[See the standalone desired-state guide](/desired-state/) or [inspect the Roundhouse store](/roundhouse/store/).
