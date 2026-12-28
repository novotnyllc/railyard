---
layout: default
title: Anti-rollback
parent: Roundhouse
nav_order: 6
---

# History moves forward, including after a re-root

Every host in an unattended fleet needs a durable memory of the newest trusted position, so signed evidence and canary results continue to govern current intent. Forward-only adoption keeps autonomous recovery useful and turns a downgrade attempt into a visible operator decision.

Roundhouse gives each privileged host two monotonic high-water marks: `generation` never decreases, and every adopted head descends from `reviewed-ref`. A fetched head that violates either mark is held and alerted before it can become desired state.

## Decision path

**Action arrives:** a host fetches a signed head that proposes the next desired-state position. **Authority check:** signed history must still connect to the host's reviewed reference. **Propagation gate:** ancestry and the monotonic generation mark advance together; a legitimate re-root also supplies the published archive that contains the prior reference. **Outcome:** the host records `result: adopted`, or preserves reviewed state with `result: held` and `alert: anti-rollback`. **Residual:** an operator still authorizes genuine history migration by publishing and retaining the archive evidence.

## Adoption decision

![Anti-rollback decision: ancestry and generation checks adopt and advance marks; a re-root requires a published archive and ordinary ratchet verification, otherwise the host holds and alerts.](/diagrams/m10-anti-rollback.svg)

[Open the full-size diagram](/diagrams/m10-anti-rollback.svg)

### Sequence

1. **Fetch.** The host receives a signed head that proposes the next state.
2. **Ancestry.** It checks whether the head descends from the reviewed reference.
3. **Generation.** A descendant must meet the monotonic high-water mark.
4. **Archive.** A re-root must name a published archive reference containing the prior reviewed reference.
5. **Verify.** The host checks that archived reference with the ordinary trust ratchet.
6. **Decide.** A valid path adopts and advances marks; a failed or missing proof holds and alerts with `anti-rollback`.

A returning host needs its reviewed history in a verified archive before accepting a break in ancestry. Missing or invalid evidence triggers a hold and an alert. Archive publication alone cannot establish that the remote now serves a different root.

## Receipt

After a routine fetch, the host can show that generation 18 descends from its reviewed reference and was adopted:

```yaml
reviewed_ref: main@change-2f4a
fetched_head: main@change-2f4a
generation: 18
high_water_generation: 18
descends_from_reviewed_ref: true
result: adopted
```

```yaml
reviewed_ref: main@change-1a00
fetched_head: main@change-0f00
generation: 17
high_water_generation: 18
archive_ref: absent
result: held
alert: anti-rollback
```

In the higher-stakes case, an anonymized host sees generation 17 after it has already trusted generation 18. An absent archive leaves the re-root unauthorized, so the host preserves the reviewed state and raises `anti-rollback`.

## Recovery completes

Keep both high-water marks. [Check the tagged checkpoint and archive separately](/roundhouse/store-recovery/#checkpoint-before-re-rooting). In Roundhouse 0.9.70, `fleet-reroot` can accept a divergent local `main` and publishes the archive without moving the fetched remote `main`. Verify the expected store identity and actual ancestry in a fresh disposable clone before treating a migration as complete.

If a new root is present, a returning host must find its reviewed commit in the archive, replay the trust checks through the checkpoint, verify the generation and check the new root against the signed roster. Only then can the host advance its reviewed reference. The following illustrates the evidence needed in the generation 18 example.

```plaintext
checkpoint_tag=refs/tags/rh-checkpoint-<epoch>
archive_ref=refs/roundhouse/archive/YYYYMMDD
recovery reviewed-ref=advanced-to-new-root generation>=18
doctor head-signature=ok ratchet-replay=ok monotonicity=ok
doctor checkpoint-tags=ok archive-present=ok exit=0
```

The outcome is a clean doctor and a restored reviewed line without weakening the refusal that exposed the missing proof. The archive remains the residual evidence to retain. For the same hold → evidence → release arc at the item layer, read [The change that waited for evidence](/roundhouse/security/marketplace-trust/).

The mark is root-owned where the privileged lane exists. The store's ordinary signed history remains the source of the reviewed reference.
