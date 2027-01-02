---
layout: default
title: Manage
parent: Skills
nav_order: 1
---

# Manage

Use Manage when you want one conversation to take responsibility for a product
initiative across milestones. You set direction and approval boundaries. The
Principal Product Manager maintains priorities and acceptance criteria, assigns
work through [Orchestrate](/skills/orchestrate/) and follows authorized
[delivery](/skills/deliver/) through verification.

For [a team walkthrough](/teams/), start with an outcome and recruit specialist roles as needed. In T3 Code, pair Railyard with a [T3 Code captain](/teams/t3/).

## Start or resume

Use `$railyard:manage` in Codex or `/railyard:manage` in Claude Code.
In Antigravity check the installed skill list for `/manage`.
Give the PM a brief, existing tracker or handoff, and the permitted scope.

```text
$railyard:manage Take over offline editing from the brief and issue tracker.
Make it safe to edit on a train and reconnect without losing work.
Prioritize the backlog, propose a first milestone and save a private
checkpoint. Planning only. Bring any storage format decision to me.
```

A useful first response explains the next decision and what the team can do
while it waits. Here, the PM could commission research on interrupted edits
and ask an architect to compare conflict handling. Before proposing acceptance,
have someone independent try editing offline, reconnecting after a conflicting
change and recovering both versions. Keep any untested cases visible.

In the same conversation you can pause, stop, change priorities or record
a decision. To move the work, ask for a handoff, then open a fresh conversation
with access to the same project and checkpoint. Have the previous PM stop its
wakes and release its claim first.

```text
/railyard:manage Resume offline editing from the private handoff.
Reconcile active owners and results. Keep the storage decision on hold.
Continue the approved research and tell me what changed.
```

## Choose a specialist

Use any role on a bounded assignment without starting Manage. For example,
ask Orchestrate to assign the Principal Architect to compare two sync
protocols and return a recommendation without changing files.

| Role | Agent name | Typical result |
| --- | --- | --- |
| Principal Product Manager | `railyard-product-manager` | A prioritized milestone and decision brief |
| Product Research and Experience Lead | `railyard-product-researcher` | Evidence of user needs and gaps in a journey |
| Product Designer | `railyard-product-designer` | Accessible flows, visual states, prototypes and implementation checks |
| Security Engineer | `railyard-security-engineer` | Defensive requirements or a fresh, findings-only assessment |
| Reverse Engineer | `railyard-reverse-engineer` | Behavior evidence for interoperability, release differences and crashes |
| Principal Architect | `railyard-architect` | Alternatives, interface choices and tradeoffs |
| Engineering Lead | `railyard-engineering-lead` | Dependencies, work boundaries and integration order |
| Software Engineer | `railyard-engineer` | A tested change and verification results |
| Independent Quality Lead | `railyard-quality-lead` | An independent verdict with evidence and limits |
| Technical Writer | `railyard-technical-writer` | User-facing guides, READMEs, API/CLI references, migration notes, and accessible doc reviews |
| DevOps Engineer | `railyard-devops-engineer` | CI/CD pipelines, build caching, deterministic builds, release automation, OIDC publishing, and provenance |
| Accessibility Specialist | `railyard-accessibility-specialist` | Conditional assistive-tech, keyboard/focus, platform-semantics, game, and WCAG verification on complex public UIs |

All twelve specialists are recruited on demand. For example, ask for
`designer` to prototype an import failure and recovery, `technical-writer` for
user-facing docs or migration notes, `devops-engineer` for CI caching or OIDC
publishing (handing trust/OIDC/signing/permission changes to a fresh Security
Engineer), `accessibility-specialist` conditionally for complex public UIs or
games, `security` to specify who can reopen an import, and a fresh Security
Engineer to check the result. Use the Reverse Engineer to compare behavior
across authorized builds. General investigations can still use research or
engineering. User-facing UIs and docs follow system-default light/dark mode
(`prefers-color-scheme` / native OS theme) and 3-tier proportional accessibility
(basic hygiene on quick demos, built-in baseline on public products, and
conditional Accessibility Specialist coverage on complex public UIs).

Use Impeccable when available for relevant design, implementation and
assessment within existing permissions. Use live REA workflows when available
for authorized analysis. In clean-room work give the fresh builder only the
checked behavior specification.

Each role has its own version. A delegated PM reports to the invoking
conversation. An implementer cannot give the independent verdict on their
own work. You retain milestone acceptance.

## Install and check roles

Claude Code discovers plugin agents by qualified name, such as
`railyard:railyard-architect`. Antigravity converts the Claude plugin at
install. Check for the raw agent name in the installed client. OpenCode
workers can receive the same role instructions in an authorized brief.

For Codex, install Railyard through the [marketplace](/start/install/),
then ask Orchestrate for Setup after installation and upgrades. Request
Doctor for version checks or authorized repairs. Standalone agent sync
requires Python 3.11+ on POSIX.

```text
$railyard:orchestrate Have Setup preview the twelve standalone Codex
roles for this project. Show existing overrides and any conflicts.
Do not install anything yet.
```

```text
$railyard:orchestrate Have Setup sync the reviewed Codex roles for
this project only. Have Doctor check the installed versions.
```

Project installs use `.codex/agents/`. The default is the `agents/`
directory in `CODEX_HOME`, normally `~/.codex/agents/`.

For direct use, set `PLUGIN_ROOT` to the currently installed Railyard
plugin directory. Use canonical paths without symlinks for the checkout and
Codex home. You can check a directory’s physical path with `pwd -P`.
From the target Git checkout, preview the **project-only** changes first.

```sh
python3 -I "$PLUGIN_ROOT/scripts/agents.py" sync --project --dry-run
```

Review the paths, overrides and conflicts. Only if you approve this project installation, run the sync.

```sh
python3 -I "$PLUGIN_ROOT/scripts/agents.py" sync --project
```

Stop on failure. Check the installed versions separately.

```sh
python3 -I "$PLUGIN_ROOT/scripts/agents.py" check --project
```

For a **user-wide** install, omit `--project` from the preview, sync and check. Review that wider preview before authorizing any write.

To inspect removal of just one project role, use a separate preview.

```sh
python3 -I "$PLUGIN_ROOT/scripts/agents.py" remove --project --role railyard-architect --dry-run
```

Review the removal preview before dropping `--dry-run` to uninstall.
The installer preserves local modifications, newer definitions and name
collisions. Project sync also avoids masking a newer or customized
inherited role. Unresolved configuration references block changes.

If removal reports an interrupted role, keep **both** the project and role
on the recovery preview. Omitting them would target all user-wide roles.

```sh
python3 -I "$PLUGIN_ROOT/scripts/agents.py" sync --project --role railyard-architect --dry-run
```

Stop if the preview fails or proposes anything unexpected. For a known
original, approve recovery and any listed update before running the sync.

```sh
python3 -I "$PLUGIN_ROOT/scripts/agents.py" sync --project --role railyard-architect
```

Once the sync succeeds, repeat the project removal preview above.

Start a fresh session or use the client's supported reload. Check which
definition the client discovered, then confirm the role actually ran on an
assignment. When a launcher cannot select a role, Railyard can supply its
instructions to a separate worker if the assignment allows it. This does
not prove native activation. Resolve any override conflict first.

## What survives a handoff

Manage prefers an existing tracker with exclusive ownership and revision
checks. Its local fallback requires Node 24 on POSIX, private permissions,
hard links and atomic rename. Linked Git worktrees share a Markdown
checkpoint under `railyard/manage/` inside the common Git directory.
For a non-Git project, agree on an existing private directory outside
tracked content and pass `--dir /absolute/private/directory` every time.
A separate clone or machine needs authorized access to the current state.
See the [checkpoint commands](https://github.com/novotnyllc/railyard/blob/main/plugins/railyard/skills/manage/references/continuity.md#local-fallback).

The PM records ownership before dispatch and reconciles in-flight work
after interruptions. A stale wake or uncertain launch requires checking the
original assignment before another worker can start. After compaction or
a session change the PM reloads decisions, evidence and remaining limits,
then requests only the missing context.

Live Codex sessions receive worker results. Claude Code can notify the
top-level session about background work. An authorized Antigravity Swarm
can wait for board updates. Other workers report through their launcher.
A saved checkpoint cannot wake a stopped application. Scheduled continuation
depends on an authorized client wake that can resume the right conversation.
Railyard installs no scheduler. After a restart, resume explicitly unless
that wake has been verified.
