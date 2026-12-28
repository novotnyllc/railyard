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

This shell example uses a Mac with Bash and `jq`. On Linux, change `macos` to `linux`. If `roundhouse` is on your `PATH`, set `CLI=roundhouse`. Otherwise [locate the installed CLI](https://github.com/novotnyllc/roundhouse/blob/main/docs/guide.md#check-one-machine) and keep the same shell open.

Save this example as `local.json` in a new empty directory. Collection writes a private snapshot to `host.jsonl` there. Use a fresh location each time to avoid overwriting it. The override below applies only inside the subshell, leaving your normal fleet settings in place.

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
  "${CLI:?Set CLI to the Roundhouse launcher first}" validate-config &&
  "$CLI" collect --target local --section host --output host.jsonl &&
  "$CLI" validate host.jsonl &&
  "$CLI" render host.jsonl
)
```

Validation succeeds silently. A host-only snapshot can include four rows. Here’s an example with the machine name omitted.

```plaintext
HOST   KIND              ID         STATUS       SUMMARY
local  host              local      present      <your-hostname>
local  operation         collect    present
local  privilege_broker  readiness  unavailable
local  snapshot          snapshot   present
```

Check your hostname. An unavailable privilege broker is normal on a machine without one. It doesn’t prevent inventory. To include installed agent tools, add `--section agents` after `--section host` in the collect command. This adds agent inventory rows to the snapshot. Keep snapshots private because they can identify machines and projects.

## Check readiness for work

Inventory tells you what’s present. Ask [Fleet readiness](/skills/fleet-readiness/) to check a particular task before [moving a build](/what-it-does/run-work-on-another-machine/). A preflight may flag an unverified remote on a machine without a store. You can still inspect its local inventory.

To share tools and settings, [bootstrap a private fleet](/start/fleet-bootstrap/).
