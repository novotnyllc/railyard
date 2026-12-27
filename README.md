<img src="docs/assets/railyard.png" alt="Railyard" width="140" align="right"/>

# Railyard

In Codex, use `$railyard:orchestrate <outcome>`. In Claude Code, use
`/railyard:orchestrate <outcome>`. A plan file is optional.

For ongoing product ownership, start [Manage](https://railyard.express/skills/manage/)
with `$railyard:manage` in Codex or `/railyard:manage` in Claude Code.
Give it a brief or an existing initiative and the limits of your approval.
The current chat acts as Principal Product Manager.

```text
$railyard:manage Take over the offline editing initiative. Read the product
brief and backlog. Identify the next milestone, propose acceptance checks,
and save a private handoff. Planning only.
```

In T3, choose the lead in the model picker for a new effort. Resume the
current PM for existing work. Try one of these [team requests](plugins/railyard/skills/manage/SKILL.md#teams)
in the same composer. Preview and setup alone start no workers. For Neon
choose regular Gemini Neon, never the bundled Orchestrator preset.
Check [T3 launch support](plugins/railyard/references/t3.md) before
dispatch. A model in the picker may lack the options or runtime evidence
an assignment needs. Ask Manage to report current owners, verified settings,
unconfirmed work and the next step. Keep the PM and initiative checkpoint
when changing workers.

```text
$railyard:manage Show recommended teams for this project and what would run here.
$railyard:manage Start a small team for this project. Use Neon High to coordinate, Opus Medium to implement, Astra High for independent review. Save these preferences for this project. First outcome is a reviewed design for resumable imports. Planning only.
$railyard:manage Use the product team here. Add an archive engineer using Opus Medium with Astra High as backup. Save for this project.
$railyard:manage Set the archive engineer backup to Neon High for this project.
Clear that backup.
Remove the archive engineer from this project.
$railyard:manage Change only research workers to Neon High for this project.
$railyard:manage Remove the research worker override and show the effective team.
$railyard:manage Use Astra High for this implementation only.
$railyard:manage Resume this initiative and show owners, work in flight and blockers.
```

[Refresh recommendations](plugins/railyard/references/recommendations.md)
independently of plugin releases. Preview first, then ask to save the
scopes you want. You can inspect the sources and revert the last refresh.

```text
$railyard:manage Refresh model recommendations for parametric CAD and engineering coordination using the last 30 days. Show what changed and why.
```

Use the [six specialists](plugins/railyard/references/specialists.md)
individually in Orchestrate as well. Claude Code bundles them with the
plugin. For standalone Codex agents, use Python 3.11+ on POSIX and authorize
`$railyard:setup` to sync them after installation or upgrade.
[Check role versions and local overrides](https://railyard.express/skills/manage/#install-and-check-roles).

To get a model, effort and copyable prompt without starting work, try
`$railyard:recommend Brainstorm ways to recover dropped webhook retries.`
In Claude Code, use `/railyard:recommend`. Recommend uses the same launch
check as Orchestrate and stops even when your settings already fit.

Ask “Which models and efforts can I use here?” in any supported client.
[Model discovery](plugins/railyard/references/worker-surfaces.md#model-discovery)
uses the current client and provider catalogs without a personal model list
or an extra setup step. Name a specific model and any required access
program for an individual review. Other reviews still default to Astra 6.3.
The same independence, authorization and verification gates apply.

Keep a suitable lead for routine work. For example, **Gemini 4 Neon High**
can coordinate a rebase through delivery in Antigravity. When choosing Astra,
use **Medium** for routine work, **High** for complex coordination and **Persistent** for
a supervised run when each worker's results determine what to assign next.
If only one worker iterates, keep the lead bounded.
[How effort changes work](https://railyard.express/skills/orchestrate/#when-to-use-persistent-effort)

Everyday questions and quick standalone tasks stay in chat. Use **Orchestrate** for
long or complex work, coordination, and repository delivery. You can also
request it explicitly for a small task. The current chat reports what the
workers verified and flags any blocked assignments.

[Get started](https://railyard.express/start/) · [Examples](https://railyard.express/what-it-does/) · [Skills](https://railyard.express/skills/)

## Install and try it

With Node available, use your harness’s plugin manager.

**Codex**

```sh
codex plugin marketplace add novotnyllc/marketplace
codex plugin add railyard@novotnyllc
codex plugin list --json
```

**Claude Code**

```sh
claude plugin marketplace add novotnyllc/marketplace
claude plugin install railyard@novotnyllc
claude plugin list
```

Confirm Railyard is enabled. In a fresh chat in your repository, try a
read-only request. To test delegation, ask Orchestrate explicitly.

```text
$railyard:orchestrate Show me which checks run on a pull request and how to run them locally.
Cite the files you used. Don’t change anything.
```

Expect commands and file references, or an explanation of what’s missing.
[Setup](https://railyard.express/skills/setup/) installs and verifies
[Ponytail](https://github.com/DietrichGebert/ponytail) when you authorize
dependency setup. Railyard applies Ultra for plans, design and scope review,
then Full for agreed changes and checks. This works at any model effort,
including Persistent, without changing personal defaults.
Add [Roundhouse](https://railyard.express/roundhouse/)
when you want to inventory machines or check which host can run a task.

## Worker selection

Give Orchestrate the outputs and checks. It groups related work, reserves
capacity for decisions and independent reviews, and compares the effort
needed to finish. A worker can hand off remaining work at a checkpoint
when the task changes. [See an example](plugins/railyard/references/native-selection.md).

Codex uses its native model list automatically. Claude Code and
Antigravity use the same task and effort rules with their own launch tools.

## Choose where to stop

| Ask in chat | Expected result |
| --- | --- |
| Plan a fix for dropped webhook retries. | A plan you can review before any edits. |
| Fix the retry bug and add a regression test. Local only. | Local edits and test results, with no push. |
| Fix the bug and open a PR. PR only, no merge. | A ready PR protected against automatic merge, or a blocker if protection cannot be guaranteed. |
| Fix dropped retries and verify the worker after deployment. | The merged change, checks and evidence from the deployed worker, or the specific blocker. |

For authorized repository work, a plain implementation, fix, or open-PR
request includes review, CI, confirmed merge, any required release or
deployment, and verification where the change is used. Required approvals
and repository holds still apply. [Walk through a first delivery](https://railyard.express/start/first-delivery/)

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

Native tools are the default for delivery, including Git and the forge CLI for PR creation, feedback, and CI, with one delivery owner. PRs open ready for review and never as drafts. Railyard uses the external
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
```

| Setting | Effect |
| --- | --- |
| `off` | The startup guide stands down for the repository and all its worktrees. A copy or move comes back on; submodules are configured separately. |
| `review` | `light` (default) runs repository checks, one independent whole-change review before the first push, and focused review of later repairs. `full` uses Thermos and Codex review and records formal evidence on every push. `checks` runs repository checks only where project policy allows. |

Set a personal review default with `git config --global railyard.review light`.
A repository's own value wins.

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
