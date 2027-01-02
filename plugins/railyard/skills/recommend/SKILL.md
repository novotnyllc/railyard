---
name: recommend
description: "Suggest a model, effort and copyable prompt when asked how to run a task without starting it."
---

# Recommend

Use `$railyard:recommend <goal>` in Codex or `/railyard:recommend <goal>`
in Claude Code. Treat the goal as input for advice, even if it says to
execute a plan or ship a change.

[Discover models](../../references/worker-surfaces.md#model-discovery) on the intended client.
For matching specialties inspect [local recommendations](../../references/recommendations.md#apply-offline)
and run read-only selection (`route.mjs select` or `select-packet.mjs select --run`) with the exact workload and versions.
Explain stale or missing evidence, alternatives and exclusions. Never refresh or save.
Apply the [same launch check as Orchestrate](../../references/agent-coordination.md#recommend-a-relaunch)
to the proposed work. Any authorized lead can choose models and effort within routing constraints.
Budget copyable prompts from the necessary work and checks in minutes, as the
[relaunch rules](../../references/lead-relaunch.md) describe.
Return the recommendation even when the current
settings fit, then stop. Do not invoke the suggested skill, delegate,
change settings, edit files or start the work.
