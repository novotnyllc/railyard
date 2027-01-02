---
layout: default
title: Run work on another machine
parent: Practices
nav_order: 8
---

# Run work on another machine

In T3 Code, use **linked environments** first for both remote stages (`delegate_task`) and live thread moves (`t3_thread_handoff`). Outside T3 Code — or on headless hosts — fall back to **Roundhouse and SSH**. Explicit local-only requests stay local.

## In T3 Code: linked environments

### What moves automatically with T3 vs. what stays on the machine

| Category | Remote `delegate_task` | `t3_thread_handoff` |
| --- | --- | --- |
| **Code & branch** | Pushed branch in worktree | Thread, code, and uncommitted edits |
| **Context** | Scoped task brief | Thread history + `continuationPrompt` |
| **T3 project & MCP config** | Self-healed via T3 RPCs | Self-healed via T3 RPCs |
| **Apps, CLIs & SDKs** | Stays per machine | Stays per machine |
| **Plugins, skills & rules** | Stays per machine | Stays per machine |
| **Credentials & logins** | Stays per machine | Stays per machine |
| **Local Manage checkpoints** | Stays on origin | Stays on origin |
| **Local background processes** | Stays on origin | Stays on origin |

### 3-step T3-native preflight

1. **Link & capabilities:** Call `t3_environment_links` (or `t3_environment_link` if unlinked/expired — it opens a pairing card and returns `pending`; end the turn and resume after confirmation rather than polling) and `orchestrator_capabilities` with `environmentId` (plus `t3_environment_read` for load). If a required provider or model is missing or logged out, report the exact one-line host fix and stop.
2. **Self-heal project & MCP parity:** Call `t3_project_list` for `environmentId` to resolve `projectId`; if missing, provision via `t3_project_clone` + `t3_project_create` (+ `t3_project_update` for scripts). For task-required MCPs, always call `t3_mcp_servers_read` (`environmentId` and `projectId` for project-scoped servers) before `t3_mcp_server_update` so existing configs are never clobbered; use `request_secret` for needed secrets.
3. **Dispatch or hand off cleanly:**
   - **Remote stage (`delegate_task`):** Push the branch and dispatch with `target.environmentId`, `target.projectId`, and `isolation: "worktree"`. Because cross-project worktrees start from the remote project’s default branch, instruct the worker brief to fetch and check out the exact pushed branch/commit SHA before running edits or checks, then combine its evidence with local checks.
   - **Live thread move (`t3_thread_handoff`):** Only after Steps 1–2 succeed, quiesce local workers and wakes, then call `t3_thread_handoff` with `environmentId` and `projectId`, placing summary, next action, limits, and non-transferable local state (local handoff file/claim, Manage checkpoints, retained worktrees, background jobs, tmux, host credentials) in `continuationPrompt`.

```text
Run the iOS simulator suite on my linked Mac against this branch.
Keep portable tests local and report the tested SHA and results.
```

```text
Hand off this thread to my linked Mac to finish the Xcode build.
Verify target readiness first, quiesce workers, and note what stays local.
```

## How linked machines stay ready

Linked environments assume no specific password manager, dotfile tool, or account proxy.

### Three credential classes

- **Non-rotating machine/CLI credentials** (`gh`/GitHub App or scoped PATs, API keys, `.env`s): portable via encrypted sync or `request_secret` (never pasted in prompts or committed).
- **Rotating LLM OAuth sessions** (provider desktop/CLI logins): per-machine login unless routed through a gateway/hub proxy. **Never copy rotating refresh tokens across hosts** — concurrent refreshes invalidate sibling machines.
- **Hardware-bound credentials** (macOS Xcode signing certs/Keychain, passkeys, DBSC): always per-machine.

### T3 vs. Roundhouse

- **T3** handles workspace-level parity natively (`t3_project_clone`/`create`/`update`, `t3_mcp_servers_read` + `t3_mcp_server_update`, `request_secret`) without SSH.
- **Roundhouse** handles machine-level parity: opt-in scheduled convergence (`fleet-schedule install`) or explicit fleet runs keep declared packages, Node, and plugins aligned, and report (rather than install) proprietary SDKs such as Xcode.

## Without T3 (SSH + Roundhouse)

For headless or unlinked hosts, use [Roundhouse](/skills/fleet-readiness/) over SSH. Verify target identity, [the two working trees](/skills/fleet-readiness/#decide-whether-the-task-can-run), tools, and capacity first, then run the approved stage over SSH (in a named tmux session for long jobs). Shared physical hosts share capacity.

```text
Use Roundhouse to check whether the selected Mac can run the iOS
simulator test on my exact change (SHAs, dirty/untracked files, Xcode,
simulator, load). Report ready, not ready, or unknown. No build or edits.
```

## Next

[T3 Code captains](/teams/t3/), [Administer a remote machine](/what-it-does/administer-remotely/), or [read the fleet readiness reference](/skills/fleet-readiness/).
