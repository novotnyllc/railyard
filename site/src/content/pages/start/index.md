---
layout: default
title: Start here
nav_order: 2
has_children: true
---

# Start here

[Install Railyard, Roundhouse, or both](/start/install/) in Codex or Claude Code. Each works on its own. You can try either on one machine before connecting another host.

## Try Railyard in a repository

Use [Orchestrate](/skills/orchestrate/) for every request. It assigns a worker and brings the result back to your chat. Start with a question that leaves the repository untouched.

```text
Which checks run on a pull request here? Show me the files
that define them and the commands I can run locally.
```

Expect file paths and commands, or a clear account of what the worker couldn’t verify. For a change, [try a first delivery](/start/first-delivery/). Say **local only** to keep it off the remote. An authorized fix or open-PR request otherwise includes merge and any required deployment and verification.

## Try Roundhouse on one machine

[Collect a local inventory](/start/first-machine/) to see what’s installed. You can compare tools and project checkouts before deciding whether to [create a private store](/start/fleet-bootstrap/) for shared settings and updates.

## Use both for a remote build

[Check which machine can run an iOS test](/what-it-does/run-work-on-another-machine/). Roundhouse checks the Mac, checkout, and tools. Railyard places the work only when the destination is authorized and the evidence supports it.

If you get stuck, [troubleshoot installation, delivery, or fleet access](/troubleshooting/).
