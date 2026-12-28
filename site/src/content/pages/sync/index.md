---
layout: default
title: Sync
nav_order: 7
has_children: true
---

# Sync

Use [Roundhouse](/roundhouse/) to distribute a skill across machines. Start with its source and the agents that need it. Check the result on each host before assigning work that depends on the skill.

## The alignment loop

A scheduled host checks for changes on a [schedule](/roundhouse/operating/). Review, [canary evidence](/roundhouse/security/canary-evidence/), or a missing installer can delay rollout beyond a single pass. [What converges](/sync/state-alignment/) explains why standalone skills and plugins follow different paths.

![A host resolves a skill from signed history, checks the installation and records the result. Verify that the target client can see the skill.](/diagrams/m7-skill-sync.svg)

[Open the full-size diagram](/diagrams/m7-skill-sync.svg)

### Sequence

1. **Publish.** Declare the skill in the appropriate [store layer](/roundhouse/store/).
2. **Store.** Signed history carries the change.
3. **Fast pass.** Each scheduled host checks for new work.
4. **Fold.** The host resolves its effective setting.
5. **Lookup.** The name and definition identify how the skill is delivered.
6. **Manager.** The plugin supplies its members. Missing standalone skills use skills.sh.
7. **Hooks.** Plugin hooks have separate trust requirements.
8. **Journal.** The host records the outcome and any reason for a hold.
9. **Arrive.** Verify that the target agent can see the skill.

## Worked receipt

Read the outcome alongside the item type and the host’s inventory. A skill that was already visible can still produce `applied`. An unchanged item already on record may produce no new entry.

| Outcome | Next check |
| --- | --- |
| `applied` | Roundhouse installed a skill or confirmed visibility. Check it in each requested agent. |
| `satisfied` | A project declaration has no automatic installer. Check the checkout separately. |
| `held` | For a missing standalone skill, inspect `roundhouse fleet-pending`. If the host lacks `npx`, resolve that prerequisite before retrying. |

[Review agent inventory](/skills/fleet-agents/) or [follow a change through convergence](/roundhouse/convergence/).
