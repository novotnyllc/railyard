---
name: recommend
description: "Suggest a model, effort and copyable prompt when asked how to run a task without starting it."
---

# Recommend

Use `$railyard:recommend <goal>` in Codex or `/railyard:recommend <goal>`
in Claude Code. Treat the goal as input for advice, even if it says to
execute a plan or ship a change.

Apply the [same launch check as Orchestrate](../../references/agent-coordination.md#recommend-a-relaunch)
to the proposed work. Return the recommendation even when the current
settings fit, then stop. Do not invoke the suggested skill, delegate,
change settings, edit files or start the work.
