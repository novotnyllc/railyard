---
layout: default
title: Install
parent: Start here
nav_order: 1
---

# Install

Install **Railyard** for coordinated work, delivery and product teams. Choose **Roundhouse** for machine inventory and readiness. You can start with either on one machine. In T3 Code, install Railyard for your provider client, then see [T3 Code captains](/teams/t3/).

Use a current CLI with marketplace support. Run each command in a terminal. Add the marketplace once per client, then pick the plugin you need.

## Codex

Add the marketplace once.

```sh
codex plugin marketplace add novotnyllc/marketplace
```

For Railyard, run

```sh
codex plugin add railyard@novotnyllc
```

T3 Code uses all installed harnesses (Codex, Claude Code, and Antigravity) across captain and delegated worker threads. Installed Railyard covers Claude Code and Antigravity automatically; run the [one-prompt all-harnesses setup](/teams/t3/#all-harnesses-setup) once to verify version parity across all installed harnesses, sync Codex specialists, and add the compact `AGENTS.md` cue for Codex captain mode (where T3 Code can disable Codex plugins).

For Roundhouse, run

```sh
codex plugin add roundhouse@novotnyllc
```

## Claude Code

Add the marketplace once.

```sh
claude plugin marketplace add novotnyllc/marketplace
```

For Railyard, run

```sh
claude plugin install railyard@novotnyllc
```

For Roundhouse, run

```sh
claude plugin install roundhouse@novotnyllc
```

## Verify the install

In Codex, run `codex plugin list --marketplace novotnyllc --json`. Find the plugin by name and confirm `installed` and `enabled` are both true. In Claude Code, run `claude plugin list` and check that the selected `@novotnyllc` plugin is enabled. Start a fresh session to load its skills. Installing Roundhouse leaves fleet enrollment and scheduled updates off until you request them.

For ongoing product work, [Manage](/skills/manage/) ships with Railyard.
Claude Code bundles the [twelve specialist agents](/skills/manage/#choose-a-specialist). To add standalone Codex roles,
[ask Orchestrate to assign Setup after installation or upgrade](/skills/manage/#install-and-check-roles)
on POSIX with Python 3.11 or newer.

## Antigravity

Use a **local plugin directory**. For Railyard, copy the 40-character `source.sha` for its entry from the [marketplace catalog](https://github.com/novotnyllc/marketplace/blob/main/.claude-plugin/marketplace.json). In an empty directory, use Git and a POSIX shell to verify that revision before installing.

```sh
git clone https://github.com/novotnyllc/railyard.git &&
cd railyard
```

Paste the catalog revision at the prompt. Check that the displayed commit is the one you selected.

```sh
printf 'Marketplace source SHA: ' &&
read -r revision &&
git switch --detach "$revision" && git rev-parse HEAD
```

Install from that checkout after verification.

```sh
agy plugin install "$PWD/plugins/railyard" &&
agy plugin list --json
```

Antigravity 1.6.4 converted the `SessionStart` hook in Railyard 0.49.3. Check the current [specialist names](/skills/manage/#choose-a-specialist) after each conversion. Earlier Railyard versions converted no hooks, so reinstall to add it. Check your session’s skill list and use the names it exposes. An installed hook doesn’t prove it ran. In a fresh session, ask whether the context includes “Railyard routing and publishing” or, in T3 Code, “Railyard (except T3-designated captains)”. Agent activation needs separate verification. A catalog URL or GitHub file page isn't an installation directory.

## First conversation

Open a checkout in a fresh chat. Set read-only permissions in your client to enforce the limit. You can use [the public example and answer key](/start/#try-railyard-in-a-repository).

```text
Use Railyard’s Orchestrate skill to assign a worker to find this repository’s pull request checks. Show the workflow files and the commands I can run locally. Flag anything that needs a service or another machine. Read only. Don’t edit files or run the checks.
```

With Roundhouse, [inspect this machine](/start/first-machine/). You can use the plugin’s bundled CLI even if `roundhouse` is missing from your shell’s `PATH`.

## Compatibility and cost

Check your client’s platform support. Use Node 24 for Railyard’s JavaScript helpers. Standalone Codex role sync needs Python 3.11+ on POSIX. The [local Manage checkpoint](/skills/manage/#what-survives-a-handoff) needs POSIX and an appropriate private filesystem. On native Windows use an eligible environment such as WSL for those steps, or use an agreed tracker for initiative state. Verify role discovery in the client that will use it. A Windows application and a WSL client may have different installations. For the usual command-line delivery path, use Git and an authenticated GitHub CLI for GitHub PRs. For T3 Code, see [T3 Code captains](/teams/t3/). [Check model and effort requirements](/skills/orchestrate/#when-to-use-persistent-effort) before planning or review.

Authorize [Setup](/skills/setup/#ponytail) to install and check Ponytail in your selected harnesses. Session startup installs no dependencies. Setup checks for [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin) 3.38.2 or newer only when you request CE or the repository requires it.

Both plugins use the MIT license. Your usual harness and model usage charges apply.

## Troubleshooting

If a command or skill is missing, check the [installation troubleshooting steps](/troubleshooting/#install-failures) and compare the plugin with the [marketplace catalog](https://github.com/novotnyllc/marketplace).
