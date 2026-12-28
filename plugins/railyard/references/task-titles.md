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

At pivots and final responses, account for every request in the conversation,
open commitments, decisions, follow-ups, user corrections and deferred ideas.
Preserve them across compaction and handoff. Proposals are never approvals.
Retain bounded worker context rather than replaying full thread history.

When ongoing related outcomes or pivots span milestones or decisions, suggest
Manage once by default at a natural boundary with a copyable current-client
command (`$railyard:manage` in Codex or `/railyard:manage` in Claude Code) to
make the current chat PM, reconcile open commitments and deferred ideas, and
recommend a team. Never auto-adopt or launch Manage, do not nag after ignore
or decline, and skip the suggestion for routine or single tasks. An existing
PM thread stays open even when idle until explicit retirement or confirmed
transfer.

Never suggest or prompt to settle a thread at task end. Auto-settlement is
opt-in only: perform it only when explicitly opted in, every mixed ask is
verified with routine success, and no user attention is needed. Any veto
overrides opt-in and leaves the thread open: active PM ownership, blockers,
unacknowledged substantive results, running or unsettled children, open PRs
or watches, active holds, an explicit `Never` setting or keep-open request,
pins, snooze, or any uncertainty. Do not apply a blanket endpoint veto when
all asks are verified and no attention is needed.

Only a user-facing top-level T3 thread may auto-settle itself, calling
`t3_thread_organize({action:"settle"})` once as its last action while
omitting `threadId`. Never archive threads and never use a generic
thread-update call for settlement. Child and worker threads never settle
top-level or sibling threads. T3 thread settings are independent of Railyard
and may include an unknown `Never` preference; do not mutate real settings.
If the tool is unavailable or fails, leave the thread open without blocking
completion.
