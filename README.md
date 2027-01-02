<img src="docs/assets/railyard.png" alt="Railyard" width="140" align="right"/>

# Railyard

Give one agent responsibility for a change through review, CI and verification where people use it. For an ongoing product, keep the roadmap, active owners and open decisions with an AI product manager. You decide what can ship.

Railyard is a plugin for Codex and Claude Code. Start on one machine.
If your agent already handles the work end to end, keep using it directly.
[Compare native agents, Persistent, T3 Code and Agentastic](https://railyard.express/why-railyard/).

**What changed in real work?** In [#64](https://github.com/novotnyllc/railyard/pull/64),
Railyard’s Thermos review led to a separate restart process. [Copilot spotted](https://github.com/novotnyllc/railyard/pull/64#discussion_r4125415346)
that a helper could fool that process. The repair and [regression test](https://github.com/novotnyllc/railyard/blob/be23b2014f83a8e28cb0202232247f020def34f0/plugins/railyard/skills/cleanup-codex/scripts/desktop.test.mjs#L875-L884)
shipped in [0.12.4](https://github.com/novotnyllc/marketplace/pull/27).
That skill now lives in [Agent Utilities](https://github.com/novotnyllc/agent-utilities).

[Install](#install-and-try-it) · [Read-only first task](https://railyard.express/start/) · [Verify delivery](https://railyard.express/delivery/lifecycle/) · [Direct a team](https://railyard.express/teams/) · [Teams in T3](https://railyard.express/teams/t3/)

## Install and try it

Use Node 24 and your client’s plugin manager. Add the marketplace once.

**Codex**

```sh
codex plugin marketplace add novotnyllc/marketplace
codex plugin add railyard@novotnyllc
codex plugin list --marketplace novotnyllc --json
```

**Claude Code**

```sh
claude plugin marketplace add novotnyllc/marketplace
claude plugin install railyard@novotnyllc
claude plugin list
```

Confirm Railyard is enabled. Set your client’s permissions to read-only
and start a fresh chat in your repository.

```text
Use Railyard’s Orchestrate skill to assign a worker to find this repository’s pull request checks. Show the workflow files and the commands I can run locally. Flag anything that needs a service or another machine. Read only. Don’t edit files or run the checks.
```

Expect commands and file references, or an explanation of what’s missing.
[Setup](https://railyard.express/skills/setup/) installs and verifies
[Ponytail](https://github.com/DietrichGebert/ponytail) when you authorize
dependency setup. Railyard applies Ultra for plans, design and scope review,
then Full for agreed changes and checks. This works at any model effort,
including Persistent, without changing personal defaults.
Add [Roundhouse](https://railyard.express/roundhouse/)
when you want to inventory machines or check which host can run a task.

Try the [public checkout](https://railyard.express/start/#try-railyard-in-a-repository)
to compare the answer with a real validation workflow. See [installation
and compatibility](https://railyard.express/start/install/) for Antigravity,
T3 Code and platform limits.

## Decide what to hand over

Use `$railyard:orchestrate` in Codex or `/railyard:orchestrate` in Claude Code
for coordinated work or authorized delivery. You don’t need a plan file.
For advice without starting work, ask [Recommend](https://railyard.express/skills/recommend/).

```text
$railyard:recommend How should I investigate lost webhook orders
and check for duplicates? Give me a model, effort and a prompt.
```

For one product initiative, [Manage](https://railyard.express/skills/manage/)
keeps ownership in the current conversation. Give it a decision and a limit.

```text
$railyard:manage Plan how to recover orders after receiver outages.
Compare replay with manual review. Have a fresh reviewer challenge
the proposal. Save a private checkpoint. Planning only. Bring the
decision back to me. No code edits, replay or customer contact.
```

To try [Small and Product teams](https://railyard.express/teams/#preview-a-team)
first, use a separate preview. In Claude Code substitute `/railyard:manage`.

```text
$railyard:manage Show recommended teams for this project. Include effective
models, effort, backups and gaps. Do not save or launch anything.
```

For project defaults, [save only the roles you want](https://railyard.express/skills/config/).
For an existing initiative, resume the original PM and reconcile work before
starting more. In [T3 Code](https://railyard.express/teams/t3/), distinguish
the current client’s subagents from T3-owned children. Only host evidence
can confirm the settings that ran. A saved checkpoint can't wake an app.

**Using a T3 Captain?** Choose **Make captain** in T3 Code where available.
Teams are optional. T3 can disable plugins for Codex captains. For
suggestions, [set up captain instructions](plugins/railyard/skills/setup/SKILL.md#t3-captain-teams)
once in the captain's active `AGENTS.md` and start a fresh thread.
The project thread doing the lookup needs Railyard. Ask “Which Railyard
teams are available here and what does each do?” or “Delegate directly
without a team.”
Try “Use my saved Railyard team to investigate dropped orders. Have a fresh
reviewer check the proposal. Planning only.” A project thread checks the
team settings. The Captain assigns the needed roles through T3 and brings
back one linked result. See [Captain teams](https://railyard.express/teams/t3/#use-a-t3-captain).

Use the [nine specialists](plugins/railyard/references/specialists.md)
individually or through Manage. Bring in a Product Designer for interactions
and prototypes, a Security Engineer for requirements or an independent
assessment, or a Reverse Engineer to explain changes between releases.
Claude Code bundles the agents. For
standalone Codex roles, ask Orchestrate for Setup after an install or
upgrade. That step requires Python 3.11+ on POSIX.
[Verify discovery and activation](https://railyard.express/skills/manage/#install-and-check-roles).

<details>
<summary>Team setup, changes and resume prompts</summary>

Use one request at a time in Codex. The first saves preferences and
starts planning. The next examples change local project settings.
Check the effective roles after every edit.

```text
$railyard:manage Start a small team for this project. Use Neon High to coordinate, Opus Medium to implement, Astra High for independent review. Save these preferences for this project. First outcome is a reviewed design for resumable imports. Planning only.
```

```text
$railyard:manage Use the product team here. Add an archive engineer using Opus Medium with Astra High as backup. Save for this project. Setup only.
```

| Intent | Request |
| --- | --- |
| Change a backup | `$railyard:manage Set the archive engineer backup to Neon High for this project.` |
| Disable that backup | `Clear that backup.` |
| Remove the specialized role | `Remove the archive engineer from this project.` |
| Set one role | `$railyard:manage Change only research workers to Neon High for this project.` |
| Restore inheritance | `$railyard:manage Remove the research worker override and show the effective team.` |
| Include in a single assignment before launch | `$railyard:manage Use Astra High for this implementation only.` |
| Resume with the same PM | `$railyard:manage Resume this initiative and show owners, work in flight and blockers.` |

[Refresh recommendations](plugins/railyard/references/recommendations.md)
separately. Preview the changes before choosing what to save.

```text
$railyard:manage Refresh model recommendations for parametric CAD and engineering coordination using the last 30 days. Show what changed and why.
```

</details>

## Worker selection

Give Orchestrate the outputs and checks. It groups related work, reserves
capacity for decisions and independent reviews, and compares the effort
needed to finish. A worker can hand off remaining work at a checkpoint
when the task changes. [See an example](plugins/railyard/references/native-selection.md).

Codex uses its native model list automatically. Claude Code and
Antigravity use the same task and effort rules with their own launch tools.
Any authorized lead can select eligible workers. For an iterative goal with
feedback and a stopping rule, [consider Persistent for the owner](https://railyard.express/skills/orchestrate/#when-to-use-persistent-effort).
[Refresh scoped model advice](https://railyard.express/skills/recommend/#refresh-evidence-on-request)
when you need newer evidence. Preview before saving and inspect sources
or roll back the last refresh independently of plugin updates.

## Choose where to stop

| Ask in chat | Expected result |
| --- | --- |
| Plan a fix for dropped webhook retries. | A plan you can review before any edits. |
| Fix the retry bug and add a regression test. Local only. | Local edits and test results, with no push. |
| Fix the bug and open a PR. PR only, no merge. | A ready PR protected against automatic merge, or a blocker if protection cannot be guaranteed. |
| Fix dropped retries and verify the worker after deployment. | The merged change, checks and evidence from the deployed worker, or the specific blocker. |

By default (`railyard.merge` unset or `manual`), a plain implementation, fix, or open-PR request opens a ready PR, settles required checks and automated reviews, resolves valid findings, prevents automatic landing, and hands back for merge approval. Set `railyard.merge` to `auto` (globally or per repository) or explicitly ask to merge to continue through confirmed merge, any required release or deployment, and verification where the change is used. Required approvals and repository holds still apply. [Walk through a first delivery](https://railyard.express/start/first-delivery/)

## Execute a plan in Codex

Say **“Execute this plan”** in the planning chat or start a new chat with:

```text
$railyard:orchestrate docs/plans/my-plan.md
```

The chat coordinates native subagents, gives concurrent writers separate
worktrees and branches, and assigns integration to a worker. Independent units
can run in parallel even when they ship in one PR. You can still specify
a narrower endpoint such as “local only”. Planning and review alone leave
the plan unexecuted.

## One coordinator, different implementers

Describe the outcome in your Codex or Claude Code chat. For example, “Fix
retries and show a useful CLI error when they run out.” Orchestrate assigns
a worker who uses Deliver for the requested shipping endpoint. The worker
uses native tools by default. Compound Engineering (CE) applies only when you ask for it or the repository requires it. CE Work defaults to the current harness.

Use native workers within the current harness. An authorized worker can use
another harness’s CLI. This applies at every depth, including reviews and
remote work. Report any missing native capability before launch. See the
[harness rules](plugins/railyard/references/worker-surfaces.md#harness-boundary)
for the one exception, Daybreak Blue work you explicitly request.

CE Work uses one external engine per run. The coordinator can give separate
assignments to different engines and isolate concurrent writers. For Groq-hosted
models, use the OpenCode route with a configured `groq/<model-id>`.
[Groq's OpenCode guide](https://console.groq.com/docs/coding-with-groq/opencode)

Set standing implementer preferences in the repository’s
`.compound-engineering/config.yaml` or override them for your checkout in
`.compound-engineering/config.local.yaml`. You can also name an implementer in
the chat. Use an installed, authenticated
engine. If authorship is a requirement, enforce it when selecting the
engine and verify the actual author in CE’s run record before
accepting the result. CE can fall back to the current host even in
`require` mode. See the
[CE implementation routing guide](https://everyinc.github.io/compound-engineering-plugin/guides/configuration/#implementation-routing).

Orchestrate selects authorized fleet placement when it helps a stage.
Roundhouse verifies the candidate's readiness. Routine work and explicit
local-only requests stay local.

## What's inside

| Track | Skills |
| --- | --- |
| Setup & health | `setup` — inspect and configure relevant prerequisites; `doctor` — diagnose drift and verify authorized fixes; `config` — per-repository settings |
| Product management | `manage` — maintain priorities, decisions, evidence and continuity across assignments |
| Advice | `recommend` — suggest a model, effort and prompt without starting work |
| Coordination | `orchestrate` — coordinate workers and PR lanes, and arrange authorized fleet placement |
| Delivery | `deliver` — complete the assigned shipping lane to the authorized endpoint |
| Specialist review | `thermos`, `thermo-nuclear-review`, `thermo-nuclear-code-quality-review` — when their perspective is useful |

## Compound Engineering workflows

Native tools are the default for delivery, including Git and the forge CLI for PR creation, feedback, and CI, with one delivery owner. In [T3](https://railyard.express/teams/t3/#know-who-launches-a-worker), the PM uses host tools directly for host-only actions such as PR watches. PRs open ready for review and never as drafts. Railyard uses the external
[Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin)
plugin (3.38.2 or newer) for `ce-*` workflows only when you request them or the repository requires them. An active CE watcher is preserved. Use the
repository's merge process and confirm the PR landed. Railyard's startup hook
loads intake and publication guidance. Configure required merge checks and
default-branch push restrictions in the repository host.

Railyard defaults to one independent review of the cumulative change before
the first push, then focused review of subsequent repairs and their affected
behavior. Repeat broad review when design or risk changes materially or prior
coverage is uncertain. Checks and the optional full level remain available.
Startup performs no dependency bootstrap. Install CE through the plugin manager
when you request or need it:

```sh
claude plugin marketplace add EveryInc/compound-engineering-plugin
claude plugin install compound-engineering@compound-engineering-plugin
```

## Per-repository settings

Each repository can tune Railyard in its own git config, so the settings cover
every worktree, are never committed, and don't follow a clone. Ask Orchestrate to show the effective settings or set the review level for
this repository. The assigned `railyard:config` worker reports the result.
You can also set the values directly inside the repository.

```sh
git config railyard.off "$(git rev-parse --path-format=absolute --git-common-dir)"   # off; --unset railyard.off for on
git config railyard.review light     # full | light | checks
git config railyard.merge manual     # manual | auto
```

| Setting | Effect |
| --- | --- |
| `off` | The startup guide stands down for the repository and all its worktrees. A copy or move comes back on; submodules are configured separately. |
| `review` | `light` (default) runs repository checks, one independent whole-change review before the first push, and focused review of later repairs. `full` uses Thermos and Codex review and records formal evidence on every push. `checks` runs repository checks only where project policy allows. |
| `merge` | `manual` (default) opens a ready PR, settles required checks and automated reviews, resolves valid findings, prevents automatic landing, and hands back for merge approval unless merge was explicitly requested. `auto` merges through the repository's normal process once required checks and automated reviews settle and valid findings are resolved, while honoring holds, stops, branch protection, and required human approvals. |

Set personal defaults with `git config --global railyard.review light` and
`git config --global railyard.merge auto`. A repository's own value wins, and
`review reset` or `merge reset` removes a local override.

Railyard 0.15 retires the startup nudge (`railyard.ce`), shell merge guard
(`railyard.mergeGate`, `railyard.guardDefaultBranchPush`), and run log. Use
Orchestrate to assign a configuration worker to opt a repository and its worktrees out of startup
guidance. Keep narrower publication or merge approval rules in the
repository's instructions.

Oracle and macOS Codex recovery moved to [Agent Utilities](https://github.com/novotnyllc/agent-utilities).
Use `agent-utilities:oracle` and `agent-utilities:cleanup-codex`.

Native subagents are
the default for assigned local work; user-visible tasks go only to
destinations the owner permits.

### T3 thread settlement

Railyard leaves captains and their workers open. These checks apply to
ordinary top-level threads.

Railyard never suggests settling a thread at task end. When ongoing related
work spans milestones or decisions, it suggests Manage once per initiative at a
natural pause with a copyable command for the current client (`$railyard:manage`
in Codex or `/railyard:manage` in Claude Code) and the actual scope:

```text
$railyard:manage Use this chat as the standing PM for imports. Reconcile decisions, open commitments and deferred ideas. Recommend a team. Do not start new assignments yet.
```

T3 independently auto-settles threads using its own inactivity and PR settings,
and users can choose `Auto-settle behavior` → `Never` on PM chats. Railyard
never modifies T3 settings. By default, a user-facing top-level T3 thread
auto-settles only for a clearly bounded, fully verified task whose result finishes
the whole purpose, with nothing needing user attention. A self-contained
objective check (even phrased as a question), implementation or delivery can
qualify without confirmation.

Before any guard check, ordinary conversational Q&A, advice, coaching/preparation,
exploring choices, working through something difficult and collaborative iteration
stay open after a useful answer, draft or completed edit, even with no explicit
next step or pending tool/approval. Preserve an established continuing purpose
across pivots and compaction until the user signals it is finished or transferred.
Never prompt for closure. Already concluded discussion need not veto later
standalone work.

All safeguards must pass, and the trusted installed plugin's `scripts/t3-settle-check.mjs`
returns `clear` immediately before settlement. This read-only check looks up
only the current thread's metadata in T3's local `statev2.sqlite` database.
If the check fails or T3's storage format is unsupported, the thread stays
open silently. Standing PM threads, unresolved commitments, pending decisions,
open PRs, watches, background work, pins, snooze and `Never` also keep it open.

A fresh `clear` means only no local veto.
Only after the whole purpose is complete and all safeguards pass does the
top-level T3 thread call
`t3_thread_organize({action:"settle"})` once as its last tool call before the
final reply. Inability to settle leaves the thread open silently and never fails
a completed task.

## The family

[Roundhouse](https://github.com/novotnyllc/roundhouse) handles inventory,
machine readiness, and optional fleet sync. See [how Railyard places a build](https://railyard.express/what-it-does/run-work-on-another-machine/)
or [inspect your first machine](https://railyard.express/start/first-machine/).
For repository boundaries and checks, see [AGENTS.md](AGENTS.md).

## License

MIT — see [LICENSE](LICENSE).

The Thermos review skills adapt material from `cursor/plugins` (MIT).
Copyright notices are preserved in [LICENSE](LICENSE) and the incorporations are
itemized in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
