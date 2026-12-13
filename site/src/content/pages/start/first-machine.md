---
layout: default
title: First machine
parent: Start here
nav_order: 3
---

# First machine

Start with a read-only inventory. You need [Roundhouse](/start/install/), one machine, and a name for it. You can leave SSH, a shared store, and scheduled updates for later.

## Ask in chat

```text
Use Roundhouse to inventory this machine only. Show me the
host and installed agent tools. Don’t install or sync anything.
```

Expect a host identity and observed tool versions. If configuration is missing, use the local example below. If you already have a [machine map](/roundhouse/configuration/), keep it and use its local machine name.

## Try the CLI

This shell example uses a Mac with Bash, `jq`, and the `roundhouse` launcher on your `PATH`. On Linux, change `macos` to `linux`. If the launcher is missing, ask the agent to use the installed plugin’s `scripts/roundhouse` directly.

Save this example as `local.json` in a new directory. The override below applies only inside the subshell, leaving your normal fleet settings in place.

```json
{
  "version": 1,
  "machines": {
    "local": { "transport": "local", "platform": "macos" }
  }
}
```

```sh
(
  export ROUNDHOUSE_CONFIG="$PWD/local.json"
  roundhouse validate-config &&
  roundhouse collect --target local --section host --output host.jsonl &&
  roundhouse validate host.jsonl &&
  roundhouse render host.jsonl
)
```

Look for a row beginning with `local host local present` and your hostname. This example collects only the host section. To include installed agent tools, add `--section agents` to the collect command. Keep snapshots private because they can identify machines and projects.

## Check readiness for work

Inventory tells you what’s present. Ask [Fleet readiness](/skills/fleet-readiness/) to check a particular task before [moving a build](/what-it-does/run-work-on-another-machine/). A preflight may flag an unverified remote on a machine without a store. You can still inspect its local inventory.

To share tools and settings, [bootstrap a private fleet](/start/fleet-bootstrap/).
