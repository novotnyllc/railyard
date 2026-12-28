---
layout: default
title: Canary evidence
parent: Roundhouse
nav_order: 7
---

# Check a staged rollout

Choose a host to try changes first and verify its membership in the signed host files. The [default policy](/roundhouse/configuration/#configure-shared-policy) uses the `canary` group and a 24-hour wait. If the group has no members, normal runs skip the wait. With a member, other hosts check its journal before applying a gated item.

Plugin items and their definitions [skip the canary wait](/sync/state-alignment/#plugin-updates-and-trust). For a gated item, a downstream host applies the exact digest only after the canary result has aged through the configured wait, stayed free of a later hold or revert, and remained live by publishing a later record.

## Decision path

**Action arrives:** a downstream host sees a desired item at an exact signed digest. **Authority check:** the item identity and signed store history establish what is being proposed. **Propagation gate:** the canary's `applied` or `satisfied` result must age through the configured 24-hour default wait, remain free of a later hold or revert, and gain a later liveness record. **Outcome:** the same digest applies, or the host records `result=held reason=canary-silent` and keeps its prior value. **Residual:** canary unavailability can pause rollout, making availability an explicit operator concern rather than an implicit authorization.

[Follow the held marketplace change and its recovery evidence](/roundhouse/security/marketplace-trust/).

## The liveness term

For item X at digest D, the downstream gate earns promotion through four checks:

- `t0` marks the first `applied` or `satisfied` record for D since the most recent hold or revert, if any
- `t0` is at least the configured `canary_wait_hours` old, with a 24-hour default and fallback
- no later `held` or `reverted` record covers X
- the canary published any record at or after `t0 + canary_wait_hours`.

The last condition closes the silenced-canary case. A canary that stops publishing cannot silently authorize further spread. A `satisfied` record can count toward the gate. Check [what actually converges](/sync/state-alignment/) before treating that record as proof of installation.

![Canary evidence sequence: a canary applies a digest, waits for the configured canary_wait_hours with a 24-hour default and fallback, publishes liveness, and either authorizes application or causes a hold.](/diagrams/m8-canary-evidence.svg)

[Open the full-size diagram](/diagrams/m8-canary-evidence.svg)

### Sequence

1. **Apply.** The canary records the exact item digest at `t0`.
2. **Wait.** The digest ages through the configured `canary_wait_hours`, with the 24-hour default/fallback.
3. **Liveness.** The canary publishes a later record or heartbeat after the wait.
4. **Gate.** A downstream host checks the digest, age, later holds/reverts, and liveness.
5. **Outcome.** Evidence and liveness authorize the same digest; silence or reversion records `held reason=canary-silent`.

The sequence keeps silence explicit: evidence without a later record or alive heartbeat is a hold, never a pass.

The wait plus the per-run removal cap bounds blast radius. An operator sees a named hold before another host applies the affected item.

## Receipt

In the successful story, `canary-1` applies the review skill, stays healthy through the configured 24-hour default window, and publishes again; only then does `host-a` apply the same digest:

```plaintext
canary-1 item=skills.my-review digest=sha256:7c1a... result=applied at=t0
gate wait=24h(default/fallback) later_hold=none later_revert=none liveness=published
host-a item=skills.my-review digest=sha256:7c1a... result=applied
```

```plaintext
canary-1 item=hooks.review-gate digest=sha256:12af... result=applied at=t0
gate wait=24h(default/fallback) later_hold=none later_revert=none liveness=silent
host-a item=hooks.review-gate digest=sha256:12af... result=held reason=canary-silent
```

In the second story, the canary goes silent after applying a review hook. The downstream host preserves its current state and records `canary-silent`, making missing liveness an actionable result.
