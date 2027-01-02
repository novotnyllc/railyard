---
title: Do I need Railyard?
description: Compare native agents, Persistent mode, T3 Code, Agentastic and Railyard. See repairs and releases you can inspect.
---
# Do I need Railyard?

**Skip it when your agent already gets you to the finish you want.** A question, a small change or even a long task with one capable owner may need nothing else. Splitting work costs context, coordination, model usage and time to check the results.

Consider Railyard if **you** keep having to collect findings, remind someone to fix CI, find out what reached users or reconstruct which decisions are still open. It gives the agents a shared process for those handoffs. You can do those steps yourself with the tools you have.

## What changed in real work?

### A restart that could leave the app closed

[Railyard #64](https://github.com/novotnyllc/railyard/pull/64) used Thermos, Railyard’s paired independent reviews. If cleanup died after quitting the desktop app, the app could stay closed. The [merge record](https://github.com/novotnyllc/railyard/commit/17d61eba8e1b71d726c0f7b842a9c8db9c26e546) credits findings 5–7 for the repair, including a separate process to reopen the app.

[Copilot then flagged](https://github.com/novotnyllc/railyard/pull/64#discussion_r4125415346) that a helper could be mistaken for the app. Follow the [reply](https://github.com/novotnyllc/railyard/pull/64#discussion_r4125800821), [test for helpers and other users’ processes](https://github.com/novotnyllc/railyard/blob/be23b2014f83a8e28cb0202232247f020def34f0/plugins/railyard/skills/cleanup-codex/scripts/desktop.test.mjs#L875-L884) and [marketplace update to 0.12.4](https://github.com/novotnyllc/marketplace/pull/27). The record shows two distinct reviews and what shipped. It doesn’t measure a reliability improvement. Cleanup now lives in [Agent Utilities](https://github.com/novotnyllc/agent-utilities/tree/main/plugins/agent-utilities/skills/cleanup-codex).

**What did a second review catch?** In a separate [historical comparison on past commits](/delivery/review-bakeoff/), Thermos scored 6.5 of 8 possible points. The Astra High Codex review scored 2 and found a relaunch flaw every other reviewer missed. Each tool ran just once per case. The experiment tested defect detection with older tools, leaving the effect of Persistent mode and the choice of host unmeasured.

### A passing check that protected the wrong rule

While updating these guides, we compared [Railyard’s auto-archive claim](https://github.com/novotnyllc/railyard/blob/0d294eff02b8ca1f1b7d215f36dce8ec7b795744/plugins/railyard/references/worker-surfaces.md#L195-L197) and [the test requiring it](https://github.com/novotnyllc/railyard/blob/0d294eff02b8ca1f1b7d215f36dce8ec7b795744/plugins/railyard/skills/orchestrate/scripts/delivery-contracts.test.mjs#L433) with [Roundhouse’s actual instructions](https://github.com/novotnyllc/roundhouse/blob/8fd2c72c9263de9e09f68568b7b2bca9e5156ad0/plugins/roundhouse/references/codex-remote-control.md#L141-L151). The task should stay resumable. [Railyard #162](https://github.com/novotnyllc/railyard/pull/162) corrected the guide and assertion together. Runtime behavior stayed the same.

The merge left another job open. Railyard needed a manual marketplace update. [Agent Utilities expected an automatic one](https://github.com/novotnyllc/agent-utilities/blob/8b9759d522583800be11ee9621f2b3c79a651a8c/docs/agents/release-coupling.md#L19-L25), but the catalog still pointed to 0.24.3 after its merge. [Marketplace #139](https://github.com/novotnyllc/marketplace/pull/139) published Railyard 0.49.1 and Agent Utilities 0.24.4. Fresh installs in Codex and Claude Code matched the pinned source files. [Check your installation](/start/install/#verify-the-install) separately.

### Five merges, one hold still open

During this documentation release, we tested [Manage’s 0.49.1 checkpoint helper](https://github.com/novotnyllc/railyard/blob/d33407dafd7cf218036d79af678179916f402e6e/plugins/railyard/skills/manage/references/continuity.md#local-fallback) in a temporary private directory using the actual release status. Five PRs had merged and we’d verified the plugin installs. The website still needed browser and Git checks and independent review.

The helper rejected a stale write after the status changed. Releasing and reclaiming the checkpoint preserved its contents. Given only that record and the helper guide, a fresh agent recommended waiting for those checks before publishing.

This was a [handoff exercise](/teams/#pause-and-resume), without a live PM takeover or automatic wake-up. Someone still has to record the right facts and recheck the current state.

The remaining review mattered. In [the actual website change](https://github.com/novotnyllc/railyard/pull/164), a Persistent Codex lead in T3 coordinated native workers. A reviewer found that a recovery example for **one project role** would select **six user-wide installs** in a clean profile. We reproduced the problem, [kept the project and role in both commands](/skills/manage/#install-and-check-roles) and verified only that one role was restored. [The site then deployed](https://github.com/novotnyllc/railyard/actions/runs/52207725495).

**What this shows.** The public record documents specific repairs and the work needed to publish them. These cases don’t compare the same task with and without Railyard, show Manage leading a product through multiple milestones, or establish savings in time or cost.

In your project, try asking for a similar check before authorizing a fix.

```text
Use Railyard to compare our integration guide with the current
upstream contract and our tests. Link the exact revisions.
Which claim could be wrong even if every test passes?
Read only. Stop after reporting findings and uncertainty.
```

## Pick the tool for the job

| When you want… | Start with… |
| --- | --- |
| Parallel investigations and one summary | [Codex subagents](https://developers.openai.com/codex/subagents/). Save a specialist definition to reuse instructions. Each launch still needs the relevant project context. |
| Teammates sharing tasks and messaging one another | [Claude Code agent teams](https://code.claude.com/docs/en/agent-teams). For a recurring prompt in the current session, see [scheduled tasks](https://code.claude.com/docs/en/scheduled-tasks). |
| A workspace for agents across providers | [T3 Code](https://github.com/pingdotgg/t3code/blob/main/docs/user/subagents.md). It hosts clients such as Codex, runs captains across threads, and connects linked machines. [Railyard + T3 Code captains](/teams/t3/) adds automatic specialist recruitment, isolated committed handoffs, and review guardrails. |
| A standing manager with a charter, triggers, crew, wiki and dashboard | [Agentastic managers](https://www.agentastic.dev/docs/features/manager-agents). A remote host can keep working when the Mac disconnects. [Bots](https://www.agentastic.dev/docs/features/bots) keep conversations and can wake for routines. |
| A reviewed change taken through your merge process and checked where people use it | [Railyard delivery](/delivery/lifecycle/). You specify the stop and one owner brings back evidence or a precise blocker. |
| Priorities, decisions and active owners that survive a handoff | [Railyard Manage](/teams/) with a private checkpoint. You direct milestones and decide whether to accept the result. |

If you already have [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin) workflows, keep the stages that work for you. Railyard can use them when requested or required. If you're choosing the environment that coordinates work, also consider [Gas City](https://github.com/gastownhall/gascity). You don’t need to adopt another runtime to try Railyard.

## What keeps working after I leave?

Four independent choices matter.

1. **How far one active agent goes.** [Codex Persistent](https://learn.chatgpt.com/docs/long-running-work) can work through stages and wait for input on supported models. It can consume more tokens. If that solves the problem, start there. A Persistent lead can also work with an ordinary worker. For an iterative assignment, Railyard checks the owner, baseline, feedback, quality target, budget and stopping rule. A long wait alone doesn’t justify Persistent.
2. **Who you would choose next time.** [Standing routing overrides](/teams/) in `~/.config/railyard/routing-override.md` keep personal preferences across sessions. They don’t keep an agent running or retain a conversation.
3. **What the next session knows.** A [Manage checkpoint](/skills/manage/#what-survives-a-handoff) records the outcome, holds, owners, results and remaining work. A successor needs access and a safe transfer.
4. **What can actually wake up.** Your host must provide and authorize that capability. For example, [T3 Workflows in Labs](https://github.com/pingdotgg/t3code/blob/main/docs/user/workflows.md) can save completed script steps across a server restart. An ordinary T3 conversation doesn’t become a workflow just by using Railyard. Railyard installs no always-on scheduler.

Ask for the next trigger before you close the app. If the host can’t wake the work, get a [resume prompt](/teams/#pause-and-resume) and use it explicitly.
