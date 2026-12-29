# Client tools

Use only the relevant row of each table. Apply the shared
[host protocol](provider-task-routing.md#host-protocol) on every client.

## Harness boundary

At every depth identify the current harness and the actual launcher before
discovery, dispatch, resume or retry. For the same harness require native
delegation. Never shell out to yourself, including via scripts, wrappers, ACP,
SSH or another account. A different model or provider changes nothing.
Check every nested launch separately. Block unknown launchers and report
missing native settings or permissions. Never fall back to self-launch.
The only exception is Daybreak Blue work that the original user requested,
through the exact command in [Blue launch](#blue-launch).

For host-directed [T3 delegation](t3.md), keep this boundary. T3 owns
the child. Never invoke a local harness to simulate delegation.

| Current harness | Native delegation | Forbidden self-launch |
| --- | --- | --- |
| Codex | `spawn_agent` | `codex exec` |
| Claude Code | `Agent` | `claude -p` |
| Antigravity | Authorized Swarm | `agy -p` |
| OpenCode worker | Verified native tools | `opencode run` |

Use authorized CLIs for **other** harnesses, including from Antigravity
to Codex, Claude Code or OpenCode. Check the actual route, access, data
and model requirements first. Pass this rule to every helper.

## Model discovery

For a listing or availability question, answer directly from current metadata.
Give exact model IDs, supported efforts and any requested program status by
surface. Apply the [harness boundary](#harness-boundary) first. Use live native
metadata for your own harness. Never launch your own app server or a test worker
for discovery. State gaps.
For [OpenCodex](provider-task-routing.md#launch-evidence) check the
provider pool only. Never consult individual logins or organizations.

- Check the destination's [native worker catalog](#launch) or
  [CLI and provider catalog](../skills/orchestrate/references/cli-workers-and-lanes.md#resolve-current-slugs).
  The lead picker, native agents and CLI can expose different models.
  Keep provider prefixes and resolve aliases only with a verified mapping.
- Check [access programs](../skills/orchestrate/references/cli-workers-and-lanes.md#access-programs)
  separately. On a provider, pool, direct account, workspace, session or hardware token
  change, discard both positive and negative results and refresh the affected
  listing. Treat stale, partial or conflicting evidence as unknown.
- Before dispatch, intersect verified launch settings with user pins and
  [role requirements](agent-coordination.md#model-and-effort). If they conflict
  or cannot be verified, report the blocker. Never silently substitute a model,
  effort, program or role.

### Full Codex catalog

`list_agent_models` is a shortlist of picker-visible models, not an allowlist.
`spawn_agent` accepts any exact ID in the active catalog unless its
`multi_agent_version` is `disabled`. When a wanted ID is missing or a Blue
request leaves the model open, read the full catalog once. Use the active
host's own executable and Codex home. This administrative read starts no
turn. Run it from Orchestrate's scripts directory.

```sh
codex debug models 2>/dev/null | node catalog.mjs codex
```

Bare IDs belong to `openai`. Replace the shortlist with the full listing.
Limit the provider argument to requests already restricted to it.
Pass `models` unchanged to [compact selection](adaptive-host.md#choice-evidence).
Never merge
listings or read another installation's catalog. A `hidden` row needs an exact
model pin or an open Blue request. Reserved rows always need the pin.

## Launch

Apply the [harness boundary](#harness-boundary) to every row, including
reviewers. For a read-only Codex agent reviewer use an independent native
agent inside Codex. From another harness only, use the authorized
[read-only CLI invocation](../skills/orchestrate/references/cli-workers-and-lanes.md#invocation-hygiene).
For delegated Blue work inside Codex follow [Blue launch](#blue-launch).
Block a required pass if independence, access or settings cannot be enforced.

| Client | Metadata request | Assignment |
| --- | --- | --- |
| Codex | `list_agent_models` and active launch schema | `spawn_agent` or active equivalent with returned `fork_turns`, `model` and `reasoning_effort` |
| Claude Code | Current session catalog and `Agent` schema | `Agent` with returned `model` and `effort` when supported |
| Authorized Antigravity Swarm | `swarm(action="models", all=True)` and board schema | `swarm(action="add", model=...)` only for a verified fixed effort encoded by the serving model, with the required board fields and [Swarm safeguards](../skills/orchestrate/references/antigravity-swarm.md) |

For fresh automatic Codex or Claude workers follow the [managed launch](native-selection.md#native-call).
Keep the marker and returned arguments together. Use the
[trusted host projection](adaptive-host.md#transport) for any operation
or transport restriction. An interactive listing alone cannot establish
unattended access. Recheck the actual destination before disclosure. Verify [bound launches](worker-inputs.md#verification) against runtime receipts.
Check the live schema. Fixed modes omit effort. If Codex forks inherit both settings,
use `fork_turns="none"` with explicit model and effort for a different model or
effort where permitted. Full-history forks omit overrides.

For authorized [CLI workers](../skills/orchestrate/references/cli-workers-and-lanes.md)
or [CE](../skills/deliver/references/ce-call-adapter.md#machine-local-stage-routing)
map settings to verified launch parameters. Stop on unsupported fields.
Keep wrappers and engines separate.

### Blue launch

For delegated [Blue work](worker-inputs.md#blue-review) inside Codex supply verified routes.
The router chooses the model first, then the first eligible launcher below.

1. **Subagent.** Add `program:"daybreak_blue"` to a `spawn_agent` route only when
   the active turn runs Blue and the host confirms that a child on that model
   inherits it. The tool has no program argument. A model name, catalog entry
   or `daybreakEnabled` setting is not proof. For a review also set
   `sandbox:"read-only"` in a read-only session or `isolated:true` for a separate
   copy without publishing credentials. Otherwise the router uses the CLI.
2. **Codex CLI.** Confirm that `codex exec --help` on the active host's executable
   lists `--cyber-access-program`. Supply an explicit `cli` route with
   `tool:"codex"`, `program:"daybreak_blue"`, `proof:"guarantee"` and `sandbox` set
   to the session's approved `read-only` or `workspace-write` mode. Pass the
   returned `args` to the [documented command](../skills/orchestrate/references/cli-workers-and-lanes.md#access-programs).
   Reviews and other tasks without write effects always return `read-only`. The
   command uses the configured provider, including a gateway. Add no provider
   override, bypass flag or wider access. Request any required approval.
3. **User handoff.** Include the ordinary `spawn_agent` routes. If nothing can
   enforce Blue, selection blocks with `unsupported-native-program`. Once
   inputs and writers are clear it adds a `handoff`. It grants no access beyond the task. Give the user its exact model
   and effort with a self-contained prompt. Ask them to open a fresh Codex chat, turn Daybreak on in the model
   menu below the composer, select the model and check both before sending. If
   `hidden` is set, say that the menu may omit the model. An authorized thread
   tool can do this only if its live schema sets Blue on the first turn.

After a confirmed non-start, record the attempt and select again. Stop on a
refusal, denied approval or unknown outcome. Never report a Standard run as
Blue or fall back to OCX.

## Tool behavior

Delegation is hub-and-spoke by default: workers message only the coordinator.
Forbid peer-to-peer `send_message` unless the coordinator explicitly authorizes
a direct checkpoint transfer or named peer unblock in the brief (single payload,
zero acknowledgments). Brief each worker to deliver completion results in its
final return message rather than mid-run status sends; reserve mid-run
interrupts for actionable blockers, safety issues, authority changes, requested
updates or a coordinator-designated peer unblock. Coordinators batch pending
follow-ups to the same worker into one turn and suppress standalone
acknowledgments, duplicate relays and status requests when the host already
delivers results.

Prefer completion events and synchronous command completion for finite local
builds, tests and linters: redirect verbose output to a private log file and
print only exit status, failing assertions and log path. Never force shell
`timeout` on deployments or break reconnectable remote jobs; preserve real exit
status. Prohibit 1–5s interactive `wait` or `write_stdin(chars: "")` polling
loops. When async waiting is required, use long yields (30–60s+ within tool and
deadline limits) with backoff, and batch `wait_agent` across active workers
instead of alternating short waits with `list_agents` snapshots.

Verification and delivery workers may bundle compatible checks within a single
approval boundary into one reviewable script per phase (for example, one
read-only verification script for a single target environment) with explicit
script review before execution, scoped credentials and targets, redacted logs,
strict error propagation and immediate stop on denial. Never bundle unrelated
privileged operations or cross-boundary mutations to evade review.

Use the active schema for the relevant surface. Keep one [review and CI owner](review-feedback-settlement.md). The coordinator owns dependencies. Replacing the CE watcher with another watcher, timer, automation or visible task
requires user authorization.

| Surface | Coordination |
| --- | --- |
| Codex native | Consume pushed results. Use native waits where available. Resume eligible idle agents by ID with `continue_delegated_task` or the native equivalent. A message alone cannot wake them. |
| Codex visible | Batch `wait_threads` within tool limits using task ID, host and latest `afterCursor` across waits. Zero timeout is a snapshot. Commentary cannot wake waits, so message blockers directly. Reserve `read_thread` for missing context or recovery. |
| Claude Code | Top-level sessions can background children. Nested coordinators issue concurrent foreground `Agent` calls because background notices go to the top level. Use `Monitor` only with documented wake behavior. |
| Antigravity | Follow [Swarm waiting](../skills/orchestrate/references/antigravity-swarm.md#waiting) on a board. |
| Remote | Prefer streams, callbacks or native waits, then bounded log or result checks with backoff. |

For Claude Code follow-up, use `SendMessage` when supported. Require
structured success (`success: true`) for delivery and a completion result
for the new work from the original agent ID. Transport success alone proves
neither. If persistence is disabled, skip transcript-based resume. Never
change retention. On uncertain delivery or completion, reconcile the original
work before retrying. Replace only after [verified release](provider-handoffs.md#checkpoint-evidence).

## User-visible tasks

A coordinator can open a task when it serves the authorized work or a
user-raised initiative. Report worker-discovered side issues instead.
A visible task is never a way to get a different model. No separate request
is needed within these limits.

- Check the title, brief, attachments, and inherited history. By default a new
  non-forked task must use the current provider, tenant, account, and audience
  (shared no more widely), existing session data and a data class allowed by
  owner policy. Every fork, even on the same account, copies retained context
  and needs a destination and data-class check. For forks and any different
  destination require owner-controlled policy permitting provider, tenant,
  audience, and data class. Block an unknown or unpermitted destination.
- Follow carrier creation and archive rules. Roundhouse's Codex Desktop
  remote-control carrier leaves completed tasks resumable. Do not select it
  even via a provider bridge unless the user requests that operation.
  Remote task archival, worktree cleanup and task deletion require separate
  explicit grants.
- Verify creation, messaging and waits in the live schema. Bind messages
  and waits to the returned task ID and provider metadata. Stop on missing
  or mismatched identity under [provider routing](provider-task-routing.md).
  Do not create a task as a probe or trial-spawn one.
- Send only necessary context, never credentials, tokens, or recovery material.
  A new task does not add a second PR or CI watcher or replace missing waits.
  Archiving or deleting user tasks or their worktrees needs separate authorization.

Report the native link or ID and any title returned at creation. If creation is unavailable, return a
short starter prompt.
