---
layout: default
title: Install
parent: Start here
nav_order: 1
---

# Install

Choose your harness and install only the plugins you need. **Railyard** coordinates work in a repository. **Roundhouse** inventories machines and checks readiness. You can install both from the same marketplace.

## Codex

Add the marketplace once.

```sh
codex plugin marketplace add novotnyllc/marketplace
```

For Railyard, run

```sh
codex plugin add railyard@novotnyllc
```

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

## First conversation

With Railyard, ask [Orchestrate](/skills/orchestrate/) to check the prerequisites for [your first delivery](/start/first-delivery/).

```text
Check whether this repository is ready for a pull request.
List missing tools or permissions. Don’t install anything.
```

With Roundhouse, [inspect this machine](/start/first-machine/). You can use the plugin’s bundled CLI even if `roundhouse` is missing from your shell’s `PATH`.

## Compatibility and cost

Use a current Codex or Claude Code CLI with plugin marketplace support on macOS, Linux, Windows, or WSL. Railyard needs Node.js. Repository delivery uses Git and, for GitHub PRs, an authenticated GitHub CLI. [Check model and effort requirements](/skills/orchestrate/#when-to-use-persistent-effort) before planning or review.

For PR publication, Git and an authenticated forge CLI are enough. [Setup](/skills/setup/) checks for [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin) 3.38.2 or newer only when you request CE or the repository requires it. Session startup installs no dependencies. Ponytail and Superpowers are optional.

Both plugins use the MIT license. Your usual harness and model usage charges apply.

## Troubleshooting

If a command or skill is missing, check the [installation troubleshooting steps](/troubleshooting/#install-failures) and compare the plugin with the [marketplace catalog](https://github.com/novotnyllc/marketplace).
