---
layout: default
title: Work across harnesses
parent: Practices
nav_order: 6
---

# Work across harnesses

Describe the outcome in your Codex or Claude Code chat:

> Fix retries and show a useful CLI error when they run out.

Your usual agent can handle a small standalone edit. Use [Orchestrate](/skills/orchestrate/) when the work needs coordination or verified delivery. In [T3 Code](/teams/t3/), pair Railyard with a T3 Code captain to coordinate work across providers and linked machines.
When you request it or the repository requires it, it can route implementation through CE Work. That workflow defaults to the
current harness and reads external
implementer preferences from `.compound-engineering/config.local.yaml` and
`.compound-engineering/config.yaml` when it runs. You can also name an engine for
a particular assignment.

At every step, a harness uses its native tools to delegate within that
harness. Changing the model, account or machine keeps this rule in force.
For example, Codex uses a native agent for a Codex review. Antigravity can
launch an authorized Codex, Claude Code or OpenCode CLI worker. That worker
must follow the same rule for its own helpers. If native tools cannot supply
required settings, Railyard reports the gap.

Each run binds a single implementation engine. Give one run ownership of a
shared file at a time. CE checks the requested engine, isolates external edits
in a worktree, and returns evidence to the coordinating chat. Use
`mode:return-to-caller` to hand results back to the worker who owns the combined delivery.

CE has implementation targets for Codex, Claude, Grok, Antigravity, OpenCode,
and others. Use Groq through CE's `opencode` route. Configure Groq in OpenCode,
connect your account with `/connect`, then pass a `groq/<model-id>` selector from
`/models` to CE. External routes depend on local tooling, account access, and
the requested model. Follow CE's preflight and read back which engine ran. [OpenCode providers](https://opencode.ai/docs/providers/) · [Execution engines](https://github.com/EveryInc/compound-engineering-plugin/blob/compound-engineering-v3.38.2/skills/ce-work/references/execution-engines.md) · [External execution](https://github.com/EveryInc/compound-engineering-plugin/blob/compound-engineering-v3.38.2/skills/ce-work/references/cross-model-execution.md)

When requested, Orchestrate can assign CE's `lfg` for a full PR workflow with a selected
implementation engine, or arrange authorized fleet placement for work that
needs a specific host or account.
[CE stage routing](https://github.com/EveryInc/compound-engineering-plugin/blob/compound-engineering-v3.38.2/skills/lfg/references/stage-routing.md) ·
[Fleet orchestration](/skills/orchestrate/)
