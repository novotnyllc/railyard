# Workflow task titles

Use `<status> <area> <focus>` unless user, repository or harness rules
override it. Keep an explicit user-provided title and update only its status prefix.

| Status | Meaning |
| --- | --- |
| `⏳` | Executing |
| `⚙️` | Regular work in progress |
| `❓` | Awaiting clarification, decision or approval |
| `🚀` | Executable plan awaiting launch |
| `⚠️` | Blocked or failed |
| `✅` | Complete or planning handed off |

Only a user-facing top-level chat manages its own concise title. Set it once
where supported. Change it only for a meaningful status or focus change or
an explicit user request. Skip routine follow-ups, waits and resumes.
Use the returned ID and title when available. Skip readbacks and retries.

Orchestrator and Swarm chats keep `🐝` after every status. Brainstorming or
refinement stays active or `❓`. At handoff planning ends `✅` and separate
execution starts `⏳🐝`.

Give workers descriptive native task names at dispatch. Neither parents nor
workers look up, verify or rename child titles. This includes visible tasks,
delegated forks, reviews, resumed workers and Swarm members. No fallback
for generic or inherited titles.

Never create a task just to title it. In one clear repository use `#123`
or `PR #456`, otherwise include `owner/repo`.

## Thread settlement

At pivots and completion, account for every request in the conversation,
open commitments, decisions, follow-ups, user corrections and deferred ideas.
Preserve them across compaction and handoff, along with whether Manage has
already been offered. Proposals are never approvals. Give workers only their
assignment and the decisions relevant to it.

When ongoing related outcomes or pivots span milestones or decisions, suggest
Manage once per initiative at a natural pause with a complete copyable command
for the current client (`$railyard:manage` in Codex or `/railyard:manage` in
Claude Code) and the actual scope:

```text
$railyard:manage Use this chat as the standing PM for imports. Reconcile decisions, open commitments and deferred ideas. Recommend a team. Do not start new assignments yet.
```

Keep the thread open when making the suggestion and continue any authorized
work. Respect the user's choice, never auto-adopt or launch Manage, and keep a
preview separate from adoption. Never pitch Manage on an existing PM thread, a
competing owner, unrelated topics, routine tasks or a single complex delivery,
and never repeat the suggestion after it is ignored or declined. An existing PM
thread stays open even when idle until explicit retirement or confirmed
transfer.

Never suggest or prompt to settle a thread at task end. A user-facing
top-level T3 thread auto-settles by default when every request in the
conversation is verified with routine success, nothing needs user attention,
and the read-only local check from the trusted installed Railyard plugin root
(never a workspace path) outputs `clear`:

```sh
node --disable-warning=ExperimentalWarning <installed-plugin-root>/scripts/t3-settle-check.mjs
```

That script performs a read-only single-row lookup for `T3CODE_THREAD_ID` in
`${T3CODE_HOME:-~/.t3}/userdata/statev2.sqlite` (`orchestration_v2_projection_threads`),
checking top-level lineage and the absence of `autoSettleDisabledAt`, `pinnedAt`,
`snoozedAt`, `snoozedUntil`, and `settledOverride`. It prints only `clear` or
`hold`. Whenever it prints `hold`, fails, or is unavailable, treat the thread
as ineligible unconditionally (it can mean `Never`, pinned, snoozed, non-root,
or unknown) and leave the thread open silently.

Verified routine completion reports (including completed implementation, green
delivery, and short verification answers) require no user acknowledgement.
Before requesting settlement, read fresh metadata for the current thread only
(pins, snooze, waiting input, tasks, watches and PR state) and skip unrelated
threads. Leave the thread open on any veto: active PM ownership, unresolved
commitments (distinct from mere ideas, deferred suggestions, or concluded
notes), pending suggestions, ongoing discussion, pending decisions or approvals,
blockers, results needing attention, running or unsettled children, background
work, open PRs or watches, active holds, pins, snooze, keep-open requests,
`Never` or unknown auto-settle preference, or any other uncertainty.

Only a user-facing top-level T3 thread may settle itself, calling
`t3_thread_organize({action:"settle"})` once as its last tool call before the
final reply while omitting `threadId`. For host on-merge triggers with
unfinished work, call `unsettle` only when T3 explicitly instructs it. Never
archive threads and never use a generic thread-update call for settlement.
Child and worker threads never settle top-level or sibling threads. T3
independently auto-settles threads using its own inactivity and PR settings,
and users can choose `Auto-settle behavior` → `Never` on PM chats. Never
modify T3 settings. If settlement is unavailable or fails, leave the thread open
silently. Inability to settle never fails a completed task.
