---
layout: default
title: Troubleshooting
nav_order: 4
---

# Troubleshooting

## Team or launch stopped

If [Manage](/teams/) is missing, confirm the skill is available in the current project and client. Check whether Railyard is off and whether the lead matches any required setting. A saved preference doesn’t guarantee that the worker launcher offers that model or effort.

For [T3 interruptions](/teams/t3/#recover-an-interruption), return to the original parent. Preserve the checkpoint and any outstanding reservation. A launch with missing IDs may already have taken effect. Reconcile before assigning more work.

If a worker completed but a result is still missing, ask the current owner for the exact task and run, whether any children are outstanding, and which checks remain. A checkpoint alone won’t restart the host.

Start with the failing command and its output. Identify which tool owns the failure, restore its prerequisite, and rerun the affected check.

The practice is a short loop: observe the held or failed receipt, trace it to install, delivery, transport, trust, or fleet ownership, repair that boundary, and require a fresh receipt. The mechanisms below are evidence for that loop.

## Install failures

- **Marketplace add fails:** check authentication, network access, and the exact `novotnyllc/marketplace` slug. Retry the Claude Code or Codex marketplace command from [Install](/start/install/).
- **The plugin is already installed:** confirm the installed entry points at the expected marketplace, then update it through the same harness instead of creating a second copy.
- **The CLI is too old:** update Claude Code or Codex until its plugin marketplace command is available. The Codex equivalent is `codex plugin marketplace add`.
- **A plugin is present but a skill is missing:** run the harness plugin listing, restart the harness, and verify the plugin source before retrying the request.

## First-delivery failures

- **The skill cannot be found:** finish [Install](/start/install/) and confirm `railyard` is listed before asking for a delivery.
- **There is no GitHub remote:** verify `origin` before requesting a pull request. A local delivery can still run checks and report the missing publish step.
- **The repository has no test suite:** let the route choose the smallest existing verification command and record that no focused check is available when none exists.
- **The review gate is stuck:** inspect [delivery gates](/delivery/gates/) for unresolved review threads, settlement timing, or a missing post-merge proof.

## Fleet and Roundhouse failures

- **The agent cannot reach a host:** run [SSH Doctor](/skills/ssh-doctor/) and repair the first failing transport layer before changing enrollment.
- **Enrollment expired or was rejected:** inspect [enrollment and TOFU](/roundhouse/security/enrollment-and-tofu/), keep the old authority in place, and repeat the ceremony after its prerequisites are current.
- **The sponsor channel is unreachable:** restore the already-trusted channel. Do not substitute an unverified first contact.
- **Key generation failed:** generate the key on the target host, keep the private key there, and restart possession proof. The [enrollment recovery guide](/roundhouse/security/enrollment-and-tofu/#failure-and-recovery) names the recovery path.

## Where to look

Use native task history to inspect dispatches, checks, review rounds, retries, and outcomes. The delivery handoff identifies the merge and post-merge proof. For Railyard diagnosis, start with [Orchestrate](/skills/orchestrate/) and ask it to assign [Doctor](/skills/doctor/). Roundhouse provides [SSH Doctor](/skills/ssh-doctor/) for transport and [Fleet readiness](/skills/fleet-readiness/) for host readiness.
