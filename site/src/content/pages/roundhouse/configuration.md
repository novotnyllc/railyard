---
layout: default
title: Configuration
parent: Roundhouse
nav_order: 1
---

# Configure machines and projects

Start with the [one-machine example](/start/first-machine/) for a local inventory. For multiple machines, `config.json` tells Roundhouse how to reach each host, which projects belong there, and what tools to check. Shared update policy lives in the [signed store](#configure-shared-policy).

## Location and validation

The normal path is `${XDG_CONFIG_HOME:-$HOME/.config}/roundhouse/config.json`. Set `ROUNDHOUSE_CONFIG` to an explicit file when a separate fleet or test fixture needs its own map. Every command resolves the same override.

```sh
ROUNDHOUSE_CONFIG=/path/to/fleet.json roundhouse validate-config
```

Validation checks schema version, platform and transport combinations, machine references, paths, capability sources, policy values, auth strategies, and privilege-broker shape before the file becomes operating input.

## Example machine map

This map is for a Mac named `sponsor`. Replace the sample names and save the file in a private directory. Give each machine its own map with its permanent name marked `"transport": "local"` only on that machine. Use that same name from other hosts. Enrollment checks the expected hostname and user against the actual SSH session. The Windows broker fields are illustrative placeholders for an optional, separately enrolled transport.

```json
{
  "version": 1,
  "machines": {
    "sponsor": {
      "platform": "macos",
      "transport": "local",
      "groups": ["development", "canary"],
      "package_managers": ["homebrew"],
      "dev_root": "~/dev"
    },
    "host-a": {
      "platform": "macos",
      "transport": "ssh",
      "ssh_alias": "configured-host-a",
      "expected_hostname": "host-a",
      "expected_user": "developer",
      "groups": ["development"],
      "package_managers": ["homebrew"],
      "dev_root": "~/dev"
    },
    "host-w": {
      "platform": "windows",
      "transport": "codex-remote-control",
      "codex_host": "saved-windows-host",
      "codex_control_project": "web-app",
      "groups": ["development"],
      "package_managers": ["winget"],
      "dev_root": "~/dev",
      "privilege_broker": {
        "automation_transport": {
          "mode": "windows-sftp",
          "host": "windows.example.invalid",
          "port": 22,
          "request_user": "RoundhouseRequest",
          "request_sid": "S-1-5-21-1000-1001-1002-2001",
          "pinned_host_key_fingerprint": "SHA256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          "management_networks": ["192.0.2.0/24"]
        }
      }
    }
  },
  "projects": {
    "web-app": {
      "source": "owner/web-app",
      "path": "web-app",
      "groups": ["development"],
      "codex": true
    },
    "handoffs": {
      "source": "owner/private-handoffs",
      "path": "coordination/handoffs",
      "groups": ["development"],
      "codex": true
    }
  },
  "handoff_project": "handoffs",
  "capabilities": {
    "review-system": {
      "groups": ["development"],
      "agents": ["codex", "claude"],
      "provider": "plugin",
      "source": "review-system"
    }
  },
  "skill_roots": [
    {
      "id": "shared-agents",
      "path": "~/.agents/skills",
      "manager": "mixed",
      "agents": ["codex", "claude"],
      "groups": ["development"]
    }
  ],
  "agent_artifacts": [
    {
      "id": "codex-instructions",
      "path": "~/.codex/AGENTS.md",
      "kind": "instruction",
      "agents": ["codex"],
      "groups": ["development"]
    }
  ],
  "policy": {
    "updates": {"cleanup": false, "autoremove": false},
    "projects": {"update": "ff-only"}
  }
}
```

## Read the sections by responsibility

- `machines.<name>` binds a roster name to platform, transport, groups, managers, development root, and any bounded privilege lane.
- `projects.<name>` binds source identity to a relative checkout and eligible groups. `handoff_project` selects the project that carries durable coordination artifacts.
- `capabilities.<name>` maps a logical capability to eligible groups, harnesses, provider, source, and any required auth artifacts.
- `skill_roots[]` and `agent_artifacts[]` declare portable skill/config surfaces with their owning harnesses and groups.
- `policy` records update cleanup and project movement rules. Host-local `worker` data is generated for bounded execution rather than authored as shared fleet intent.

## Configure shared policy

Roundhouse uses `${XDG_CONFIG_HOME:-$HOME/.config}/roundhouse/store` unless you set `ROUNDHOUSE_FLEET_STORE`. Set the remote with `roundhouse fleet-set-remote` during [bootstrap](/start/fleet-bootstrap/). The old `sync` block in `config.json` no longer controls rollout.

The following defaults belong under `policy` in the signed store’s `fleet.yaml`. For staged rollout, include at least one host in the named group in the signed host files. During a normal run, other hosts check [canary evidence](/roundhouse/security/canary-evidence/) for gated items. An empty group skips the wait. Plugins and their definitions skip it even with a canary.

```yaml
policy:
  canary_group: canary
  canary_wait_hours: 24
  fast_interval_minutes: 20
  cadence_hours: 12
```
