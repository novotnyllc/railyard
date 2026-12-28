---
layout: default
title: Store recovery
parent: Roundhouse
nav_order: 4
---

# Recover relationships and history deliberately

Choose a recovery path based on what changed. An expired membership, a missing sponsor and a store that needs a new history root require different actions.

## The run

First check whether the machine still holds the same key. Renew its membership if appropriate. If its sponsor is gone, arrange a new durable sponsor. Reserve a new root for an intentional history change. Verify the actual history and identity a returning host will see before resuming work.

## Renew identity continuity

```sh
roundhouse fleet-renew NAME [HOURS]
```

Renewal keeps the same key and records a fresh ephemeral window. Past commits remain valid at their position in history; the new window authorizes later host-owned evidence without turning a stopped container into a new identity ceremony.

## Reparent orphaned leaves

```sh
roundhouse fleet-reparent
```

Any durable member can adopt leaves whose former sponsor departed. Sponsorship fields are cleanup metadata rather than signature authority, so reparenting restores an operational relationship without rewriting the leaf's signed identity or invalidating its earlier evidence.

## Checkpoint before re-rooting

An approved checkpoint writes and publishes a signed commit, a checkpoint tag and an archive reference. Review the store and destination first.

```sh
roundhouse fleet-checkpoint
```

Stop on any failure. The commit can land before the tag or archive does. Verify that the tag and archive point to the intended signed checkpoint. The tag protects it under the store’s `jj` immutability policy. Skip the next step for routine history retention.

### Check a planned migration

Only for an explicitly authorized migration, compare the intended checkpoint with local and remote `main` and the host’s reviewed commit. Resolve unexpected differences before proceeding.

```sh
roundhouse fleet-reroot
```

[Roundhouse 0.9.70](https://github.com/novotnyllc/roundhouse/blob/8fd2c72c9263de9e09f68568b7b2bca9e5156ad0/plugins/roundhouse/scripts/lib/fleet-init.sh#L1912-L1983) checks that the checkpoint covers fetched `main@origin` and the host’s resolvable reviewed commit. It rejects conflicting local heads or a local `main` that advanced beyond the checkpoint. [A divergent local branch can pass](https://github.com/novotnyllc/roundhouse/blob/8fd2c72c9263de9e09f68568b7b2bca9e5156ad0/plugins/roundhouse/scripts/tests/91-jj-integrity.sh#L1306-L1316).

The command publishes the archive and sends the fetched origin commit back to `main`. That leaves the remote branch at the same commit. **A successful command and a published archive don’t prove a new root.**

Before declaring a migration complete, verify the expected store identity, root and ancestry in a fresh disposable clone of the private remote. Compare the actual tip, signed roster and archive against the approved checkpoint. Verify that a returning host can validate its previously reviewed history and the new root. If either check fails or the old root remains, keep the migration open and stop before changing any trust record.

Evidence retention stays independent: expired leaf entries and host evidence age on the full cadence, while trust checkpointing remains a deliberate months-scale operation. Read [anti-rollback](/roundhouse/security/anti-rollback/) for the returning-host decision and [operating](/roundhouse/operating/) for normal lifecycle verbs.
