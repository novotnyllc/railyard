---
layout: default
title: Skills
nav_order: 10
has_children: true
---

# Skills

For coordinated work or delivery, start with [Orchestrate](/skills/orchestrate/). Say what you want in chat, including any limits. For standalone machine checks, use Roundhouse directly.

## Railyard

- [Manage](/skills/manage/) owns a product initiative across assignments and sessions.
- [Recommend](/skills/orchestrate/#get-a-prompt-before-starting) suggests a model, effort and prompt without starting work.
- [Orchestrate](/skills/orchestrate/) assigns workers and reports the result.
- [Deliver](/skills/deliver/) takes an authorized change through verification.
- [Thermos](/skills/thermos/) combines a [correctness and security review](/skills/thermos/#use-one-lens-deliberately) with a maintainability review.
- [Setup](/skills/setup/) checks for missing prerequisites.
- [Doctor](/skills/doctor/) diagnoses failures and verifies authorized fixes.
- [Config](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/skills/config/SKILL.md) shows or changes the [review level](/delivery/gates/#local-review-before-publication) across the repository’s worktrees.

## Roundhouse

- [Fleet inventory](/skills/fleet-inventory/) lists installed tools and observed state.
- [Fleet readiness](/skills/fleet-readiness/) checks a host against the requirements of a job.
- [Fleet hosts](/skills/fleet-hosts/) adds or retires machines.
- [Fleet agents](/skills/fleet-agents/) compares agent versions, plugins, and skills.
- [Fleet projects](/skills/fleet-projects/) verifies repository identity and checkout state.
- [Fleet auth](/skills/fleet-auth/) checks access without printing secrets.
- [Fleet update](/skills/fleet-update/) prepares and applies approved maintenance.
- [Remote Mac](/skills/remote-mac/) runs resumable work on a Mac.
- [SSH Doctor](/skills/ssh-doctor/) diagnoses connection failures.
- [MCP shim](https://github.com/novotnyllc/roundhouse/blob/main/plugins/roundhouse/skills/mcp-shim/SKILL.md) reconnects to a desktop app’s HTTP MCP endpoint on the next call when the app returns.

## Related tools

- [Oracle](https://github.com/novotnyllc/agent-utilities/tree/main/plugins/agent-utilities/skills/oracle) — `agent-utilities`
- [Cleanup Codex](https://github.com/novotnyllc/agent-utilities/tree/main/plugins/agent-utilities/skills/cleanup-codex) — `agent-utilities`

See [integrations](/integrations/) for the tools you already use.
