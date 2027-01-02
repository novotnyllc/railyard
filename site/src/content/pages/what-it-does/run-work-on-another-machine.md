---
layout: default
title: Run work on another machine
parent: Practices
nav_order: 8
---

# Run work on another machine

A delivery may need a native Apple build or simulator run on a Mac while portable lint and unit tests stay local — or you may want to move an active coding thread onto another machine with its uncommitted edits intact. In T3 Code, use **linked environments** first for both remote stage delegation (`delegate_task`) and live thread handoffs (`t3_thread_handoff`). Outside T3 Code — or for headless hosts without T3 — fall back to **Roundhouse and SSH**. Explicit local-only requests always stay local.

## In T3 Code: linked environments

T3 Code supports two remote flows across linked machines:

- **Remote delegation (`delegate_task`):** Run parallel or platform-specific stages (such as an iOS simulator suite on a linked Mac) against a pushed branch in an isolated worktree while your current machine keeps portable checks and coordination.
- **Live thread handoff (`t3_thread_handoff`):** Move the active conversation, its repository state, and uncommitted edits to a linked machine so you can continue working there.

### What moves automatically with T3 vs. what stays on the machine

| Category | Remote `delegate_task` | `t3_thread_handoff` | Notes |
| --- | --- | --- | --- |
| **Code & branch state** | Moves via pushed branch + `isolation: "worktree"` | Moves thread, code, and uncommitted edits | Push commits first for remote delegation; handoff carries uncommitted edits across. |
| **Conversation & prompt context** | Scoped task brief | Thread history + `continuationPrompt` | Local Railyard handoff files and claims stay on the origin machine. |
| **T3 project & MCP config** | Self-healed via T3 RPCs | Self-healed via T3 RPCs | `t3_project_clone` / `t3_project_create` (+ `t3_project_update`) and `t3_mcp_server_update` (+ `request_secret`) provision missing target state. |
| **Installed apps, CLIs, SDKs** | Stays on each machine | Stays on each machine | Xcode, simulators, Node, Docker, and system packages must exist on the target host. |
| **Plugins, skills & local rules** | Stays on each machine | Stays on each machine | Installed Railyard plugins, skills, and `~/.config/railyard/routing-override.md` live per host. |
| **Credentials & logins** | Stays on each machine | Stays on each machine | See the three credential classes below; never paste secrets into prompts or copy rotating OAuth tokens. |
| **Local Manage checkpoints** | Stays on origin | Stays on origin | Record external trackers or summarize checkpoint state in `continuationPrompt`. |
| **Local background processes** | Stays on origin | Stays on origin | Running jobs, dev servers, tmux sessions, and retained local worktrees do not cross. |

### Delegate a remote stage (3-step T3-native preflight)

1. **Verify link & capabilities:** Check linked machines with `t3_environment_links` (or link/re-pair with `t3_environment_link` if unlinked or expired) and inspect live target providers and models with `orchestrator_capabilities` passing `environmentId` (plus `t3_environment_read` when checking host load). If a required provider or model is missing or logged out on the target, report the exact one-line fix to run on that host and stop.
2. **Self-heal project & MCP parity via T3 RPCs:** Check `t3_project_list` for that `environmentId`. If the repository is not registered on the target yet, provision it with `t3_project_clone` and `t3_project_create` (plus `t3_project_update` for needed scripts). Wire any missing task-required MCP servers with `t3_mcp_server_update`, requesting any needed non-rotating secrets through `request_secret`.
3. **Dispatch on a pushed branch and combine evidence:** Push the branch, assign the remote stage with `delegate_task` using `target.environmentId` and `isolation: "worktree"`, and review the returned commit SHA and evidence alongside your local checks.

```text
Run the iOS simulator suite on my linked Mac against this branch.
Keep the portable tests local and report the tested SHA and results.
```

### Move a live thread (`t3_thread_handoff`)

1. **Quiesce local work and run steps 1–2 above:** Let active workers finish or cancel them, cancel any local wakes, and verify target link, provider/model availability, project registration, and required MCP servers before transferring.
2. **Hand off with explicit non-transferable state:** Call `t3_thread_handoff` to move the live thread with its code and uncommitted edits. Include the summary, next action, authorization limits, and an explicit list of what stayed behind on the origin machine (local handoff file/claim, local Manage checkpoint, retained local worktrees, running background jobs, tmux sessions, and host-bound credentials or logins) in `continuationPrompt`.
3. **Continue cleanly on the destination:** Resume from `continuationPrompt` without assuming origin-host background jobs or local checkpoints followed you.

```text
Hand off this thread to my linked Mac so I can finish the Xcode build
there. Quiesce active workers first, verify the target project and
model, and note anything that stays on this machine.
```

## How linked machines stay ready

T3 linked environments do not require any specific password manager, dotfile tool, or account proxy. Keep target machines ready by separating **credential classes** from **machine-level vs. workspace-level parity**.

### Three credential classes

- **Non-rotating machine and CLI credentials** (such as `gh` / GitHub App tokens or scoped PATs, API keys, and tool `.env` files): Portable across machines via your preferred encrypted secret sync or secret manager, or supplied on demand through T3’s `request_secret`. Never paste secrets into prompts or commit them to a repository.
- **Rotating LLM OAuth sessions** (provider desktop and CLI logins): Require a per-machine login today unless you route requests through a single gateway or hub proxy (for example, an optional pooled proxy if you already run one). **Never copy rotating OAuth refresh tokens across hosts** — concurrent refreshes invalidate sibling machines.
- **Hardware-bound credentials** (macOS Xcode signing certificates and Keychain items, passkeys, and Device Bound Session Credentials / DBSC): Always per-machine and never portable.

### What Roundhouse handles vs. what T3 handles

- **T3 handles workspace-level parity natively:** Cloning and registering repositories (`t3_project_clone`, `t3_project_create`, `t3_project_update`), configuring task-required MCP servers (`t3_mcp_server_update`), and requesting one-off secrets (`request_secret`) happen directly over T3 links without SSH.
- **Roundhouse handles machine-level parity:** Scheduled background convergence (or explicit fleet runs) keeps declared OS packages, the Node runtime, and installed agent plugins/skills aligned across your machines. Fall back to Roundhouse only when a target host has a machine-level CLI, SDK, package, or plugin gap — or when the target is not a T3 linked host.

## Without T3 (SSH + Roundhouse)

For headless servers, non-T3 hosts, or environments without T3 links, use [Roundhouse](/skills/fleet-readiness/) over SSH.

### Check readiness first

```text
Use Roundhouse to check whether the selected Mac can run the iOS
simulator test on my exact change. Compare both commit SHAs, staged
and unstaged changes, and untracked files. Check Xcode, the simulator,
access and load. Report ready, not ready or unknown. No build or edits.
```

Check [the two working trees](/skills/fleet-readiness/#decide-whether-the-task-can-run). A clean Mac at the right SHA will still miss an uncommitted change on the laptop. If anything is unknown, stop.

### Run the verified stage

Only when the target is ready and approved, continue in the same conversation.

```text
Use Railyard to run only the iOS simulator stage on the verified Mac.
Keep the portable checks here. Report the tested revision, local
changes, test output and any failures. No publication or deployment.
```

The assigned worker rechecks the target and capacity, runs the approved command over SSH (using a named tmux session for long jobs), and reports the result to the delivery owner. Environments sharing a physical machine share capacity.

## Next

[T3 Code captains](/teams/t3/), [Administer a remote machine](/what-it-does/administer-remotely/), or [read the fleet readiness reference](/skills/fleet-readiness/).
