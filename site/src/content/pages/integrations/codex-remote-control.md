---
layout: default
title: Codex remote control
parent: Integrations
nav_order: 6
---

# Codex remote control

Use this Roundhouse integration when you explicitly want a new visible Codex Desktop task in a saved Windows project. For a command that an existing CLI or SSH connection can run, use that connection. A request to work remotely does not by itself authorize a new task.

## Configure the destination

This fragment belongs in a [version 1 machine map](/roundhouse/configuration/#example-machine-map) with a corresponding `projects.web-app` entry. Replace the example host, project and identity fields.

```json
{
  "machines": {
    "host-w": {
      "platform": "windows",
      "transport": "codex-remote-control",
      "codex_host": "saved-windows-host",
      "codex_control_project": "web-app",
      "expected_hostname": "configured-windows-hostname",
      "expected_user": "configured-windows-user"
    }
  }
}
```

When Windows and WSL share a computer, match their `physical_host` and use `wsl_interop_via` for CLI work through the WSL sibling. PowerShell running natively on Windows supplies Windows evidence even if WSL launched it.

## Request a visible task

```text
Create a new Codex Desktop task on host-w in web-app.
Check which Windows SDK is installed and report the version.
Leave the task available for follow-up.
```

1. Check [readiness](/skills/fleet-readiness/) and confirm the destination policy permits the provider, tenant, audience and data class. Keep credentials out of the task.
2. Match the saved project by host and exact native path. Use the current ID from `list_projects` with `create_thread`, the local environment, and the selected model and effort. If the ID changed, rematch once. Report a missing capability or mismatch without changing destinations.
3. Bind waits and follow-ups to the returned task ID. Verify the requested result, such as the Windows SDK version and native host identity. A successful connection alone cannot answer the question.

## After completion

The task stays visible and resumable. **Archiving the task, cleaning up its worktree and deleting the task each require separate explicit authorization.** Creating or running the task grants none of those permissions. A new operation uses a fresh task.

See [Windows fleet mechanisms](/fleet/#windows-fleet-mechanisms) for managed profiles and privileged actions.
