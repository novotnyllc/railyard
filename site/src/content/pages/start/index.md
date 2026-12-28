---
title: Start on one machine
description: Check a public repository’s pull request workflow with Railyard before you authorize a change.
has_children: true
---

# Start on one machine

[Install Railyard](/start/install/) in Codex or Claude Code. Open a checkout in a fresh chat. You can use your own repository, or try the public example below without granting write access to GitHub.

## Try Railyard in a repository

In an empty directory, get a fixed version of this project. We use the 0.49.1 source so everyone sees the same workflows. Keep your installed plugin current. Skip this step if you already have a checkout you want to inspect.

```sh
git clone https://github.com/novotnyllc/railyard.git &&
cd railyard &&
git switch --detach d33407dafd7cf218036d79af678179916f402e6e
```

From that directory, open Codex CLI with a [read-only shell sandbox](https://developers.openai.com/codex/agent-approvals-security/). This command also declines requests to run outside the sandbox.

```sh
codex --sandbox read-only --ask-for-approval never
```

In another client, select its read-only permissions. Check access for workers and connected tools separately. A prompt alone cannot enforce those limits. Paste this request in the chat.

```text
Use Railyard’s Orchestrate skill to assign a worker to find this repository’s pull request checks. Show the workflow files and the commands I can run locally. Flag anything that needs a service or another machine. Read only. Don’t edit files or run the checks.
```

Compare the answer with [validate.yml at this revision](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/.github/workflows/validate.yml). Look for the Node 24 contract suite and offline routing replay, Python role validation against the integration base, manifest parsing and workflow linting. The workflow runs the contracts on Linux and macOS. For changes under `site/` or to [deploy-pages.yml](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/.github/workflows/deploy-pages.yml), look for the site build and diagram, asset, link and contrast checks too. The PR builds the site without publishing it.

Check [.mergify.yml](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/.mergify.yml) for the actual queue conditions, including approvals and resolved threads. The answer should distinguish those conditions from local commands. Finding the commands is only an inventory. No check has run yet.

If the answer misses a job, ask it to point to each workflow step and correct the list. If the skill is missing, check [installation](/start/install/#verify-the-install). When you're done, close this example checkout. Use a working branch in your own project for [a local change](/start/first-delivery/).

## Decide what to hand over

- **One question or a small edit.** Stay with your usual agent. [Compare the options](/why-railyard/) if you already use subagents.
- **A change with several handoffs.** Ask [Orchestrate](/skills/orchestrate/) for an outcome and a stopping point. One [delivery owner](/delivery/) handles review, repairs and checks.
- **An initiative.** Direct a [team](/teams/) and keep open decisions and assignments across sessions. [T3 Code](/teams/t3/) is optional.
- **Advice only.** Ask [Recommend](/skills/recommend/) for a model, effort and prompt. It stops there.

## Try Roundhouse on one machine

[Collect a local inventory](/start/first-machine/) when a build depends on particular tools. Roundhouse works independently. You can compare machines before deciding whether to [create a private store](/start/fleet-bootstrap/).

## Use both for a remote build

[Check which machine can run an iOS test](/what-it-does/run-work-on-another-machine/). Roundhouse checks the Mac, checkout and tools. Railyard assigns work there only when the destination and work are authorized and ready.
