---
name: recommend
description: "Suggest a model, effort and copyable prompt when asked how to run a task without starting it."
---

# Recommend

Use `$railyard:recommend <goal>` in Codex or `/railyard:recommend <goal>`
in Claude Code. Treat the goal as input for advice, even if it says to
execute a plan or ship a change.

[Discover models](../../references/worker-surfaces.md#model-discovery) on the intended client.
Apply the [same launch check as Orchestrate](../../references/agent-coordination.md#recommend-a-relaunch)
to the proposed work. Any lead can check fit and apply prescribed routing.
Budget copyable prompts from the necessary work and checks in minutes, as the
[relaunch rules](../../references/lead-relaunch.md) describe.
If advice requires discretionary model selection and the lead is not
Astra 6.3, report that specific blocker and stop without delegating.
Otherwise return the recommendation even when the current
settings fit, then stop. Do not invoke the suggested skill, delegate,
change settings, edit files or start the work.
